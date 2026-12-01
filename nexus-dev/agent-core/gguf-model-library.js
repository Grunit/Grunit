const MAX_ENTRIES = 200;
const SAFE_ID = /^[a-zA-Z0-9._-]{1,80}$/;
function safeId(id) { if (!SAFE_ID.test(id || "")) throw new Error("Invalid model id"); return id; }
function safeFile(filename) { if (typeof filename !== "string" || filename.length > 180 || !filename.endsWith(".gguf") || /[\\/\\\\]/.test(filename)) throw new Error("Invalid GGUF filename"); return filename; }
export function createInstalledModel({ id, filename, sizeBytes, source = "download", checksum = null, installedAt = Date.now() }) {
  safeId(id); safeFile(filename);
  if (!Number.isSafeInteger(sizeBytes) || sizeBytes <= 0) throw new Error("Invalid file size");
  if (!["download", "import"].includes(source)) throw new Error("Invalid source");
  if (checksum !== null && (typeof checksum !== "string" || !/^[a-f0-9]{64}$/i.test(checksum))) throw new Error("Invalid SHA-256 checksum");
  if (!Number.isSafeInteger(installedAt) || installedAt < 0) throw new Error("Invalid timestamp");
  return Object.freeze({ id, filename, sizeBytes, source, checksum, installedAt });
}
export function addInstalledModel(models, entry) {
  if (!Array.isArray(models) || models.length >= MAX_ENTRIES) throw new Error("Model library limit reached");
  if (models.some((m) => m.id === entry.id || m.filename === entry.filename)) throw new Error("Duplicate installed model");
  return Object.freeze([...models, entry]);
}
export function removeInstalledModel(models, id) {
  safeId(id);
  if (!models.some((m) => m.id === id)) throw new Error("Model not found");
  return Object.freeze(models.filter((m) => m.id !== id));
}
export function serializeModelLibrary(models) {
  if (!Array.isArray(models) || models.length > MAX_ENTRIES) throw new Error("Invalid model library");
  return JSON.stringify({ version: 1, models: models.map((m) => createInstalledModel(m)) });
}
export function restoreModelLibrary(json) {
  let parsed;
  try { parsed = JSON.parse(json); } catch { throw new Error("Invalid library JSON"); }
  if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.models) || parsed.models.length > MAX_ENTRIES) throw new Error("Unsupported library format");
  return Object.freeze(parsed.models.map((m) => createInstalledModel(m)));
}
