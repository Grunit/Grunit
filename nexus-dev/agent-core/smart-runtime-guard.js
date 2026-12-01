/**
 * NEXUS DEV Smart Runtime Guard
 * Pure decision module; Android measurements are supplied by the platform adapter.
 */
const finite = (v) => typeof v === "number" && Number.isFinite(v) && v >= 0;

export function assessRuntime({ device, model, reserveRamMb = 1024, storageReserveMb = 512, maxTemperatureC = 43 } = {}) {
  const errors = [];
  if (!device || !model) return { safe: false, errors: ["device and model data are required"], warnings: [], reasons: [] };
  for (const [key, value] of Object.entries({ availableRamMb: device.availableRamMb, freeStorageMb: device.freeStorageMb, temperatureC: device.temperatureC })) {
    if (!finite(value)) errors.push(`device.${key} must be a finite non-negative number`);
  }
  for (const [key, value] of Object.entries({ ramRequiredMb: model.ramRequiredMb, fileSizeMb: model.fileSizeMb })) {
    if (!finite(value)) errors.push(`model.${key} must be a finite non-negative number`);
  }
  if (!finite(reserveRamMb) || !finite(storageReserveMb) || !finite(maxTemperatureC)) errors.push("guard settings must be finite non-negative numbers");
  if (errors.length) return { safe: false, errors, warnings: [], reasons: [] };

  const usableRamMb = Math.max(0, device.availableRamMb - reserveRamMb);
  const usableStorageMb = Math.max(0, device.freeStorageMb - storageReserveMb);
  const ramFits = model.ramRequiredMb <= usableRamMb;
  const storageFits = model.fileSizeMb <= usableStorageMb;
  const coolEnough = device.temperatureC < maxTemperatureC;
  const warnings = [];
  const reasons = [];
  if (!ramFits) reasons.push(`RAM shortfall: need ${model.ramRequiredMb} MB, safe available ${usableRamMb} MB`);
  if (!storageFits) reasons.push(`Storage shortfall: need ${model.fileSizeMb} MB, safe available ${usableStorageMb} MB`);
  if (!coolEnough) warnings.push(`Device temperature ${device.temperatureC}°C reached the configured limit; defer model loading`);
  if (device.temperatureC >= maxTemperatureC - 3 && coolEnough) warnings.push("Device is warm; avoid long benchmark runs");
  const safe = ramFits && storageFits && coolEnough;
  if (safe) reasons.push("Model fits the configured RAM and storage safety reserves");
  return {
    safe, errors, warnings, reasons,
    metrics: { usableRamMb, usableStorageMb, ramFits, storageFits, coolEnough },
    action: safe ? "load" : (!coolEnough ? "wait_for_cooling" : "choose_smaller_model")
  };
}
