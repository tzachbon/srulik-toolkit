// Graph operations run in a separate Node process. Never block the T3 server on a command or a model lookup.
'use strict';
const fs = require('node:fs');
const { join } = require('node:path');
const { execFileSync } = require('node:child_process');
const { check } = require('../graph/spec.js');
const { parse } = require('../graph/yaml.js');
const { key } = require('../graph/nodes.js');
const run = require('../graph/run.js');
const { writeAtomic } = require('../graph/data.js');

const { config, op, task, result } = JSON.parse(fs.readFileSync(0, 'utf8'));
const { runDir: dir, yaml, cwd, inputs, candidates, usage } = config;
const spec = check(parse(yaml));
const file = join(dir, '.srulik-spec.yaml');
const pool = join(dir, '.srulik-candidates.json');

function graph(command, ...args) {
  const stdout = execFileSync(process.execPath, [join(__dirname, '../graph.js'), command, file, dir, ...args],
    { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  return JSON.parse(stdout);
}

function main() {
  if (op === 'next') {
    if (!fs.existsSync(file)) writeAtomic(file, yaml);
    if (!fs.existsSync(pool)) writeAtomic(pool, JSON.stringify(candidates));
    const tasks = run.next(spec, dir, inputs, { cwd, resumeDispatched: true });
    const state = run.fold(dir);
    return tasks.map(t => ({
      ...t, fields: spec.nodes[t.node].out || [], reason: state.inst[key(t.node, t.index)]?.reason || ''
    }));
  }
  if (op === 'status') {
    const status = graph('status');
    if (status.state === 'running') throw Error('unfinished graph without a ready task');
    return status;
  }
  if (op === 'writes') {
    // The result event also reserves its write. Recover it even if done's original reply was lost.
    for (const [id, write] of Object.entries(run.fold(dir).writes)) {
      if (write.state === 'applying') throw Error(id + ': outcome unknown, inspect target and use apply --mark');
      if (write.state === 'reserved') {
        const r = run.apply(spec, dir, id);
        if (r.unknown) throw Error(id + ': outcome unknown, inspect target and use apply --mark');
      }
    }
    return null;
  }
  const { node, round, index, attempt } = task;
  if (op === 'done') {
    // Parent and agent reports can overlap. done checks duplicates under the run lock.
    run.done(spec, dir, { ...result, node, round, index, attempt });
    return null;
  }
  if (op === 'reconcile') {
    // An operator's terminal report can itself advance the loop to a new round.
    const state = run.withRunLock(dir, () => run.fold(dir));
    const snapshot = round === run.roundOf(state, node) ? state
      : state.history[spec.loopOf[node]]?.find(entry => entry.round === round);
    const recorded = snapshot?.inst[key(node, index)];
    if (!recorded?.settled || recorded.attempts.at(-1) !== attempt)
      throw Error('Check prior effects before recovery: ' + result);
    return null;
  }
  const state = run.fold(dir);
  const inst = state.inst[key(node, index)];
  if (round !== run.roundOf(state, node) || inst?.settled || inst?.failures >= attempt) return null;
  if (op === 'exec') {
    // A crash between spawning an arbitrary command and recording its result cannot be retried safely.
    const marker = join(dir, '.exec-' + node + '-' + round + '-' + attempt);
    if (fs.existsSync(marker)) throw Error('uncertain command outcome, reconcile before retrying ' + node);
    fs.writeFileSync(marker, '', { flag: 'wx' });
    run.exec(spec, dir, node);
    return null;
  }
  if (op !== 'pick') throw Error('unknown graph operation');
  const picks = (state.picks[node] || []).filter(p => p.index === index);
  if (picks.length && (attempt < 3 || picks.length > 1)) return picks.at(-1);
  if (fs.readFileSync(file, 'utf8') !== yaml || fs.readFileSync(pool, 'utf8') !== JSON.stringify(candidates))
    throw Error('native spec or candidate snapshot changed');
  const args = [node, String(index), '--candidates', pool];
  if (usage) args.push('--usage', usage);
  if (attempt >= 3 && picks.length) args.push('--exclude', picks[0].model);
  // pick itself permits this relaxation only when every creator left after hard filters is excluded.
  if (task.pick?.differ_from) args.push('--fallback', 'same-creator');
  try { return graph('pick', ...args); }
  catch (e) {
    if (e.status !== 2) throw e;
    return { blocked: e.stderr.trim() };
  }
}

process.stdout.write(JSON.stringify(main()));
