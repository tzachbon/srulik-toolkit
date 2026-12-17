// Launch a foreground view in its own process and publish only the verified instance.
'use strict';
const { spawn } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const { closeSync, mkdirSync, openSync, readFileSync } = require('node:fs');
const http = require('node:http');
const { join } = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { stateDir, writeAtomic } = require('./data.js');
const { claim } = require('./lock.js');
const { authority, canonicalHost, privateHost } = require('./view.js');

function probe(target, signal) {
  return new Promise((resolve, reject) => {
    http.get(`http://${target}/`, { headers: { Host: target }, agent: false, signal }, res => {
      res.destroy();
      resolve({ status: res.statusCode, id: res.headers['x-graph-view'] });
    }).on('error', error => error.code === 'ECONNREFUSED' ? resolve(null) : reject(error));
  });
}

function owner(file) {
  let record;
  try { record = JSON.parse(readFileSync(file, 'utf8')); }
  catch (error) {
    if (error.code === 'ENOENT') return null;
    throw new Error(`cannot read view record: ${error.message}`);
  }
  const { pid, host, id } = record || {};
  if (!Number.isSafeInteger(pid) || pid <= 0 || !privateHost(host) || canonicalHost(host) !== host ||
      typeof id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))
    throw new Error('invalid view record');
  return record;
}

async function replace(record, target, port, signal) {
  const previous = record && authority(record.host, port);
  if (previous !== target && await probe(target, signal)) throw new Error('unrecorded listener on target address');
  if (!previous) return;
  const page = await probe(previous, signal);
  if (!page) return; // Stale record: its PID may already belong to someone else.
  if (page.status !== 200 || page.id !== record.id) throw new Error(`HTTP ${page.status} or view marker mismatch`);
  process.kill(record.pid);
  // Windows can reset an in-flight connection during termination. Only refusal proves release.
  for (;;) {
    await delay(25, null, { signal });
    try { if (!await probe(previous, signal)) return; }
    catch (error) { if (error.code !== 'ECONNRESET') throw error; }
  }
}

async function detach({ dir, host, port, env, timeoutMs = 5000 }) {
  const target = authority(host, port), log = join(dir, 'view.log');
  const state = stateDir(env), base = join(state, `view-${port}`), file = base + '.json';
  const controller = new AbortController(), { signal } = controller;
  const timer = setTimeout(() => controller.abort(new Error('timed out waiting for view')), timeoutMs);
  let child, release;
  try {
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('--detach requires --port 1-65535');
    if (!privateHost(host) || canonicalHost(host) !== host) throw new Error('--host must be a loopback or private address');
    mkdirSync(state, { recursive: true, mode: 0o700 });
    try { release = claim(state, 'view', base + '.lock', true); }
    catch (error) { throw error.code ? error : new Error('view launcher busy'); }
    mkdirSync(dir, { recursive: true });
    const fd = openSync(log, 'a', 0o600), id = randomUUID();
    try {
      await replace(owner(file), target, port, signal);
      child = spawn(process.execPath, [join(__dirname, '..', 'graph.js'), 'view', dir, '--host', host, '--port', String(port)],
        { detached: true, windowsHide: true, stdio: ['ignore', 'ignore', fd], env: { ...env, GRAPH_VIEW_ID: id } });
      child.once('error', error => controller.abort(error));
      child.once('exit', (code, reason) => controller.abort(new Error(`view exited with ${code ?? reason}`)));
    } finally { closeSync(fd); }
    let page;
    while (!(page = await probe(target, signal))) await delay(25, null, { signal });
    signal.throwIfAborted();
    if (page.status !== 200 || page.id !== id) throw new Error(`unexpected HTTP ${page.status} or view marker`);
    writeAtomic(file, JSON.stringify({ pid: child.pid, host, id }));
    child.unref();
    return `http://${target}/`;
  } catch (error) {
    controller.abort(error);
    if (child?.pid && child.exitCode === null && child.signalCode === null) {
      const closed = new Promise(resolve => child.once('close', resolve));
      child.kill('SIGKILL');
      await closed;
    }
    throw new Error(`view port ${port}: ${signal.reason.message} (log: ${log})`);
  } finally { clearTimeout(timer); release?.(); }
}

module.exports = { detach };
