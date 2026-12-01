/**
 * NEXUS DEV: Local learning progress tracker.
 * Host must inject storage; this module never touches network or disk itself.
 */
const STATUSES = Object.freeze(["candidate", "started", "practiced", "verified"]);
const DEFAULT_KEY = "nexus.learning.progress.v1";

function safeId(id) {
  return typeof id === "string" && /^[a-z0-9][a-z0-9._-]{0,79}$/i.test(id);
}
function normalizeRecord(input) {
  if (!input || typeof input !== "object" || Array.isArray(input) || !safeId(input.skillId)) return null;
  if (!STATUSES.includes(input.status)) return null;
  const updatedAt = typeof input.updatedAt === "string" && !Number.isNaN(Date.parse(input.updatedAt))
    ? input.updatedAt : new Date(0).toISOString();
  return {
    skillId: input.skillId,
    status: input.status,
    completedExercises: Array.isArray(input.completedExercises)
      ? [...new Set(input.completedExercises.filter(x => typeof x === "string" && x.length <= 120))].slice(0, 100)
      : [],
    evidenceNotes: typeof input.evidenceNotes === "string" ? input.evidenceNotes.slice(0, 2000) : "",
    updatedAt,
  };
}
export function createLearningProgressStore(storage) {
  if (!storage || typeof storage.get !== "function" || typeof storage.set !== "function") {
    throw new TypeError("Injected storage must provide get(key) and set(key, value)");
  }
  async function readAll() {
    const raw = await storage.get(DEFAULT_KEY);
    if (!Array.isArray(raw)) return [];
    const seen = new Set();
    return raw.map(normalizeRecord).filter(r => r && !seen.has(r.skillId) && seen.add(r.skillId);
  }
  return {
    async list({ status, skillId } = {}) {
      const records = await readAll();
      return records.filter(r => (!status || r.status === status) && (!skillId || r.skillId === skillId));
    },
    async get(skillId) {
      return (await readAll()).find(r => r.skillId === skillId) || null;
    },
    async upsert(input) {
      const record = normalizeRecord(input);
      if (!record) throw new TypeError("Invalid learning progress record");
      const records = await readAll();
      const next = records.filter(r => r.skillId !== record.skillId);
      next.push(record);
      await storage.set(DEFAULT_KEY, next);
      return record;
    },
    async exportJSON() {
      return JSON.stringify({ schema: 1, records: await readAll() }, null, 2);
    },
    async importJSON(json) {
      if (typeof json !== "string" || json.length > 100000) throw new TypeError("Import too large");
      const parsed = JSON.parse(json);
      if (!parsed || parsed.schema !== 1 || !Array.isArray(parsed.records)) throw new TypeError("Unsupported progress format");
      const normalized = parsed.records.map(normalizeRecord);
      if (normalized.some(r => !r)) throw new TypeTypeError("Invalid imported record");
      const merged = new Map((await readAll()).map(r => [r.skillId, r]));
      for (const r of normalized) merged.set(r.skillId, r);
      await storage.set(DEFAULT_KEY, [...merged.values()].slice(0, 500));
      return [...merged.values()];
    }
  };
}
export { STATUSES, DEFAULT_KEY };
