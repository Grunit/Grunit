import test from "node:test";import assert from "node:assert/strict";import {createCheckpointSnapshot,addCheckpoint,findCheckpoint,encodeCheckpointHistory,decodeCheckpointHistory} from "./checkpoint-history.js";
const snap=(stage,data="")=>({workflowId:"wf",taskId:"task",stage,state:"saved",data});
test("append and find newest matching snapshot",()=>{const h=addCheckpoint(addCheckpoint([],snap("scan")),snap("edit"));assert.equal(findCheckpoint(h,{workflowId:"wf"}).stage,"edit");});
test("keeps bounded latest history",()=>{let h=[];for(let i=0;i<55;i++)h=addCheckpoint(h,snap(String(i)));assert.equal(h.length,50);assert.equal(h[0].stage,"5");});
test("encode decode roundtrip",()=>{const h=[createCheckpointSnapshot(snap("plan","plan data")),createCheckpointSnapshot(snap("test","test data"))];assert.deepEqual(decodeCheckpointHistory(encodeCheckpointHistory(h)).map(s=>s.stage),["plan","test"]);});
test("filters by task/workflow",()=>{const h=[createCheckpointSnapshot(snap("a"))];assert.equal(findCheckpoint(h,{workflowId:"no"}),null);assert.equal(findCheckpoint(h,{taskId:"task"}).stage,"a");});
test("rejects invalid identifiers and oversized payload",()=>{assert.throws(()=>createCheckpointSnapshot({...snap("x"),taskId:""}));assert.throws(()=>createCheckpointSnapshot(snap("x","z".repeat(200001))));});
