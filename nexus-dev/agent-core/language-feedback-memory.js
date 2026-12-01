/** Explicit, bounded learning from user-confirmed language corrections. No model weights are changed. */
const KEY = "nexus.language.feedback.v1";
const MAX_ITEMS = 100;
const MAX_TEXT = 1000;
const SECRET = /(?:api[_-]?key|token|password|парол|секрет|bearer)\s*[:=]/iu;

function clean(value, field) {
  const text = String(value ?? "").trim().replace(/\s+/g, " ");
  if (!text || text.length > MAX_TEXT || SECRET.test(text)) {
    throw new TypeError("Invalid or sensitive language feedback: " + field);
  }
  return text;
}

function tokens(value) {
  return new Set(String(value).toLocaleLowerCase("ru-RU")
    .replace(/ё/g, "е").match(/[\p{L}\p{N}]{2,}/gu) || []);
}

function similarity(a, b) {
  const left = tokens(a), right = tokens(b);
  if (!left.size || !right.size) return 0;
  let overlap = 0;
  for (const token of left) if (right.has(token)) overlap++;
  return overlap / (left.size + right.size - overlap);
}

export function createLanguageFeedbackMemory(storage) {
  if (!storage || typeof storage.getItem !== "function" || typeof storage.setItem !== "function") {
    throw new TypeError("Storage adapter required");
  }
  function load() {
    try {
      const value = JSON.parse(storage.getItem(KEY) || "[]");
      return Array.isArray(value) ? value.filter(x =>
        x && typeof x.request === "string" && typeof x.correction === "string"
      ).slice(0, MAX_ITEMS) : [];
    } catch { return []; }
  }
  function save(items) { storage.setItem(KEY, JSON.stringify(items.slice(0, MAX_ITEMS))); }

  function addCorrection({ request, correction, projectId = "", confirmed = false } = {}) {
    if (confirmed !== true) throw new Error("User confirmation is required before learning");
    const record = Object.freeze({
      id: "language-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7),
      request: clean(request, "request"),
      correction: clean(correction, "correction"),
      projectId: String(projectId).slice(0, 80),
      createdAt: new Date().toISOString()
    });
    const items = load().filter(x => !(x.request === record.request && x.projectId === record.projectId));
    items.unshift(record);
    save(items);
    return record;
  }

  function search(query, { projectId = "", limit = 3 } = {}) {
    const q = clean(query, "query");
    const safeLimit = Math.max(1, Math.min(5, Number.isInteger(limit) ? limit : 3));
    return load()
      .filter(x => !projectId || !x.projectId || x.projectId === projectId)
      .map(x => ({ item: x, score: similarity(q, x.request) }))
      .filter(x => x.score >= 0.2)
      .sort((a, b) => b.score - a.score)
      .slice(0, safeLimit)
      .map(({ item, score }) => ({ request: item.request, correction: item.correction, score }));
  }

  function clear() { save([]); }
  return Object.freeze({ addCorrection, search, load, clear });
}

export { KEY, MAX_ITEMS, MAX_TEXT, similarity };
