import test from "node:test";
import assert from "node:assert/strict";
import { analyzeNaturalLanguage, normalizeRussianText } from "./natural-language-understanding.js";

test("normalizes common Russian typos and filler words", () => {
  const result = normalizeRussianText("Ну, зделай пж приложение для андройда!");
  assert.equal(result.normalized, "сделай приложение для андроида");
});

test("understands a plain-language Android offline app request", () => {
  const result = analyzeNaturalLanguage("Сделай мне приложение для учёта расходов на андройд, чтобы работало без интеренета");
  assert.equal(result.primaryIntent, "create_project");
  assert.equal(result.platform, "android");
  assert.equal(result.offline, true);
  assert.equal(result.confidence, "high");
});

test("extracts requested features from conversational language", () => {
  const result = analyzeNaturalLanguage("Добавь голосовой ввод, уведомления, графики и защиту данных");
  assert.equal(result.primaryIntent, "add_feature");
  assert.deepEqual(result.features, ["notifications", "voice", "analytics", "security"]);
});

test("recognizes repair, continuation and design requests", () => {
  assert.ok(analyzeNaturalLanguage("Почини, приложение постоянно вылетает").intents.includes("fix_bug"));
  assert.equal(analyzeNaturalLanguage("Продолжай с того места, где остановился").primaryIntent, "continue");
  assert.ok(analyzeNaturalLanguage("Сделай интерфейс более лаконичным").intents.includes("improve_design"));
});

test("does not invent intent for an unclear short phrase", () => {
  const result = analyzeNaturalLanguage("ну вот это");
  assert.equal(result.primaryIntent, "unknown");
  assert.equal(result.needsClarification, true);
});

test("rejects empty and oversized text", () => {
  assert.throws(() => analyzeNaturalLanguage(""));
  assert.throws(() => analyzeNaturalLanguage("x".repeat(4001)));
});


test("understands casual requests with polite words and typos", () => {
  const result = analyzeNaturalLanguage("Ну, сделай мне приложение для андройда, чтобы оно не вылетало");
  assert.equal(result.primaryIntent, "create_project");
  assert.equal(result.platform, "android");
  assert.ok(result.normalized.includes("андроида"));
});

test("recognizes everyday phrases for repair and design", () => {
  assert.ok(analyzeNaturalLanguage("Оно вообще не запускается").intents.includes("fix_bug"));
  assert.ok(analyzeNaturalLanguage("Сделай интерфейс попроще").intents.includes("improve_design"));
  assert.ok(analyzeNaturalLanguage("Можешь добавить возможность фотографировать").intents.includes("add_feature"));
});


test("uses confirmed local corrections only as advisory examples", () => {
  const feedbackMemory = { search: (query, options) => [{ request: "сделай приложение", correction: "создай Android проект", score: 0.8 }] };
  const result = analyzeNaturalLanguage("Хочу приложение для андроида", { feedbackMemory, projectId: "demo" });
  assert.equal(result.primaryIntent, "create_project");
  assert.equal(result.learnedExamples.length, 1);
  assert.equal(result.requiresApproval, true);
  assert.equal(result.networkAllowed, false);
});
