import test from "node:test";
import assert from "node:assert/strict";
import { createConversationContext, resolveConversationReference, MAX_HISTORY } from "./conversation-context.js";

test("resolves a short follow-up to the latest task in the active project", () => {
  const history = [
    { role: "user", content: "Создай приложение для заметок", projectId: "notes", taskId: "t1", summary: "Android приложение заметок" },
    { role: "user", content: "Добавь туда поиск", projectId: "notes", taskId: "t2", summary: "Добавить поиск в приложение заметок" }
  ];
  const result = resolveConversationReference("Исправь это", { history, activeProjectId: "notes" });
  assert.equal(result.isFollowUp, true);
  assert.equal(result.reference.taskId, "t2");
  assert.equal(result.confidence, "high");
});

test("asks for clarification instead of guessing without context", () => {
  const result = resolveConversationReference("Добавь туда голос", { history: [] });
  assert.equal(result.needsClarification, true);
  assert.equal(result.reference, null);
});

test("does not cross project boundaries", () => {
  const history = [{ role: "user", content: "Сделай интернет-магазин", projectId: "shop" }];
  const result = resolveConversationReference("Измени это", { history, activeProjectId: "finance" });
  assert.equal(result.needsClarification, true);
});

test("does not classify a self-contained request as a follow-up", () => {
  const result = resolveConversationReference("Создай новое приложение погоды", { history: [] });
  assert.equal(result.isFollowUp, false);
});

test("bounds and sanitizes conversation history", () => {
  const history = Array.from({ length: MAX_HISTORY + 5 }, (_, i) => ({ role: "user", content: "Задача " + i }));
  const result = createConversationContext(history);
  assert.equal(result.length, MAX_HISTORY);
  assert.equal(result.at(-1).content, "Задача " + (MAX_HISTORY + 4));
});
