/**
 * Adaptive GGUF model selector. Pure decision module; no Android APIs or catalog I/O.
 */
const validNum = n => typeof n === "number" && Number.isFinite(n) && n >= 0;
export function validateModel(model) {
  if (!model || typeof model !== "object" || typeof model.id !== "string" || !model.id.trim()) throw new TypeError("model id required");
  if (!validNum(model.ramRequiredMb) || !validNum(model.storageRequiredMb)) throw new TypeError("invalid model resource requirements");
  return true;
}
export function selectModels(device, models, options = {}) {
  if (!device || typeof device.score !== "number" || !Number.isFinite(device.score) || device.score < 0 || device.score > 100 ||
      !validNum(device.availableRamMb) || !validNum(device.freeStorageMb)) throw new TypeError("invalid device profile");
  if (!Array.isArray(models)) throw new TypeError("models must be an array");
  const reserveRam = validNum(options.reserveRamMb) ? options.reserveRamMb : 800;
  const reserveStorage = validNum(options.reserveStorageMb) ? options.reserveStorageMb : 500;
  const seen = new Set();
  const evaluated = models.slice(0, 250).map(m => {
    validateModel(m);
    if (seen.has(m.id)) throw new TypeError("duplicate model id");
    seen.add(m.id);
    const ramFit = m.ramRequiredMb <= Math.max(0, device.availableRamMb - reserveRam);
    const storageFit = m.storageRequiredMb <= Math.max(0, device.freeStorageMb - reserveStorage);
    const compatible = ramFit && storageFit;
    const quality = Math.min(100, Math.max(0, Number(m.qualityScore) || 50));
    const score = compatible ? Math.round(quality * .65 + device.score * .35 - (m.ramRequiredMb / Math.max(1,device.availableRamMb))*10) : 0;
    return {id:m.id, compatible, score, ramFit, storageFit, reasons: [ramFit ? "RAM подходит" : "Недостаточно RAM", storageFit ? "Место подходит" : "Недостаточно места"]};
  }).sort((a,b)=> Number(b.compatible)-Number(a.compatible) || b.score-a.score);
  const compatible = evaluated.filter(m=>m.compatible);
  return {recommended: compatible.slice(0, Math.max(1, Math.min(10, options.limit || 3))), rejected: evaluated.filter(m=>!m.compatible), evaluatedCount: evaluated.length, note:"Оценка ориентировочная: реальные скорость и качество зависят от runtime, квантования и нагрева."};
}
