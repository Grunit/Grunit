import test from "node:test";
import assert from "node:assert/strict";
import { createWorkflow, getReadySteps, startStep, recordStepResult } from "./autonomous-workflow.js";

test("dependency graph only exposes ready steps and progresses", () => {
  const w = createWorkflow({ steps: [{ id: "scan" }, { id: "edit", dependsOn: ["scan"] }, { id: "test", dependsOn: ["edit"] }] });
  assert.deepEqual(getReadySteps(w), ["scan"]);
  startStep(w, "scan"); recordStepResult(w, "scan", { ok: true, output: "scan ok" });
  assert.deepEqual(getReadySteps(w), ["edit"]);
  startStep(w, "edit"); recordStepResult(w, "edit", { ok: true });
  startStep(w, "test"); recordStepResult(w, "test", { ok: true });
  assert.equal(w.state, "completed");
});
test("failed step retries up to bounded attempts", () => {
  const w = createWorkflow({ steps: [{ id: "compile" }] });
  for (let i = 0; i < 3; i++) { startStep(w, "compile"); recordStepResult(w, "compile", { ok: false, error: "compile failed" }); }
  assert.equal(w.steps[0].state, "failed");
  assert.equal(w.state, "failed");
});
test("rejects unknown dependency and cycle", () => {
  assert.throws(() => createWorkflow({ steps: [{ id: "a", dependsOn: ["missing"] }] }));
  assert.throws(() => createWorkflow({ steps: [{ id: "a", dependsOn: ["b"] }, { id: "b", dependsOn: ["a"] }] }), /cycle/);
});
test("rejects duplicate IDs and oversized plans", () => {
  assert.throws(() => createWorkflow({ steps: [{ id: "x" }, { id: "x" }] }));
  assert.throws(() => createWorkflow({ steps: Array.from({ length: 41 }, (_, i) => ({ id: "s" + i })) }));
});
test("cannot start dependent step before prerequisite or start twice", () => {
  const w = createWorkflow({ steps: [{ id: "one" }, { id: "two", dependsOn: ["one"] }] });
  assert.throws(() => startStep(w, "two"));
  startStep(w, "one");
  assert.throws(() => startStep(w, "one"));
});
