import test from "node:test";
import assert from "node:assert/strict";
import api from "./model-runtime-contract.js";

test("runtime requires generate and stays offline", () => {
  assert.throws(() => api.validateRuntime({}), /generate/);
  assert.throws(() => api.validateRuntime({ generate() {}, networkEnabled: true }), /network/);
  assert.throws(() => api.validateRuntime({ generate() {} }), /explicitly disable/);
  assert.equal(api.validateRuntime({ generate() {}, networkEnabled: false }).networkEnabled, false);
});

test("request clamps token count and never permits network", () => {
  const request = api.makeRequest("hello", { maxTokens: 99999, temperature: 2 });
  assert.equal(request.maxTokens, 4096);
  assert.equal(request.temperature, 1);
  assert.equal(request.networkAllowed, false);
});

test("prompt size is bounded", () => {
  assert.throws(() => api.makeRequest("x".repeat(api.LIMITS.context + 1)), /size limit/);
});

test("generate accepts host runtime result and bounds output", async () => {
  assert.equal(await api.generate({ generate: async () => ({ text: "ok", request: {} }), networkEnabled: false }, "prompt"), "ok");
  assert.throws(() => api.cleanText("x".repeat(api.LIMITS.output + 1), api.LIMITS.output, "output"), /size limit/);
});
