'use strict';
const assert = require('node:assert/strict');
const { runExecutionEngine } = require('./task-execution-engine');

(async () => {
  let called = [];
  const tasks = [
    { id: 'a', action: 'inspect' },
    { id: 'b', action: 'create', dependencies: ['a'] },
    { id: 'c', action: 'test', dependencies: ['b'] },
  ];
  const awaiting = await runExecutionEngine({ tasks, executor: async t => { called.push(t.id); return 'ok'; } });
  assert.deepEqual(called, ['a']);
  assert.equal(awaiting.status, 'awaiting_approval');
  assert.equal(awaiting.checkpoint.tasks[1].status, 'awaiting_approval');

  called = [];
  const resumed = await runExecutionEngine({ checkpoint: awaiting.checkpoint, approved: true, executor: async t => { called.push(t.id); return t.id; } });
  assert.deepEqual(called, ['b', 'c']);
  assert.equal(resumed.status, 'completed');

  const failure = await runExecutionEngine({ tasks: [{ id: 'x', action: 'inspect' }, { id: 'y', action: 'test', dependencies: ['x'] }], executor: async t => { if (t.id === 'x') throw new Error('broken'); } });
  assert.equal(failure.checkpoint.tasks[0].status, 'failed');
  assert.equal(failure.checkpoint.tasks[1].status, 'blocked');
  assert.equal(failure.status, 'failed');

  const paused = await runExecutionEngine({ tasks: [{ id: '1', action: 'inspect' }, { id: '2', action: 'test' }], maxSteps: 1, executor: async () => 'ok' });
  assert.equal(paused.status, 'paused');
  assert.equal(paused.stepsExecuted, 1);

  await assert.rejects(() => runExecutionEngine({ tasks: [{ id: 'a', action: 'inspect', dependencies: ['missing'] }], executor: async () => null }), /missing dependency/);
  console.log('task execution engine tests passed');
})().catch(e => { console.error(e); process.exitCode = 1; });
