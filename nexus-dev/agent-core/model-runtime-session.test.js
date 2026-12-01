import test from "node:test";
import assert from "node:assert/strict";
import { buildCodingPrompt, cancelModelGeneration, createModelRuntimeSession, getRuntimeLimits, runModelGeneration, unloadRuntimeModel } from "./model-runtime-session.js";

const adapter = (overrides = {}) => ({
  async loadModel(id) { assert.equal(id, "local-test-model"); },
  async *generateStream() { yield "hello "; yield "world"; },
  async cancel(id) { assert.equal(id, "s1"); },
  async unloadModel(id) { assert.equal(id, "local-test-model"); },
  ...overrides,
});

test("creates a validated session and bounds prompt context", () => {
  assert.throws(() => createModelRuntimeSession({ task: "x" }), /Model ID/);
  const s = createModelRuntimeSession({ id: "s1", modelId: "local-test-model", task: "Fix bug" });
  assert.equal(s.status, "created");
  const prompt = buildCodingPrompt({ task: "Fix bug", files: [{ path: "a.js", content: "x".repeat(5000) }] });
  assert.ok(prompt.length <= getRuntimeLimits().maxPromptChars);
  assert.match(prompt, /FILE: a.js/);
});

test("loads and streams output with bounded token request", async () => {
  const s = createModelRuntimeSession({ id: "s1", modelId: "local-test-model", task: "Explain" });
  const seen = [];
  const result = await runModelGeneration(s, adapter(), { maxTokens: 99999, onChunk: (chunk) => seen.push(chunk), now: 1, finishedAt: 2 });
  assert.equal(result.status, "completed");
  assert.equal(result.output, "hello world");
  assert.equal(result.chunks, 2);
  assert.deepEqual(seen, ["hello ", "world"]);
  assert.equal(result.startedAt, 1);
  assert.equal(result.finishedAt, 2);
});

test("reports adapter errors without pretending generation succeeded", async () => {
  const s = createModelRuntimeSession({ modelId: "local-test-model", task: "Explain" });
  const result = await runModelGeneration(s, adapter({ async loadModel() { throw new Error("native runtime missing"); } }));
  assert.equal(result.status, "failed");
  assert.match(result.error, /native runtime missing/);
});

test("handles cancellation and adapter lifecycle capabilities", async () => {
  const controller = new AbortController();
  controller.abort();
  const s = createModelRuntimeSession({ id: "s1", modelId: "local-test-model", task: "Stop" });
  const result = await runModelGeneration(s, adapter(), { signal: controller.signal });
  assert.equal(result.status, "cancelled");
  assert.deepEqual(await cancelModelGeneration(adapter(), "s1"), { cancelled: true });
  assert.deepEqual(await unloadRuntimeModel(adapter(), "local-test-model"), { unloaded: true });
  assert.deepEqual(await cancelModelGeneration({}, "s1"), { cancelled: false, reason: "cancel-not-supported" });
});

test("rejects invalid runtime streams", async () => {
  const s = createModelRuntimeSession({ modelId: "local-test-model", task: "Generate" });
  const result = await runModelGeneration(s, adapter({ async generateStream() { return "not-stream"; } }));
  assert.equal(result.status, "failed");
  assert.match(result.error, /async iterable/);
});
