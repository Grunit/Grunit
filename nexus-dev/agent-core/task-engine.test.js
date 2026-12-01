// Run locally with: node --test task-engine.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const engine = require("./task-engine.js");

test("creates task with initial queued state", () => {
  const task = engine.makeTask("Build offline app");
  assert.equal(task.title, "Build offline app");
  assert.equal(task.state, "queued");
  assert.equal(task.attempts, 0);
});

test("supports valid workflow transitions and counts attempts", () => {
  let task = engine.makeTask("Test workflow");
  task = engine.transition(task, "planning");
  task = engine.transition(task, "working");
  assert.equal(task.attempts, 1);
  task = engine.transition(task, "testing");
  task = engine.transition(task, "done");
  assert.equal(task.state, "done");
});

test("rejects invalid transition", () => {
  const task = engine.makeTask("Invalid workflow");
  assert.throws(() => engine.transition(task, "done"), /Invalid transition/);
});

test("checklist updates immutably", () => {
  let task = engine.addChecklistItem(engine.makeTask("Checklist"), "Run tests");
  task = engine.checkItem(task, 0, true);
  assert.equal(task.checklist[0].checked, true);
  assert.equal(task.checklist.length, 1);
});

test("rejects blank tasks and out-of-range checklist indices", () => {
  assert.throws(() => engine.makeTask("  "), /cannot be empty/);
  const task = engine.makeTask("Range test");
  assert.throws(() => engine.checkItem(task, 1), /out of range/);
});
