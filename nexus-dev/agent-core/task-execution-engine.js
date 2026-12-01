'use strict';

const MAX_TASKS = 30;
const MUTATING_ACTIONS = new Set(['create', 'update', 'delete']);
const TERMINAL = new Set(['completed', 'failed', 'blocked']);

function cloneTask(task) {
  return { ...task, dependencies: Array.isArray(task.dependencies) ? [...task.dependencies] : [] };
}

function validate(tasks) {
  if (!Array.isArray(tasks) || tasks.length > MAX_TASKS) throw new Error(`tasks must be an array of at most ${MAX_TASKS}`);
  const ids = new Set();
  for (const task of tasks) {
    if (!task || typeof task.id !== 'string' || !task.id.trim()) throw new Error('task id is required');
    if (ids.has(task.id)) throw new Error(`duplicate task id: ${task.id}`);
    ids.add(task.id);
    if (!['inspect', 'create', 'update', 'delete', 'test', 'build'].includes(task.action)) throw new Error(`invalid action for ${task.id}`);
    if (task.dependencies !== undefined && !Array.isArray(task.dependencies)) throw new Error(`dependencies must be an array for ${task.id}`);
  }
  for (const task of tasks) for (const dep of task.dependencies || []) {
    if (!ids.has(dep)) throw new Error(`missing dependency ${dep} for ${task.id}`);
    if (dep === task.id) throw new Error(`self dependency for ${task.id}`);
  }
  return tasks;
}

function makeSnapshot(tasks, runId = null) {
  return Object.freeze({
    runId,
    tasks: Object.freeze(tasks.map(t => Object.freeze({ ...t, dependencies: Object.freeze([...t.dependencies]) }))),
  });
}

async function runExecutionEngine(options = {}) {
  const executor = options.executor;
  if (typeof executor !== 'function') throw new Error('executor callback is required');
  const approved = options.approved === true;
  const initial = options.checkpoint && Array.isArray(options.checkpoint.tasks)
    ? options.checkpoint.tasks.map(cloneTask)
    : validate(options.tasks || []).map(task => ({ ...cloneTask(task), status: 'queued', result: null, error: null }));
  validate(initial);
  if (options.checkpoint && approved) for (const task of initial) if (task.status === 'awaiting_approval') {
    task.status = 'queued'; task.error = null;
  }
  const runId = options.checkpoint?.runId || options.runId || null;
  const limit = Number.isInteger(options.maxSteps) && options.maxSteps >= 0 ? Math.min(options.maxSteps, MAX_TASKS) : MAX_TASKS;
  let steps = 0;

  while (steps < limit) {
    let changed = false;
    for (const task of initial) {
      if (task.status !== 'queued') continue;
      const deps = task.dependencies.map(id => initial.find(item => item.id === id));
      if (deps.some(dep => TERMINAL.has(dep.status) && dep.status !== 'completed')) {
        task.status = 'blocked'; task.error = 'dependency did not complete'; changed = true; continue;
      }
      if (deps.some(dep => dep.status !== 'completed')) continue;
      if (MUTATING_ACTIONS.has(task.action) && !approved) {
        task.status = 'awaiting_approval'; task.error = 'approval required'; changed = true; continue;
      }
      task.status = 'running';
      changed = true;
      steps += 1;
      try {
        task.result = await executor(Object.freeze({ ...task, dependencies: Object.freeze([...task.dependencies]) }));
        task.status = 'completed'; task.error = null;
      } catch (error) {
        task.status = 'failed'; task.error = String(error && error.message ? error.message : error).slice(0, 500);
      }
      if (steps >= limit) break;
    }
    if (!changed) break;
  }
  const pending = initial.some(task => task.status === 'queued' || task.status === 'running');
  return Object.freeze({
    runId,
    status: initial.some(t => t.status === 'awaiting_approval') ? 'awaiting_approval' : pending ? 'paused' : initial.some(t => t.status === 'failed' || t.status === 'blocked') ? 'failed' : 'completed',
    stepsExecuted: steps,
    checkpoint: makeSnapshot(initial, runId),
  });
}

module.exports = { runExecutionEngine, MAX_TASKS };
