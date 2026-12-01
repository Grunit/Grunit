const MAX_FILE_BYTES = 100 * 1024 * 1024 * 1024;
const transitions = Object.freeze({
  pending: new Set(["running", "cancelled"]),
  running: new Set(["running", "paused", "completed", "failed", "cancelled"]),
  paused: new Set(["running", "cancelled"]),
  completed: new Set(),
  failed: new Set(["pending", "cancelled"]),
  cancelled: new Set(),
});
function safeName(name) {
  if (typeof name !== "string" || !name.endsWith(".gguf") || name.length > 180 || /[\\/\\\\]/.test(name) || name === ".gguf") throw new Error("Invalid GGUF filename");
  return name;
}
export function createDownloadRecord({ id, filename, url, sizeBytes }) {
  if (!/^[a-zA-Z0-9._-]{1,80}$/.test(id || "")) throw new Error("Invalid download id");
  safeName(filename);
  if (typeof url !== "string" || !/^https:\/\//i.test(url)) throw new Error("HTTPS URL required");
  if (!Number.isSafeInteger(sizeBytes) || sizeBytes <= 0 || sizeBytes > MAX_FILE_BYTES) throw new Error("Invalid download size");
  return Object.freeze({ id, filename, url, sizeBytes, downloadedBytes: 0, status: "pending", error: null });
}
export function transitionDownload(record, status, patch = {}) {
  if (!transitions[record?.status]?.has(status)) throw new Error("Invalid download transition");
  const bytes = patch.downloadedBytes ?? record.downloadedBytes;
  if (!Number.isSafeInteger(bytes) || bytes < 0 || bytes > record.sizeBytes) throw new Error("Invalid progress");
  return Object.freeze({ ...record, ...patch, status, downloadedBytes: bytes });
}
export function updateDownloadProgress(record, downloadedBytes) {
  if (record.status !== "running") throw new Error("Progress only while running");
  return transitionDownload(record, "running", { downloadedBytes });
}
export function downloadPercent(record) {
  return Math.min(100, Math.floor((record.downloadedBytes / record.sizeBytes) * 100));
}
export function finalizeDownload(record, { verify }) {
  if (record.status !== "running" || record.downloadedBytes !== record.sizeBytes) throw new Error("Download incomplete");
  if (typeof verify !== "function" || verify() !== true) return transitionDownload(record, "failed", { error: "integrity_check_failed" });
  return transitionDownload(record, "completed", { error: null });
}
