import test from "node:test";
import assert from "node:assert/strict";
import { createTaskMemory, mergeTaskMemory, serializeTaskMemory, restoreTaskMemory } from "./persistent-task-memory.js";

test("creates bounded task snapshot with checkpoint", () => {
  const m = createTaskMemory({ projectId: "proj", taskId: "task1", summary: "Implement feature", decisions: ["Use module"], changedFiles: ["a.js"], checkpoint: { stage: "test", stepId: "run", revision: 4 } });
  assert.equal(m.checkpoint.stage, "test");
  assert.equal(m.checkpoint.revision, 4);
});
test("merge keeps prior fields when omitted", () => {
  const a = createTaskMemory({ projectId: "proj", taskId: "task1", summary: "first", decisions: ["A"] });
  const b = mergeTaskMemory(a, { summary: "updated" });
  assert.equal(b.summary, "updated");
  assert.deepEqual(b.decisions, ["A"]);
});
test("round trip serialization", () => {
  const a = createTaskMemory({ projectId: "p", taskId: "t", changedFiles: ["file.kt"] });
  assert.deepEqual(restoreTaskMemory(serializeTaskMemory(a)).changedFiles, ["file.kt"]);
});
test("bounds list length and strings", () => {
  const a = createTaskMemory({ projectId: "p", taskId: "t", decisions: Array.from({ length: 130 }, (_, i) => String(i)), summary: "x".repeat(5000) });
  assert.equal(a.decisions.length, 100);
  assert.equal(a.summary.length, 4000);
});
test("rejects malformed identifiers and incompatible schema", () => {
  assert.throws(() => createTaskMemory({ projectId: "p", taskId: "../bad" }));
  assert.throws(() => restoreTaskMemory(JSON.stringify({ schemaVersion: 99 })));
});
