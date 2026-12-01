/**
 * Device benchmark scoring. This is a deterministic, lightweight benchmark core:
 * callers supply measurements; no hardware APIs are accessed here.
 */
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const finite = (n) => typeof n === "number" && Number.isFinite(n);
export function validateMeasurements(m) {
  if (!m || typeof m !== "object") throw new TypeError("measurements required");
  for (const k of ["memoryMb","storageFreeMb","cpuScore","elapsedMs"]) {
    if (!finite(m[k]) || m[k] < 0) throw new TypeError("invalid " + k);
  }
  if (m.elapsedMs <= 0) throw new TypeError("elapsedMs must be positive");
  return true;
}
export function scoreDevice(m) {
  validateMeasurements(m);
  const memory = clamp(m.memoryMb / 8192, 0, 1) * 30;
  const storage = clamp(m.storageFreeMb / 20480, 0, 1) * 20;
  const cpu = clamp(m.cpuScore / 1000, 0, 1) * 40;
  const responsiveness = clamp(1000 / m.elapsedMs, 0, 1) * 10;
  const score = Math.round(memory + storage + cpu + responsiveness);
  return {
    score, tier: score >= 80 ? "high" : score >= 55 ? "medium" : "entry",
    components: { memory: Math.round(memory), storage: Math.round(storage), cpu: Math.round(cpu), responsiveness: Math.round(responsiveness) },
    note: "Synthetic score from supplied measurements; not a real GGUF inference benchmark."
  };
}
export function benchmarkReport(m, timestamp = Date.now()) {
  validateMeasurements(m);
  if (!Number.isFinite(timestamp)) throw new TypeError("timestamp invalid");
  return { schema: 1, timestamp, measurements: {...m}, result: scoreDevice(m) };
}
