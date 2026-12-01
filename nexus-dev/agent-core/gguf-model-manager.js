const MAX_MODELS = 20;
const ALLOWED_STATUS = new Set(["available", "downloading", "installed", "error"]);

function safeId(value) {
  if (typeof value !== "string" || !/^[a-zA-Z0-9._-]{1,80}$/.test(value)) throw new Error("Invalid model id");
  return value;
}

export function assessModel(model, device = {}) {
  if (!model || typeof model.id !== "string" || typeof model.sizeBytes !== "number" || model.sizeBytes <= 0) throw new Error("Invalid model metadata");
  const ramBytes = Number(device.availableRamBytes);
  const freeStorage = Number(device.freeStorageBytes);
  const minRam = Number(model.minRamBytes || model.sizeBytes * 1.15);
  const minStorage = model.sizeBytes * 1.1;
  return Object.freeze({
    id: safeId(model.id),
    compatible: Number.isFinite(ramBytes) && ramBytes >= minRam && Number.isFinite(freeStorage) && freeStorage >= minStorage,
    ramRequiredBytes: minRam,
    storageRequiredBytes: minStorage,
    reasons: Object.freeze([
      ...(Number.isFinite(ramBytes) && ramBytes < minRam ? ["insufficient_ram"] : []),
      ...(Number.isFinite(freeStorage) && freeStorage < minStorage ? ["insufficient_storage"] : []),
    ]),
  });
}

export function createModelCatalog(models = []) {
  if (!Array.isArray(models) || models.length > MAX_MODELS) throw new Error("Catalog limit exceeded");
  const seen = new Set();
  const entries = models.map((model) => {
    safeId(model?.id);
    if (seen.has(model.id)) throw new Error("Duplicate model id");
    seen.add(model.id);
    if (!ALLOWED_STATUS.has(model.status || "available")) throw new Error("Invalid model status");
    if (typeof model.sizeBytes !== "number" || model.sizeBytes <= 0) throw new Error("Invalid model size");
    return Object.freeze({ ...model, status: model.status || "available" });
  });
  return Object.freeze(entries);
}

export function transitionModelStatus(catalog, id, status) {
  safeId(id);
  if (!ALLOWED_STATUS.has(status)) throw new Error("Invalid model status");
  let found = false;
  const next = catalog.map((model) => {
    if (model.id !== id) return model;
    found = true;
    return Object.freeze({ ...model, status });
  });
  if (!found) throw new Error("Unknown model");
  return Object.freeze(next);
}
