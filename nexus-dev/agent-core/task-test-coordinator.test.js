import test from "node:test";
import assert from "node:assert/strict";
import { createTaskTestCoordinator, normalizeTasks } from "./task-test-coordinator.js";

test("runs independent tasks in parallel and respects dependencies", async () => {
  const calls = [];
  const coordinator = createTaskTestCoordinator({
    execute: async task => { calls.push(task.id); return { id: task.id }; },
    verify: async (_task, output) => ({ passed: true, summary: output.id + " verified" })
  });
  const result = await coordinator.run([
    { id: "design", title: "Design" },
    { id: "api", title: "API" },
    { id: "ui", title: "UI", dependsOn: ["design"] },
    { id: "package", title: "Package", dependsOn: ["api", "ui"] }
  ], { parallel: 2 });
  assert.equal(result.status, "completed");
  assert.equal(result.totals.done, 4);
  assert.ok(calls.indexOf("design") < calls.indexOf("ui"));
  assert.ok(calls.indexOf("api") < calls.indexOf("package"));
});

test("verification failure invokes bounded repair and verifies again", async () => {
  let checks = 0, repairs = 0;
  const coordinator = createTaskTestCoordinator({
    execute: async () => "initial",
    verify: async () => ({ passed: ++checks > 1, summary: "check" }),
    repair: async () => { repairs++; return "fixed"; }
  });
  const result = await coordinator.run([{ id: "build", title: "Build" }], { maxRepairs: 2 });
  assert.equal(result.tasks[0].status, "done");
  assert.equal(repairs, 1);
});

test("failed verification blocks dependent tasks", async () => {
  const coordinator = createTaskTestCoordinator({
    execute: async task => task.id,
    verify: async (_task, output) => ({ passed: output !== "compile" })
  });
  const result = await coordinator.run([
    { id: "compile", title: "Compile" },
    { id: "package", title: "Package", dependsOn: ["compile"] }
  ]);
  assert.equal(result.tasks.find(x => x.id === "compile").status, "failed");
  assert.equal(result.tasks.find(x => x.id === "package").status, "blocked");
});

test("rejects cycles and unknown dependencies before execution", () => {
  assert.throws(() => normalizeTasks([
    { id: "a", title: "A", dependsOn: ["b"] },
    { id: "b", title: "B", dependsOn: ["a"] }
  ]), /cycle/i);
  assert.throws(() => normalizeTasks([{ id: "a", title: "A", dependsOn: ["missing"] }]), /Unknown dependency/);
});

test("requires explicit execution and verification adapters", () => {
  assert.throws(() => createTaskTestCoordinator({ execute: async () => {} }), /adapters/);
});

test("propagates blocked status through multiple dependent stages", async () => {
  const coordinator = createTaskTestCoordinator({
    execute: async task => task.id,
    verify: async (_task, output) => ({ passed: output !== "first" })
  });
  const result = await coordinator.run([
    { id: "first", title: "First" },
    { id: "second", title: "Second", dependsOn: ["first"] },
    { id: "third", title: "Third", dependsOn: ["second"] }
  ]);
  assert.deepEqual(result.tasks.map(task => task.status), ["failed", "blocked", "blocked"]);
  assert.equal(result.totals.blocked, 2);
});
