import test from "node:test";
import assert from "node:assert/strict";
import { scoreDevice, benchmarkReport, validateMeasurements } from "./device-benchmark.js";
test("score stays in range and returns tier",()=>{ const r=scoreDevice({memoryMb:8192,storageFreeMb:20480,cpuScore:1000,elapsedMs:1000}); assert.equal(r.score,100); assert.equal(r.tier,"high");});
test("low resource device scores entry",()=>{const r=scoreDevice({memoryMb:1000,storageFreeMb:1000,cpuScore:50,elapsedMs:4000}); assert.equal(r.tier,"entry");});
test("rejects invalid measurements",()=>{assert.throws(()=>validateMeasurements({memoryMb:-1,storageFreeMb:10,cpuScore:2,elapsedMs:1}));});
test("report keeps supplied timestamp",()=>{const r=benchmarkReport({memoryMb:1000,storageFreeMb:500,cpuScore:200,elapsedMs:2000},123); assert.equal(r.timestamp,123); assert.equal(r.schema,1);});
test("rejects invalid timestamp",()=>{assert.throws(()=>benchmarkReport({memoryMb:1,storageFreeMb:1,cpuScore:1,elapsedMs:1},NaN));});
