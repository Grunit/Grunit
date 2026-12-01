import test from "node:test";
import assert from "node:assert/strict";
import { assessRuntime } from "./smart-runtime-guard.js";

const device = { availableRamMb: 6000, freeStorageMb: 12000, temperatureC: 34 };
const model = { ramRequiredMb: 3500, fileSizeMb: 4000 };

test("allows model when RAM, storage and thermal margins fit", () => {
  assert.equal(assessRuntime({ device, model }).safe, true);
});
test("blocks model when RAM safety reserve would be violated", () => {
  const result = assessRuntime({ device: { ...device, availableRamMb: 4000 }, model });
  assert.equal(result.safe, false);
  assert.equal(result.action, "choose_smaller_model");
});
test("blocks insufficient storage after reserve", () => {
  const result = assessRuntime({ device: { ...device, freeStorageMb: 4200 }, model });
  assert.equal(result.metrics.storageFits, false);
  assert.equal(result.safe, false);
});
test("defers loading when device temperature is above limit", () => {
  const result = assessRuntime({ device: { ...device, temperatureC: 44 }, model });
  assert.equal(result.action, "wait_for_cooling");
});
test("rejects invalid measurements", () => {
  const result = assessRuntime({ device: { ...device, availableRamMb: NaN }, model });
  assert.equal(result.safe, false);
  assert.ok(result.errors.length > 0);
});
test("warm device gets a warning without being blocked", () => {
  const result = assessRuntime({ device: { ...device, temperatureC: 41 }, model });
  assert.equal(result.safe, true);
  assert.ok(result.warnings.length > 0);
});
