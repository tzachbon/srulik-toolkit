'use strict';
const { assert, temp, join, PLUGIN, mod, log, writeFileSync, readFileSync, existsSync, cands, aa } = require('./graph-fixtures');
const fs = require('node:fs');
const vm = require('node:vm');
const t3 = join(PLUGIN, 'scripts', 't3');
const source = join(t3, 'srulik-graph.ts');

function fixture(nodes) {
  const root = temp('native graph ');
  const spec = join(root, 'graph.yaml');
  const runDir = join(root, 'run');
  fs.mkdirSync(runDir);
  writeFileSync(spec, 'name: native\nlimits:\n  max_agents: 8\n' + nodes);
  const candidates = join(root, 'candidates.json');
  writeFileSync(candidates, JSON.stringify([{ ...cands[1], option: 'reasoningEffort' }]));
  const usage = join(root, 'usage.json');
  writeFileSync(usage, JSON.stringify({ accounts: [], notes: [] }));
  return { spec, runDir, candidates, usage, project: root, cwd: root, runtimeMode: 'approval-required', inputs: {} };
}

exports.C57 = () => {
  const { spec, runDir } = fixture('nodes:\n  a:\n    agent: work\n  b:\n    run: [node, --version]\n');
  const graph = mod('spec').check(mod('yaml').parse(readFileSync(spec, 'utf8')));
  const next = options => mod('run').next(graph, runDir, {}, options);
  const first = next();
  assert.equal(first.length, 2);
  assert.deepEqual(next(), []);
  assert.deepEqual(next({ resumeDispatched: true }).map(t => t.node), ['a', 'b']);
  assert.equal(log(runDir).filter(e => e.type === 'dispatch').length, 2);
};

function start(config, call, env = {}) {
  return require(join(t3, 'launch.js')).launch(config, {
    T3CODE_THREAD_ID: 'original', T3CODE_WORKFLOWS: join(config.cwd, 'workflows'),
    PLUGIN_DATA: process.env.PLUGIN_DATA, ...env
  }, call);
}
exports.C58 = () => {
  assert.ok(existsSync(join(t3, 'launch.js')), 'expected a native launcher');
  const config = fixture('nodes:\n  a:\n    parent: approve\n');
  const dir = join(config.cwd, 'workflows');
  assert.equal(start(config, () => assert.fail(), { T3CODE_THREAD_ID: '' }).mode, 'fallback');
  assert.equal(start(config, () => { throw Error('Labs off'); }).mode, 'fallback');
  assert.ok(!existsSync(dir));
  let args;
  const cli = argv => {
    if (argv[1] === 'list') return [];
    args = argv;
    return { run: { runId: 'r1', workflow: 'srulik-graph', version: 1 } };
  };
  assert.equal(start(config, cli).runId, 'r1');
  assert.deepEqual(args.slice(0, 3), ['workflow', 'start', 'srulik-graph']);
  assert.ok(!args.join(' ').includes(config.cwd));
  const installed = join(dir, 'srulik-graph.ts');
  assert.equal(readFileSync(installed, 'utf8'), readFileSync(source, 'utf8'));
  const key = args[args.indexOf('--key') + 1];
  assert.equal(start(config, assert.fail).runId, 'r1');
  assert.equal(readFileSync(join(config.runDir, '.srulik-ticket'), 'utf8'), key);
  const second = { ...config, runDir: temp('other-run-') };
  writeFileSync(installed, 'personal workflow');
  assert.equal(start(second, cli).mode, 'fallback');
  assert.equal(readFileSync(installed, 'utf8'), 'personal workflow');
};

function fakeHost(config, act, journal = new Map(), interrupt) {
  let ticket, body;
  const receipt = start(config, args => {
    if (args[1] === 'list') return [];
    ticket = JSON.parse(args[args.indexOf('--input') + 1]);
    return { run: { runId: 'r1', workflow: 'srulik-graph', version: 1 } };
  });
  assert.equal(receipt.mode, 'native', receipt.reason);
  ticket ??= readFileSync(join(config.runDir, '.srulik-ticket'), 'utf8');
  const folder = join(config.cwd, 'workflows');
  const call = (name, f) => (function* () {
    if (journal.has(name)) return journal.get(name);
    const value = yield f;
    if (interrupt?.(name)) throw Error('lost journal reply');
    journal.set(name, value);
    return value;
  })();
  const T3 = {
    workflow(name, opts, fn) { assert.equal(name, 'srulik-graph'); assert.equal(opts.version, 1); body = fn; },
    step: (name, opts, f) => call(name, f),
    agent: { try: (name, opts) => call(name, () => act(opts, name)) }
  };
  const Effect = { fn: fn => fn, tryPromise: f => f,
    all: tasks => (function* () { return yield () => Promise.all(tasks.map(run)); })() };
  const Schema = { Struct: fields => fields, Union: a => a, Literal: a => a, Json: 'json', String: 'string',
    Array: x => [x], optional: x => x };
  vm.runInNewContext(readFileSync(source, 'utf8'), { T3, Schema, Effect, require, __dirname: folder, process });
  async function run(iterator) {
    let step = iterator.next();
    while (!step.done) step = iterator.next(await step.value());
    return step.value;
  }
  return () => run(body(ticket, { id: 'r1' }));
}

exports.C59 = async () => {
  const config = fixture(`loops:
  again:
    nodes: [decide]
    until: decide.ok == true
    max_rounds: 2
nodes:
  decide:
    parent: approve
    out: [ok]
  finish:
    when: decide.ok == true
    run: [node, --version]
`);
  let calls = 0;
  const journal = new Map();
  const act = opts => {
    assert.equal(opts.thread.threadId, 'original');
    for (const k of ['project', 'model', 'workspace', 'runtimeMode']) assert.ok(!(k in opts));
    assert.ok(opts.quiet && opts.timeout && opts.brief.includes('t3_submit_output'));
    return { outcome: 'done', value: { output: { ok: ++calls === 2 } } };
  };
  await assert.rejects(fakeHost(config, act, journal, n => n === 'next/1'), /lost journal/);
  const resume = fakeHost(config, act, journal);
  assert.equal((await resume()).state, 'done');
  assert.equal((await resume()).state, 'done');
  assert.equal(calls, 2);
  assert.equal(log(config.runDir).filter(e => e.type === 'dispatch').length, 3);
  assert.equal(log(config.runDir).filter(e => e.type === 'result').length, 3);
  assert.ok(existsSync(join(config.runDir, 'nodes', 'index.md')));
};

function seedModels() {
  const fetched_at = new Date().toISOString();
  const { SOURCE } = require(join(PLUGIN, 'scripts', 'models.js'));
  writeFileSync(join(process.env.PLUGIN_DATA, 'models.json'), JSON.stringify({ source: SOURCE, fetched_at, models: aa }));
  writeFileSync(join(process.env.PLUGIN_DATA, 'arena.json'), JSON.stringify({ fetched_at, data: { webdev: [], agent: [], agent_steerability: [] } }));
}

exports.C60 = async () => {
  seedModels();
  const config = fixture(`nodes:
  build:
    kind: code
    agent: implement
    out: [ok]
  review:
    agent: check
    pick: { differ_from: build }
    out: [ok]
    gate: ok == true
`);
  let calls = 0;
  const act = (opts, name) => {
    assert.equal(opts.model.instanceId, 'codex');
    assert.equal(opts.model.model, cands[1].model);
    assert.equal(opts.model.options[0].id, 'reasoningEffort');
    assert.equal(opts.model.options[0].value, 'high');
    assert.equal(opts.runtimeMode, 'approval-required');
    if (name.includes('/build/')) assert.equal(opts.workspace.type, 'worktree');
    if (!calls++) return { outcome: 'failed', thread: { threadId: 'child' }, reason: 'temporary failure' };
    if (calls === 2) assert.match(opts.brief, /temporary failure/);
    return { outcome: 'done', value: { output: { ok: calls === 2 }, attachments: [{ name: 'sample', text: 'ok' }] } };
  };
  const result = await fakeHost(config, act)();
  assert.equal(calls, 3);
  assert.deepEqual([...result.dropped], ['review#0']);
  assert.equal(log(config.runDir).filter(e => e.type === 'pick').at(-1).reason.independence, 'same-creator');
  assert.equal(readFileSync(join(config.runDir, 'nodes', 'build-0', 'sample'), 'utf8'), 'ok');
};

exports.C61 = async () => {
  const config = fixture('nodes:\n  ask:\n    parent: ask\n    out: [ok]\n  after:\n    needs: [ask]\n    parent: never\n');
  let wake;
  const pending = new Promise(resolve => { wake = resolve; });
  let entered;
  const ready = new Promise(resolve => { entered = resolve; });
  const run = fakeHost(config, () => { entered(); return pending; })();
  await ready;
  assert.ok(!log(config.runDir).some(e => e.type === 'result'));
  wake({ outcome: 'done', value: { failed: 'owner declined', final: true } });
  assert.equal((await run).state, 'blocked');
  assert.equal(log(config.runDir).filter(e => e.type === 'dispatch').length, 1);
};

exports.C62 = async () => {
  const file = join(PLUGIN, 'scripts', 'claude-code', 'agent-batch.js');
  assert.ok(existsSync(file), 'missing opt-in batch script');
  const script = readFileSync(file, 'utf8').replace(/^export const meta/, 'const meta');
  const task = { key: 'review/0/1/1', taskType: 'agent', model: 'opus', effort: 'high',
    brief: 'review', fields: ['ok'], kind: 'code-review' };
  let calls = 0;
  const invoke = args => vm.runInNewContext('(async () => {\n' + script + '\n})()', {
    args, pipeline: (items, fn) => Promise.all(items.map(fn)),
    agent: async (prompt, opts) => {
      calls++;
      assert.equal(opts.model, 'opus');
      assert.equal(opts.effort, 'high');
      assert.equal(opts.schema.required[0], 'ok');
      if (prompt === 'build') assert.equal(opts.isolation, 'worktree');
      return prompt === 'build' ? null : { ok: true };
    }
  });
  await assert.rejects(invoke({ tasks: [task] }), /opt-in/);
  for (const bad of [{ taskType: 'run' }, { taskType: 'parent' }, { model: 'other' }, { write: 'post' }, { key: task.key }])
    await assert.rejects(invoke({ optedIn: true, tasks: [task, { ...task, key: 'bad', ...bad }] }), /invalid/);
  assert.equal(calls, 0);
  const batch = await invoke({ optedIn: true, tasks: [task, { ...task, key: 'b', kind: 'code', brief: 'build' }] });
  assert.equal(calls, 2);
  assert.equal(batch[0].key, task.key);
  assert.equal(batch[0].value.ok, true);
  assert.equal(batch[1].key, 'b');
  assert.equal(batch[1].value, null);
};

exports.C63 = async () => {
  const config = fixture(`writes:
  save:
    max: 1
    run: [node, save.js]
nodes:
  run:
    run: [node, run.js]
    write: save
`);
  for (const file of ['run', 'save']) writeFileSync(join(config.cwd, file + '.js'),
    "require('node:fs').appendFileSync('counter', '" + file + " ')");
  const journal = new Map();
  for (const lost of ['exec/run/0/1/1', 'writes/run/0/1/1'])
    await assert.rejects(fakeHost(config, assert.fail, journal, n => n === lost), /lost journal/);
  assert.equal((await fakeHost(config, assert.fail, journal)()).state, 'done');
  assert.equal(readFileSync(join(config.cwd, 'counter'), 'utf8'), 'run save ');

  const late = fixture('nodes:\n  a:\n    parent: ask\n');
  const fallback = start(late, argv => {
    if (argv[1] === 'list') return [];
    throw Error('start response lost');
  });
  assert.equal(fallback.mode, 'fallback');
  assert.equal(require(join(t3, 'launch.js')).claim(late.runDir, 'late'), 'fallback');
  const native = fixture('nodes:\n  a:\n    parent: ask\n');
  const won = start(native, argv => {
    if (argv[1] === 'list') return [];
    require(join(t3, 'launch.js')).claim(native.runDir, 'native');
    throw Error('start response lost');
  });
  assert.equal(won.runId, 'native');
  assert.equal(won.mode, 'native');
};

exports.C64 = async () => {
  seedModels();
  const config = fixture(`nodes:
  review:
    agent: review {item}
    for_each: [one, two]
    out: [ok]
`);
  let concurrent = 0, peak = 0;
  const result = await fakeHost(config, async () => {
    peak = Math.max(peak, ++concurrent);
    await new Promise(resolve => setTimeout(resolve, 80));
    concurrent--;
    return { outcome: 'done', value: { output: { ok: true } } };
  })();
  assert.equal(result.state, 'done');
  assert.equal(peak, 2);
};

exports.C65 = () => {
  const config = fixture('nodes:\n  a:\n    parent: review\n');
  const bin = join(config.cwd, process.platform === 'win32' ? 'fake cli.cmd' : 'fake-cli');
  const stub = join(config.cwd, 'fake.js');
  writeFileSync(stub, `
    const args = process.argv.slice(2);
    if (args[1] === 'list') console.log('[]');
    else {
      const ticket = JSON.parse(args[args.indexOf('--input') + 1]);
      require('node:assert/strict').equal(ticket, args[args.indexOf('--key') + 1]);
      console.log(JSON.stringify({run:{runId:'fake',version:1,workflow:'srulik-graph'}}));
    }`);
  writeFileSync(bin, process.platform === 'win32' ? '@echo off\r\nnode "%~dp0fake.js" %*\r\n'
    : '#!/bin/sh\nexec node "$(dirname "$0")/fake.js" "$@"\n', { mode: 0o700 });
  const file = join(config.cwd, 'launch.json');
  writeFileSync(file, JSON.stringify({ ...config, inputs: { request: 'spaces & "quotes" %PATH%' } }));
  const out = require('node:child_process').execFileSync(process.execPath, [join(t3, 'launch.js'), file], {
    env: { ...process.env, T3CODE_CLI_PATH: bin, T3CODE_THREAD_ID: 'original', T3CODE_WORKFLOWS: join(config.cwd, 'w') },
    encoding: 'utf8'
  });
  assert.equal(JSON.parse(out).runId, 'fake', out);
};

exports.C66 = async () => {
  const config = fixture(`writes:
  note:
    max: 1
    run: [node, --version]
nodes:
  ask:
    parent: prepare
    out: [body]
    write: note
`);
  const journal = new Map();
  let calls = 0;
  const act = () => { calls++; return { outcome: 'done', value: { output: { body: 'text' } } }; };
  await assert.rejects(fakeHost(config, act, journal, n => n.startsWith('done/')), /lost journal/);
  fs.appendFileSync(join(config.runDir, 'run.jsonl'), JSON.stringify({ type: 'write-claimed', id: 'note#1' }) + '\n');
  await assert.rejects(fakeHost(config, act, journal), /outcome unknown/);
  assert.equal(calls, 1);
  assert.equal(log(config.runDir).filter(e => e.type === 'write-claimed').length, 1);
  const graph = mod('spec').check(mod('yaml').parse(readFileSync(config.spec, 'utf8')));
  mod('run').apply(graph, config.runDir, 'note#1', assert.fail, { mark: 'applied' });
  assert.equal((await fakeHost(config, act, journal)()).state, 'done');
};

exports.C67 = async () => {
  seedModels();
  const config = fixture('nodes:\n  a:\n    agent: check\n  b:\n    parent: independent\n');
  writeFileSync(config.candidates, JSON.stringify([{ ...cands[1], option: 'reasoningEffort' }, { ...cands[0], option: 'effort' }]));
  const seen = [];
  const status = await fakeHost(config, opts => {
    if (opts.thread) return { outcome: 'done', value: { output: { ok: true } } };
    seen.push(opts.model.model);
    return { outcome: 'failed', reason: 'no response', thread: { threadId: 'child' } };
  })();
  assert.equal(seen.length, 3);
  assert.equal(seen[0], seen[1]);
  assert.notEqual(seen[1], seen[2]);
  assert.equal(status.state, 'partial');
  assert.ok(status.completed.includes('b'));
};

exports.C68 = async () => {
  const config = fixture(`loops:
  again:
    nodes: [check]
    until: check.finished == true
    max_rounds: 2
nodes:
  check:
    parent: inspect
    out: [finished]
  skip:
    when: check.finished == true
    parent: should not run
`);
  const denied = () => assert.fail('must stay portable');
  for (const change of [{ pendingOutput: true }, { nested: true }, { project: '' }, { runtimeMode: undefined }])
    assert.equal(start({ ...config, ...change }, denied).mode, 'fallback');
  const output = { finished: false };
  const result = await fakeHost(config, () => ({ outcome: 'done', value: { output } }))();
  const portable = temp('portable-');
  const graph = mod('spec').check(mod('yaml').parse(readFileSync(config.spec, 'utf8')));
  const run = mod('run');
  for (let round = 1; round <= 2; round++) {
    const [task] = run.next(graph, portable, {}, { cwd: config.cwd });
    run.done(graph, portable, { ...task, output });
  }
  assert.deepEqual(run.next(graph, portable), []);
  assert.equal(result.state, 'blocked'); // the only sink was skipped
  assert.equal(result.loops.again.exit, 'max_rounds');
  assert.equal(JSON.stringify(result), JSON.stringify(run.status(graph, portable)));
  const events = d => log(d).filter(e => e.type !== 'end').map(({ t, file, ...e }) => e);
  assert.deepEqual(events(config.runDir), events(portable));
};

exports.C69 = async () => {
  seedModels();
  for (const kind of ['parent', 'agent']) {
    const loop = kind === 'parent' ? 'loops:\n  again:\n    nodes: [work]\n    until: work.ok == true\n    max_rounds: 2\n' : '';
    const config = fixture(loop + 'writes:\n  save:\n    max: 2\n    run: [node, --version]\n' +
      'nodes:\n  work:\n    ' + kind + ': inspect\n    out: [ok]\n    write: save\n');
    const graph = mod('spec').check(mod('yaml').parse(readFileSync(config.spec, 'utf8')));
    const result = { node: 'work', index: 0, round: 1, attempt: 1 };
    const calls = [];
    const resume = fakeHost(config, (opts, name) => {
      calls.push(name);
      if (name === 'parent/work/0/2/1') return { outcome: 'done', value: { output: { ok: true } } };
      return { outcome: 'failed', thread: { threadId: 'child' },
        reason: kind === 'parent' ? 'lost parent response' : 'turn could not be stopped' };
    });
    await assert.rejects(resume, /Check prior effects/);
    await assert.rejects(resume, /Check prior effects/);
    const report = kind === 'parent' ? { output: { ok: false } } : { failed: 'confirmed stopped', final: true };
    mod('run').done(graph, config.runDir, { ...result, ...report });
    assert.equal((await resume()).state, kind === 'parent' ? 'done' : 'blocked');
    assert.deepEqual(calls, kind === 'parent' ? ['parent/work/0/1/1', 'parent/work/0/2/1'] : ['agent/work/0/1/1']);
    assert.equal(log(config.runDir).filter(e => ['result', 'failed'].includes(e.type)).length, calls.length);
    assert.equal(log(config.runDir).filter(e => e.type === 'write-applied').length, kind === 'parent' ? 2 : 0);
  }
};

exports.C70 = async () => {
  seedModels();
  const config = fixture(`nodes:
  first:
    parent: wait
  second:
    parent: decide
  child:
    agent: inspect
`);
  const started = [];
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  let timer;
  try {
    const result = await fakeHost(config, async (opts, name) => {
      const node = name.split('/')[1];
      started.push(node);
      if (started.length === 2) release();
      if (started.length === 1) {
        await Promise.race([gate, new Promise((_, reject) => {
          timer = setTimeout(() => reject(Error('parent and child did not overlap')), 3000);
        })]);
      }
      return { outcome: 'done', value: { output: { ok: true } } };
    })();
    assert.equal(result.state, 'done');
    assert.deepEqual(started.slice(0, 2).sort(), ['child', 'first']);
    assert.equal(started[2], 'second');
  } finally { clearTimeout(timer); }
};

exports.C71 = async () => {
  seedModels();
  const config = fixture(`writes:
  save:
    max: 3
    run: [node, save.js, "\${file}"]
nodes:
  command:
    run: [node, run.js]
    write: save
  publish:
    parent: publish
    write: save
  watch:
    parent: wait for publication
  worker:
    agent: publish
    write: save
  sibling:
    agent: wait for publication
`);
  writeFileSync(join(config.cwd, 'run.js'), "process.stdout.write('command')");
  writeFileSync(join(config.cwd, 'save.js'), `const fs = require('node:fs');
    fs.writeFileSync(fs.readFileSync(process.argv[2], 'utf8') + '.published', '', { flag: 'wx' });`);
  const published = node => existsSync(join(config.cwd, node + '.published'));
  const result = await fakeHost(config, async (_, name) => {
    const node = name.split('/')[1];
    assert.ok(published('command'), 'command must publish before turns start');
    if (node === 'watch') assert.ok(published('publish'), 'previous parent must publish before the next turn');
    if (node === 'sibling' || node === 'watch') {
      const deadline = Date.now() + 5000;
      while (!published('worker') && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 25));
      assert.ok(published('worker'), 'worker must publish before siblings finish');
    }
    return { outcome: 'done', value: { output: { body: node } } };
  })();
  assert.equal(result.state, 'done');
  assert.equal(log(config.runDir).filter(e => e.type === 'write-applied').length, 3);
};

// #82: a dispatched agent task whose `next` output was lost comes back from `next --resume`, with its pick.
exports.C74 = () => {
  const { spec, runDir, cwd } = fixture('nodes:\n  a:\n    agent: work\n    out: [x]\n  b:\n    needs: [a]\n    run: [node, --version]\n');
  const cli = (...args) => JSON.parse(require('node:child_process').execFileSync(process.execPath, [join(PLUGIN, 'scripts', 'graph.js'), ...args], { cwd, encoding: 'utf8' }));
  const ids = tasks => tasks.map(t => t.node);
  assert.deepEqual(ids(cli('next', spec, runDir)), ['a']);
  assert.deepEqual(cli('next', spec, runDir), [], 'plain next offers an agent attempt once, so polling never dispatches it twice');
  fs.appendFileSync(join(runDir, 'run.jsonl'), JSON.stringify({ t: 1, type: 'pick', node: 'a', index: 0, provider: 'p', model: 'm', effort: 'high' }) + '\n');
  const [lost] = cli('next', spec, runDir, '--resume');
  assert.equal(lost?.node, 'a', 'next --resume returns the open agent task');
  assert.equal(lost.resumed, true);
  assert.deepEqual(lost.picked, { provider: 'p', model: 'm', effort: 'high' });
  assert.equal(log(runDir).filter(e => e.type === 'dispatch').length, 1, 'resuming does not dispatch again');
  const graph = mod('spec').check(mod('yaml').parse(readFileSync(spec, 'utf8')));
  mod('run').done(graph, runDir, { node: 'a', index: 0, attempt: 1, output: { x: 1 }, model: 'm' });
  assert.deepEqual(ids(cli('next', spec, runDir, '--resume')), ['b'], 'a recorded task is not resumed');
  assert.deepEqual(cli('next', spec, runDir, '--resume'), [], 'a run task is never re-offered, so exec cannot repeat its effect');
  // a retry that was never picked must not carry the failed attempt's model
  const retry = fixture('nodes:\n  a:\n    agent: work\n');
  cli('next', retry.spec, retry.runDir);
  fs.appendFileSync(join(retry.runDir, 'run.jsonl'), JSON.stringify({ t: 1, type: 'pick', node: 'a', index: 0, provider: 'p', model: 'failed', effort: 'high' }) + '\n');
  mod('run').done(mod('spec').check(mod('yaml').parse(readFileSync(retry.spec, 'utf8'))), retry.runDir, { node: 'a', index: 0, attempt: 1, failed: 'crashed' });
  assert.equal(cli('next', retry.spec, retry.runDir)[0].attempt, 2);
  const [again] = cli('next', retry.spec, retry.runDir, '--resume');
  assert.equal(again.attempt, 2);
  assert.equal(again.picked, undefined, 'a retry without a pick carries none');
};
