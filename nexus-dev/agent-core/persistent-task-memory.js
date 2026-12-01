/**
 * NEXUS DEV persistent task memory primitives.
 * Platform persistence is injected; this module validates, bounds, and serializes snapshots.
 */
const MAX_TASKS = 100;
const MAX_TEXT = 4000;
const validTaskId = (id) => typeof id === "string" && /^[a-zA-Z0-9_-]{1,64}$/.test(id);
const clean = (s, limit = MAX_TEXT) => typeof s === "string" ? s.slice(0, limit) : "";

export function createTaskMemory({ projectId, taskId, summary = "", decisions = [], changedFiles = [], errors = [], checkpoint = {} } = {}) {
  if (typeof projectId !== "string" || projectId.length === 0 || projectId.length > 128) throw new TypeError("projectId required");
  if (!validTaskId(taskId)) throw new TypeError("invalid taskId");
  const bounded = (arr, label) => {
    if (!Array.isArray(arr)) throw new TypeError(label + " must be an array");
    return arr.slice(0, MAX_TASKS).map((v) => clean(String(v)));
  };
  return {
    schemaVersion: 1,
    projectId: clean(projectId, 128),
    taskId,
    summary: clean(summary),
    decisions: bounded(decisions, "decisions"),
    changedFiles: bounded(changedFiles, "changedFiles"),
    errors: bounded(errors, "errors"),
    checkpoint: { stage: clean(checkpoint.stage, 128), stepId: clean(checkpoint.stepId, 64), revision: Number.isInteger(checkpoint.revision) && checkpoint.revision >= 0 ? checkpoint.revision : 0 },
    updatedAt: Date.now()
  };
}

export function mergeTaskMemory(previous, update = {}) {
  const base = previous && previous.schemaVersion === 1 ? previous : null;
  const value = createTaskMemory({
    projectId: update.projectId ?? base?.projectId,
    taskId: update.taskId ?? base?.taskId,
    summary: update.summary ?? base?.summary ?? "",
    decisions: update.decisions ?? base?.decisions ?? [],
    changedFiles: update.changedFiles ?? base?.changedFiles ?? [],
    errors: update.errors ?? base?.errors ?? [],
    checkpoint: update.checkpoint ?? base?.checkpoint ?? {}
  });
  return value;
}

export function serializeTaskMemory(memory) {
  const normalized = createTaskMemory(memory);
  return JSON.stringify(normalized);
}

export function restoreTaskMemory(serialized) {
  if (typeof serialized !== "string" || serialized.length > 250000) throw new TypeError("memory snapshot invalid or too large");
  const parsed = JSON.parse(serialized);
  if (!parsed || parsed.schemaVersion !== 1) throw new TypeError("unsupported memory schema");
  return createTaskMemory(parsed);
}
