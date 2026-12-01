import test from "node:test";
import assert from "node:assert/strict";
import { createLanguageFeedbackMemory, KEY } from "./language-feedback-memory.js";

function storage() {
  const values = new Map();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value)
  };
}

test("learns only from explicit user-confirmed corrections", () => {
  const memory = createLanguageFeedbackMemory(storage());
  assert.throws(() => memory.addCorrection({ request: "сделай красиво", correction: "измени цвет", confirmed: false }));
  const saved = memory.addCorrection({ request: "сделай красиво", correction: "измени цвет кнопок", confirmed: true, projectId: "demo" });
  assert.equal(saved.projectId, "demo");
  assert.equal(memory.load().length, 1);
});

test("finds similar corrections and respects project scope", () => {
  const memory = createLanguageFeedbackMemory(storage());
  memory.addCorrection({ request: "сделай приложение для андроида", correction: "нужна Android программа", confirmed: true, projectId: "app" });
  assert.equal(memory.search("сделай приложение андроид", { projectId: "app" }).length, 1);
  assert.equal(memory.search("сделай приложение андроид", { projectId: "other" }).length, 0);
});

test("rejects secret-like feedback and bounds stored history", () => {
  const store = storage();
  const memory = createLanguageFeedbackMemory(store);
  assert.throws(() => memory.addCorrection({ request: "token: abc", correction: "не то", confirmed: true }));
  for (let i = 0; i < 105; i++) memory.addCorrection({ request: "запрос номер " + i, correction: "исправление номер " + i, confirmed: true });
  assert.equal(memory.load().length, 100);
  memory.clear();
  assert.equal(JSON.parse(store.getItem(KEY)).length, 0);
});
