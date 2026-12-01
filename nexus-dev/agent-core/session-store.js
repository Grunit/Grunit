/**
 * Offline session snapshot repository. Storage is injected; this module never accesses
 * browser storage, filesystem, or network directly.
 */
const MAX_SNAPSHOTS = 20;
const MAX_SERIALIZED = 60000;
const KEY = "nexus.session.snapshots.v1";
function validSnapshot(s) {
  return s && typeof s === "object" && typeof s.id === "string" &&
    /^[a-z0-9._-]{1,80}$/i.test(s.id) && typeof s.task === "string" &&
    s.task.length <= 4000 && typeof s.state === "string" &&
    Array.isArray(s.history) && s.history.length <= 80;
}
export function createSessionStore(storage) {
  if (!storage || typeof storage.getItem !== "function" || typeof storage.setItem !== "function") throw new TypeError("Storage adapter required");
  function readAll() {
    const raw = storage.getItem(KEY);
    if (!raw) return [];
    let parsed;
    try { parsed = JSON.parse(raw); } catch { return []; }
    return Array.isArray(parsed) ? parsed.filter(validSnapshot).slice(-MAX_SNAPSHOTS) : [];
  }
  function save(snapshot) {
    if (!validSnapshot(snapshot)) throw new TypeError("Invalid session snapshot");
    const rows = readAll().filter(x => x.id !== snapshot.id);
    rows.push(snapshot);
    const trimmed = rows.slice(-MAX_SNAPSHOTS);
    const raw = JSON.stringify(trimmed);
    if (raw.length > MAX_SERIALIZED) throw new Error("Snapshot storage size limit reached");
    storage.setItem(KEY, raw);
    return snapshot.id;
  }
  return {
    save,
    get(id) { return readAll().find(s => s.id === id) || null; },
    list() { return readAll().map(({id,task,state,actions,retries}) => ({id,task,state,actions,retries})); },
    remove(id) { const rows=readAll().filter(s=>s.id!==id);storage.setItem(KEY,JSON.stringify(rows));return rows.length; },
    exportJSON() { return JSON.stringify(readAll()); },
    importJSON(raw) {
      if (typeof raw !== "string" || raw.length > MAX_SERIALIZED) throw new Error("Import exceeds size limit");
      let parsed;try{parsed=JSON.parse(raw);}catch{throw new Error("Invalid JSON import");}
      if(!Array.isArray(parsed)||parsed.some(s=>!validSnapshot(s)))throw new Error("Invalid snapshot list");
      const merged=readAll();for(const s of parsed){const idx=merged.findIndex(x=>x.id===s.id);if(idx>=0)merged[idx]=s;else merged.push(s);}
      const trimmed=merged.slice(-MAX_SNAPSHOTS);storage.setItem(KEY,JSON.stringify(trimmed));return trimmed.length;
    }
  };
}
export {MAX_SNAPSHOTS,MAX_SERIALIZED,KEY};
