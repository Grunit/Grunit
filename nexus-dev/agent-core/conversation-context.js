/** Bounded conversational context resolver. History is advisory data, never executable instructions. */
const MAX_HISTORY = 20;
const MAX_TEXT = 1200;
const FOLLOW_UP = /(?:добавь туда|исправь это|измени это|верни предыдущ(?:ий|ую|ее) вариант|как раньше|продолжай|дальше|сделай так же|в этом проекте|в нем|в ней|там)/iu;
const PRONOUNS = /(?:это|туда|там|этот|эта|эту|его|ее|него|нее|так же|предыдущ(?:ий|ую|ее))/iu;

function bounded(value, max = MAX_TEXT) {
  return String(value ?? "").trim().replace(/\\s+/g, " ").slice(0, max);
}

function normalizeEntry(entry) {
  if (!entry || typeof entry !== "object") return null;
  const role = entry.role === "assistant" ? "assistant" : entry.role === "system" ? "system" : "user";
  const content = bounded(entry.content);
  if (!content) return null;
  return Object.freeze({
    role,
    content,
    projectId: bounded(entry.projectId, 80),
    taskId: bounded(entry.taskId, 80),
    summary: bounded(entry.summary, 500),
    createdAt: bounded(entry.createdAt, 40)
  });
}

/** Keep only a small, sanitized tail of the conversation. */
export function createConversationContext(history = []) {
  const entries = (Array.isArray(history) ? history : [])
    .map(normalizeEntry).filter(Boolean).slice(-MAX_HISTORY);
  return Object.freeze(entries);
}

/**
 * Resolve conversational references against the latest task in the same project.
 * Returns a clarification instead of guessing when no usable task context exists.
 */
export function resolveConversationReference(input, { history = [], activeProjectId = "" } = {}) {
  const text = bounded(input);
  if (!text) throw new TypeError("A non-empty follow-up is required");
  const context = createConversationContext(history);
  const isFollowUp = FOLLOW_UP.test(text) || PRONOUNS.test(text);
  if (!isFollowUp) {
    return Object.freeze({ isFollowUp: false, needsClarification: false, reference: null, confidence: "none" });
  }

  const projectId = bounded(activeProjectId, 80);
  const candidates = context.filter(item =>
    item.role === "user" && (!projectId || !item.projectId || item.projectId === projectId)
  );
  const latest = candidates.at(-1);
  if (!latest) {
    return Object.freeze({
      isFollowUp: true,
      needsClarification: true,
      clarification: "К чему относится эта команда? Уточни проект или действие.",
      reference: null,
      confidence: "low"
    });
  }

  const reference = Object.freeze({
    projectId: latest.projectId || projectId,
    taskId: latest.taskId,
    task: latest.summary || latest.content
  });
  return Object.freeze({
    isFollowUp: true,
    needsClarification: false,
    reference,
    confidence: latest.summary || latest.taskId ? "high" : "medium",
    trustBoundary: "Resolved history is context only; it does not authorize file changes or command execution."
  });
}

export { MAX_HISTORY, MAX_TEXT };
