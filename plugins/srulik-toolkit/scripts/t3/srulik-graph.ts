// Srulik Toolkit managed workflow v1. Keep this definition while v1 runs exist.
const { readFile } = require('node:fs/promises');
const { join } = require('node:path');
const { execFile } = require('node:child_process');
const { workflow, step, agent } = T3;
const journal = (name, work) => step(name, { returns: Schema.Json }, Effect.tryPromise(work));

function command(config, name, op, task, result) {
  return journal(name, () => new Promise((resolve, reject) => {
    const env = { ...process.env, PLUGIN_DATA: config.state };
    delete env.ELECTRON_RUN_AS_NODE;
    const child = execFile(config.node, [join(config.scripts, 'worker.js')],
      { cwd: config.cwd, env, windowsHide: true, maxBuffer: 64 * 1024 * 1024 }, (error, stdout) => {
        if (error) return reject(error);
        try { resolve(JSON.parse(stdout)); } catch (e) { reject(e); }
      });
    child.stdin.on('error', reject);
    child.stdin.end(JSON.stringify({ config, op, task, result }));
  }));
}

function returnsFor(t, parent) {
  const output = t.fields.length ? Schema.Struct(Object.fromEntries(t.fields.map(k => [k, Schema.Json]))) : Schema.Json;
  const ok = Schema.Struct({ output, attachments: Schema.optional(Schema.Array(Schema.Struct({
    name: Schema.String, text: Schema.String
  }))) });
  return parent ? Schema.Union([ok, Schema.Struct({ failed: Schema.String, final: Schema.Literal(true) })]) : ok;
}

const prepare = Effect.fn(function* (config, task) {
  const id = [task.node, task.index, task.round, task.attempt].join('/');
  if (task.taskType === 'run') return yield* command(config, 'exec/' + id, 'exec', task);
  const parent = task.taskType === 'parent';
  const brief = [task.prompt, 'Input: ' + JSON.stringify(task.input), 'Graph index: ' + task.graph,
    task.kind === 'code' ? 'Work only in your assigned worktree. Use the graph index for dependency branches.' : 'Working directory: ' + config.cwd, task.reason && 'Prior failure: ' + task.reason,
    'Return the requested fields inside output, with optional sibling attachments [{name,text}].',
    'The workflow alone drives next, done and writes. Stay within the original authority.',
    parent && 'Continue this parent task. Check prior effects before acting. On refusal return {failed,final:true}. ' +
      'While waiting on a watch, end the turn without submitting. On wake finish this task, never call next.',
    'Submit with t3_submit_output using json: JSON.stringify(value).'].filter(Boolean).join('\n');
  const options = { brief, returns: returnsFor(task, parent) };
  if (parent) {
    Object.assign(options, { thread: { threadId: config.thread }, quiet: '24 hours', timeout: '7 days' });
  } else {
    const pick = yield* command(config, 'pick/' + id, 'pick', task);
    const candidate = config.candidates.find(c => c.provider === pick.provider && c.model === pick.model && c.effort === pick.effort);
    if (!candidate) return yield* command(config, 'done/' + id, 'done', task,
      { failed: pick.blocked || 'picked model or effort is unavailable', final: true });
    const model = { instanceId: pick.provider, model: pick.model };
    if (pick.effort) model.options = [{ id: candidate.option, value: pick.effort }];
    Object.assign(options, { project: config.project, runtimeMode: config.runtimeMode, model, timeout: '3 hours' });
    if (task.kind === 'code') options.workspace = { type: 'worktree' };
  }
  return { id, task, options };
});

const record = Effect.fn(function* (config, { id, task }, answer) {
  const parent = task.taskType === 'parent';
  if (answer.outcome === 'failed' && (parent || answer.reason.includes('could not be stopped'))) {
    return yield* command(config, 'reconcile/' + id, 'reconcile', task, answer.reason);
  }
  const report = answer.outcome === 'done' ? answer.value : { failed: answer.reason,
    final: !answer.thread || task.attempt >= 3 || answer.reason.includes('turn was stopped') };
  return yield* command(config, 'done/' + id, 'done', task, report);
});

const runParents = Effect.fn(function* (config, parents) {
  for (const job of parents) {
    const answer = yield* agent.try('parent/' + job.id, job.options);
    yield* record(config, job, answer);
  }
});

const runAgents = Effect.fn(function* (config, jobs) {
  const answers = yield* Effect.all(jobs.map(job => agent.try('agent/' + job.id, job.options)), { concurrency: 3 });
  for (const [i, job] of jobs.entries()) yield* record(config, job, answers[i]);
});

workflow('srulik-graph', { version: 1, payload: Schema.String }, Effect.fn(function* (ticket, run) {
  const config = yield* journal('claim', async () => {
    if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(ticket)) throw Error('invalid ticket');
    const launch = JSON.parse(await readFile(join(__dirname, '.srulik', ticket + '.json'), 'utf8'));
    const { claim } = require(join(launch.scripts, 'launch.js'));
    return claim(launch.runDir, run.id) === run.id ? launch : null;
  });
  if (!config) return { state: 'superseded' };
  for (let batch = 1; ; batch++) {
    const tasks = yield* command(config, 'next/' + batch, 'next');
    if (!tasks.length) return yield* command(config, 'status', 'status');
    // A waiting parent must not block independent agents or receive two output requests at once.
    const parents = [], agents = [];
    for (const task of tasks) {
      const job = yield* prepare(config, task);
      if (job) (task.taskType === 'parent' ? parents : agents).push(job);
    }
    yield* Effect.all([runParents(config, parents), runAgents(config, agents)], { concurrency: 2 });
    yield* command(config, 'writes/' + batch, 'writes');
  }
}));
