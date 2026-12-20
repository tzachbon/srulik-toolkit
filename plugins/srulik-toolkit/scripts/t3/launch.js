#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const { join, resolve, isAbsolute } = require('node:path');
const { homedir } = require('node:os');
const { randomUUID } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { stateDir } = require('../graph/data.js');
const { check } = require('../graph/spec.js');
const { parse } = require('../graph/yaml.js');

// Publish complete files without ever replacing another launcher's decision or a user file.
function publish(file, text) {
  const tmp = file + '.' + randomUUID() + '.tmp';
  fs.writeFileSync(tmp, text, { flag: 'wx', mode: 0o600 });
  try { fs.linkSync(tmp, file); }
  catch (e) { if (e.code !== 'EEXIST') throw e; }
  finally { fs.unlinkSync(tmp); }
  return fs.readFileSync(file, 'utf8');
}

function claim(dir, runId) {
  return publish(join(dir, '.srulik-owner'), runId);
}

function cli(args) {
  const bin = process.env.T3CODE_CLI_PATH || (process.platform === 'win32' ? join(homedir(), '.t3', 'bin', 't3.cmd') : 't3');
  const opts = { encoding: 'utf8', windowsHide: true, timeout: 20000, stdio: ['ignore', 'pipe', 'pipe'] };
  if (process.platform === 'win32' && /\.cmd$/i.test(bin)) {
    // Only constant switches and our generated UUID reach cmd. No project paths, prompts or graph inputs.
    const command = '""%SRULIK_CLI%" ' + args.join(' ').replaceAll('"', '\\"') + '"';
    return JSON.parse(execFileSync(process.env.ComSpec, ['/d', '/s', '/v:off', '/c', command],
      { ...opts, windowsVerbatimArguments: true, env: { ...process.env, SRULIK_CLI: bin } }));
  }
  return JSON.parse(execFileSync(bin, args, opts));
}

const read = file => fs.readFileSync(file, 'utf8');
function launch(config, env = process.env, call = cli) {
  const dir = resolve(config.runDir);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const ticketFile = join(dir, '.srulik-ticket');
  const current = fs.existsSync(ticketFile);
  const ownerFile = join(dir, '.srulik-owner');
  const fallback = reason => ({ mode: 'fallback', reason });
  if (fs.existsSync(ownerFile)) {
    const owner = read(ownerFile);
    return owner === 'fallback' ? fallback('continue the portable run') : { mode: 'native', runId: owner };
  }
  if (!current && fs.existsSync(join(dir, 'run.jsonl'))) return fallback('continue the existing portable run');
  let ticket;
  try {
    if (!env.T3CODE_THREAD_ID || !config.project || config.nested || config.pendingOutput ||
        !['approval-required', 'auto-accept-edits', 'auto', 'full-access'].includes(config.runtimeMode))
      throw Error('missing thread, project or runtime mode, or outstanding parent output');
    if (![config.runDir, config.spec, config.cwd, config.candidates, ...(config.usage ? [config.usage] : [])].every(isAbsolute))
      throw Error('use absolute launch paths');
    if (!Array.isArray(call(['workflow', 'list', '--json', '--limit', '1']))) throw Error('unexpected workflow list');
    const home = env.T3CODE_HOME || join(homedir(), '.t3');
    const folder = resolve(env.T3CODE_WORKFLOWS || join(home, 'workflows'));
    const launches = join(folder, '.srulik');
    fs.mkdirSync(launches, { recursive: true, mode: 0o700 });
    const yaml = read(config.spec);
    check(parse(yaml));
    const candidates = JSON.parse(read(config.candidates));
    if (!Array.isArray(candidates) || !candidates.length || candidates.some(c => !c.provider || !c.model || (c.effort && !c.option)))
      throw Error('candidate or effort option missing');
    const file = 'srulik-graph.ts';
    const source = read(join(__dirname, file));
    if (publish(join(folder, file), source) !== source) throw Error('different installed workflow, left intact');
    ticket = publish(ticketFile, randomUUID());
    if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(ticket)) throw Error('invalid launch ticket');
    const descriptor = { runDir: dir, cwd: resolve(config.cwd), project: config.project, runtimeMode: config.runtimeMode,
      thread: env.T3CODE_THREAD_ID, node: process.execPath, scripts: __dirname, state: resolve(stateDir(env)),
      inputs: config.inputs || {}, candidates, usage: config.usage ? resolve(config.usage) : null, yaml };
    const json = JSON.stringify(descriptor);
    if (publish(join(launches, ticket + '.json'), json) !== json) throw Error('run configuration changed');
    const args = ['workflow', 'start', 'srulik-graph', '--key', ticket, '--input', JSON.stringify(ticket), '--json'];
    let response;
    for (let i = 0; i < 3; i++) {
      try { response = call(args); break; }
      catch (e) {
        if (i === 2 || !String(e.stderr || e.message).includes('No workflow named')) throw e;
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 500); // allow the file watcher to register v1
      }
    }
    const run = response?.run;
    if (!run?.runId || run.workflow !== 'srulik-graph' || run.version !== 1) throw Error('unexpected workflow receipt');
    const owner = claim(dir, run.runId);
    if (owner === 'fallback') return fallback('native start lost ownership');
    return { mode: 'native', runId: owner };
  } catch (error) {
    if (!ticket && !current && !fs.existsSync(ticketFile)) return fallback(error.message);
    const owner = claim(dir, 'fallback');
    return owner === 'fallback' ? fallback(error.message) : { mode: 'native', runId: owner, reason: 'reconnected to existing owner' };
  }
}
module.exports = { launch, claim };
if (require.main === module) console.log(JSON.stringify(launch(JSON.parse(read(process.argv[2])))));
