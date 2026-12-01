/**
 * NEXUS DEV local task engine — dependency-free, offline-friendly.
 * This is a task/workflow core, not an AI model. A local model adapter will
 * plug into the explicit hooks later.
 */
(function (root) {
  "use strict";
  const STATES = ["queued", "planning", "working", "testing", "blocked", "done", "failed"];
  function makeTask(title, details = "") {
    const cleanTitle = String(title || "").trim();
    if (!cleanTitle) throw new Error("Task title cannot be empty");
    return {
      id: "nx-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8),
      title: cleanTitle,
      details: String(details || ""),
      state: "queued",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      checklist: [],
      lessons: [],
      attempts: 0
    };
  }
  function transition(task, nextState, note = "") {
    if (!STATES.includes(nextState)) throw new Error("Unknown task state: " + nextState);
    const allowed = {
      queued: ["planning", "failed"],
      planning: ["working", "blocked", "failed"],
      working: ["testing", "blocked", "failed"],
      testing: ["working", "done", "blocked", "failed"],
      blocked: ["queued", "planning", "failed"],
      failed: ["queued", "planning"],
      done: []
    };
    if (!allowed[task.state].includes(nextState)) {
      throw new Error("Invalid transition " + task.state + " -> " + nextState);
    }
    const copy = Object.assign({}, task, {
      state: nextState,
      updatedAt: new Date().toISOString(),
      attempts: task.attempts + (nextState === "working" ? 1 : 0)
    });
    if (note) copy.lessons = task.lessons.concat({ at: copy.updatedAt, note: String(note) });
    return copy;
  }
  function addChecklistItem(task, text) {
    const item = String(text || "").trim();
    if (!item) throw new Error("Checklist item cannot be empty");
    return Object.assign({}, task, {
      checklist: task.checklist.concat({ text: item, checked: false }),
      updatedAt: new Date().toISOString()
    });
  }
  function checkItem(task, index, checked = true) {
    if (!Number.isInteger(index) || index < 0 || index >= task.checklist.length) {
      throw new RangeError("Checklist index out of range");
    }
    const checklist = task.checklist.map((item, i) => i === index ? Object.assign({}, item, { checked: Boolean(checked) }) : item);
    return Object.assign({}, task, { checklist, updatedAt: new Date().toISOString() });
  }
  function serialize(tasks) { return JSON.stringify(tasks, null, 2); }
  const api = { STATES, makeTask, transition, addChecklistItem, checkItem, serialize };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.NexusTaskEngine = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
