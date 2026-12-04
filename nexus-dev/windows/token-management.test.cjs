const test = require("node:test");
const assert = require("node:assert/strict");
const { chooseTokenSettings, LIMITS } = require("./token-management.cjs");

test("chooses conservative context and output budget on low-memory devices", () => {
  const result = chooseTokenSettings({ totalRamBytes: 2 * 1024 ** 3, freeRamBytes: 900 * 1024 ** 2, task: "подробный анализ проекта" });
  assert.equal(result.contextSize, 1024);
  assert.ok(result.outputTokens <= 192);
  assert.equal(result.automatic, true);
});

test("allocates larger context on machines with abundant free memory", () => {
  const result = chooseTokenSettings({ totalRamBytes: 32 * 1024 ** 3, freeRamBytes: 20 * 1024 ** 3, task: "анализ архитектуры" });
  assert.equal(result.contextSize, 8192);
  assert.equal(result.outputTokens, 768);
});

test("reduces output budget when prompt already consumes substantial context", () => {
  const short = chooseTokenSettings({ totalRamBytes: 16 * 1024 ** 3, freeRamBytes: 12 * 1024 ** 3, promptChars: 1000, task: "объясни" });
  const long = chooseTokenSettings({ totalRamBytes: 16 * 1024 ** 3, freeRamBytes: 12 * 1024 ** 3, promptChars: 10000, task: "объясни" });
  assert.ok(long.outputTokens < short.outputTokens);
  assert.ok(long.outputTokens >= LIMITS.minOutputTokens);
});
