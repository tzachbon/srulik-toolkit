// Launch a foreground view in its own process and publish only the verified instance.
'use strict';
const { spawn } = require('node:child_process');
const { randomBytes, randomUUID } = require('node:crypto');
const { closeSync, mkdirSync, openSync, readFileSync, rmSync } = require('node:fs');
const http = require('node:http');
const { networkInterfaces } = require('node:os');
const { join } = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { stateDir, writeAtomic } = require('./data.js');
const { claim } = require('./lock.js');
const { authority, canonicalHost, privateHost, proof } = require('./view.js');

// GET / with a fresh challenge. `owns(secret)` is true only when the listener signed this challenge with that secret,
// which the record holds and the view never sends, so a replayed answer from any earlier request cannot pass.
// Windows can reset a connection to a port whose server is still closing, instead of refusing it: ask again until the
// deadline, and let only a refusal mean that nothing listens.
async function probe(target, signal) {
  for (;;) {
    try { return await probeOnce(target, signal); }
    catch (error) { if (error.code !== 'ECONNRESET') throw error; }
    await delay(25, null, { signal });
  }
}

function probeOnce(target, signal) {
  const challenge = randomBytes(16).toString('hex');
  return new Promise((resolve, reject) => {
    http.get(`http://${target}/`, { headers: { Host: target, 'x-graph-view-challenge': challenge }, agent: false, signal }, res => {
      res.destroy();
      const answer = res.headers['x-graph-view'];
      resolve({ status: res.statusCode, owns: secret => answer === proof(secret, challenge) });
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

// All of 127/8 is loopback, but aliases such as 127.0.0.2 are not listed as interfaces.
const local = host => /^127\./.test(host) || host === '::1' ||
  Object.values(networkInterfaces()).flat().some(a => a && canonicalHost(a.address) === host);
// An exited view stays a zombie where PID 1 never reaps orphans (some Linux containers), and signal 0 still succeeds
// on it. A single-threaded zombie has finished; a zombie leader whose threads still run may still hold its socket.
const finished = pid => { try { return /^State:\s+Z[\s\S]*^Threads:\s+1$/m.test(readFileSync(`/proc/${pid}/status`, 'utf8')); } catch { return false; } };
const running = pid => { try { process.kill(pid, 0); return !finished(pid); } catch (error) { return error.code === 'EPERM'; } };

async function replace(record, target, port, signal) {
  // A record for an address this machine no longer has (Tailscale went down or changed IP) cannot be probed. Its view
  // may still run, bound to that address, so refuse while the recorded process exists and never signal it.
  // ponytail: a reused PID also refuses here; the owner removes the record after checking. Add a start-time check if that bites.
  if (record && !local(record.host) && running(record.pid))
    throw new Error(`recorded view at ${record.host} may still run as process ${record.pid}; stop it, or delete the record if that process is not a graph view`);
  const previous = record && local(record.host) && authority(record.host, port);
  if (previous !== target && await probe(target, signal)) throw new Error('unrecorded listener on target address');
  if (!previous) return;
  const page = await probe(previous, signal);
  if (!page) return; // Stale record: its PID may already belong to someone else.
  if (page.status !== 200 || !page.owns(record.id)) throw new Error(`HTTP ${page.status} or view marker mismatch`);
  process.kill(record.pid);
  do await delay(25, null, { signal }); while (await probe(previous, signal)); // only refusal proves release
}

async function detach({ dir, host, port, env, timeoutMs = 5000, onReady }) {
  const target = authority(host, port), log = join(dir, 'view.log');
  const state = stateDir(env), base = join(state, `view-${port}`), file = base + '.json';
  const controller = new AbortController(), { signal } = controller;
  const timer = setTimeout(() => controller.abort(new Error('timed out waiting for view')), timeoutMs);
  let child, release;
  try {
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('--detach requires --port 1-65535');
    if (!privateHost(host) || canonicalHost(host) !== host) throw new Error('--host must be a loopback or private address');
    mkdirSync(state, { recursive: true, mode: 0o700 });
    try { release = claim(state, 'view', base + '.lock', true, Date.now() + timeoutMs); }
    catch (error) { throw error.code || /\.reclaim/.test(error.message) ? error : new Error('view launcher busy'); }
    mkdirSync(dir, { recursive: true });
    const fd = openSync(log, 'a', 0o600), id = randomUUID();
    try {
      await replace(owner(file), target, port, signal);
      child = spawn(process.execPath, [join(__dirname, '..', 'graph.js'), 'view', dir, '--host', host, '--port', String(port)],
        // cwd: the run dir, so the long-lived view never holds the caller's directory (a worktree) open on Windows.
        { detached: true, windowsHide: true, cwd: dir, stdio: ['ignore', 'ignore', fd], env: { ...env, GRAPH_VIEW_ID: id } });
      child.once('error', error => controller.abort(error));
      child.once('exit', (code, reason) => controller.abort(new Error(`view exited with ${code ?? reason}`)));
    } finally { closeSync(fd); }
    let page;
    while (!(page = await probe(target, signal))) await delay(25, null, { signal });
    signal.throwIfAborted();
    if (page.status !== 200 || !page.owns(id)) throw new Error(`unexpected HTTP ${page.status} or view marker`);
    writeAtomic(file, JSON.stringify({ pid: child.pid, host, id }));
    // Keep the lock and child handle until the Windows caller can read its reply.
    const url = `http://${target}/`;
    try { onReady?.(url); }
    catch (error) { rmSync(file, { force: true }); throw error; }
    child.unref();
    return url;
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
