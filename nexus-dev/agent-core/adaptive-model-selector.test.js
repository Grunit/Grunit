import test from "node:test";
import assert from "node:assert/strict";
import {selectModels} from "./adaptive-model-selector.js";
const device={score:75,availableRamMb:6000,freeStorageMb:10000};
test("sorts compatible models and rejects resource mismatches",()=>{const r=selectModels(device,[{id:"large",ramRequiredMb:7000,storageRequiredMb:1000,qualityScore:95},{id:"small",ramRequiredMb:2000,storageRequiredMb:2000,qualityScore:70}]); assert.equal(r.recommended[0].id,"small"); assert.equal(r.rejected[0].id,"large");});
test("limits result and caps evaluated catalog",()=>{const models=Array.from({length:15},(_,i)=>({id:"m"+i,ramRequiredMb:100,storageRequiredMb:100,qualityScore:80})); const r=selectModels(device,models,{limit:2}); assert.equal(r.recommended.length,2);});
test("validates duplicate IDs",()=>{assert.throws(()=>selectModels(device,[{id:"x",ramRequiredMb:1,storageRequiredMb:1},{id:"x",ramRequiredMb:2,storageRequiredMb:2}]));});
test("validates device",()=>{assert.throws(()=>selectModels({...device,score:101},[]));});
