import test from "node:test";import assert from "node:assert/strict";
import {planWithLocalModel,buildLocalPlannerPrompt} from "./local-planner.js";
test("creates validated plan using explicitly offline runtime",async()=>{
 const runtime={networkEnabled:false,generate:async req=>{assert.equal(req.networkAllowed,false);return JSON.stringify({summary:"test",steps:[{id:"a",title:"Analyze"}]});}};
 const plan=await planWithLocalModel(runtime,"Create a simple app",{fileCount:3});
 assert.equal(plan.steps.length,1);assert.equal(plan.networkAllowed,false);
});
test("rejects runtime without explicit network-off",async()=>{await assert.rejects(planWithLocalModel({generate:async()=>""},"task"),/disable network/);});
test("rejects invalid model JSON and dependency cycles",async()=>{
 const runtime={networkEnabled:false,generate:async()=>"{bad"};
 await assert.rejects(planWithLocalModel(runtime,"task"),/valid JSON/);
 const cyclic={networkEnabled:false,generate:async()=>JSON.stringify({steps:[{id:"a",title:"A",dependsOn:["b"]},{id:"b",title:"B",dependsOn:["a"]}]})};
 await assert.rejects(planWithLocalModel(cyclic,"task"),/cycle/);
});
test("bounds task and context",()=>{assert.throws(()=>buildLocalPlannerPrompt("x".repeat(12001),{}),/task length/);assert.throws(()=>buildLocalPlannerPrompt("task","x".repeat(30001)),/too large/);});
