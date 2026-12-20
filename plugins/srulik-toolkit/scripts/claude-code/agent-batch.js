export const meta = {
  name: 'srulik-agent-batch',
  description: 'Run one explicitly authorized batch of Claude graph agents.'
}

if (args?.optedIn !== true) throw Error('explicit Workflow opt-in required');
const tasks = args.tasks;
const keys = new Set();
if (!Array.isArray(tasks) || !tasks.length || tasks.length > 1000) throw Error('invalid batch');
for (const task of tasks) {
  if (task.taskType !== 'agent' || task.write || !task.key || keys.has(task.key) ||
      !['opus', 'sonnet', 'haiku', 'fable'].includes(task.model) ||
      !['low', 'medium', 'high', 'xhigh', 'max'].includes(task.effort) ||
      !Array.isArray(task.fields) || typeof task.brief !== 'string') throw Error('invalid batch task');
  keys.add(task.key);
}

const results = await pipeline(tasks, task => agent(task.brief, {
  label: task.key, model: task.model, effort: task.effort,
  ...(task.kind === 'code' ? { isolation: 'worktree' } : {}),
  schema: { type: 'object', properties: Object.fromEntries(task.fields.map(field => [field, {}])), required: task.fields }
}));
return tasks.map(({ key }, index) => ({ key, value: results[index] }));
