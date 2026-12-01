import test from "node:test";
import assert from "node:assert/strict";
import {createNexusCore} from "./core-facade.js";

function adapters(overrides={}){
 const files={"package.json":'{"dependencies":{"vite":"1"}}',"vite.config.js":"export default {};", "src/main.js":"import {run} from './core'; run();","src/core.js":"export function run() {}","src/core.test.js":"import {run} from './core';"};
 const state={files,planned:null,testPlan:null,applied:0};
 const base={
  storage:{get:()=>[],set:()=>{}},
  workspace:{list:async()=>Object.keys(files),read:async p=>files[p]??null},
  plan:async(_task,analysis)=>{state.planned=analysis;return {steps:[{id:"inspect",title:"Inspect impacted code"}]};},
  propose:async()=>({operations:[{type:"update",path:"src/core.js",expectedContent:"export function run() {}",content:"export function run() { return 1; }"}]}),
  review:async()=>({accepted:true}),
  runTests:async(plan)=>{state.testPlan=plan;return {status:"passed"};},
  applyOperations:{read:async p=>files[p]??null,write:async(p,v)=>{files[p]=v;},remove:async p=>{delete files[p];}},
  approve:async()=>false,
  commandHost:async()=>({status:"denied"}),
  patchOptions:{journal:{append:()=>({id:"j1"}),markApplied:()=>{},markRolledBack:()=>{},markRollbackFailed:()=>{}}}
 };
 return {value:{...base,...overrides},state};
}
test("coding pipeline receives dependency-aware workspace context before planning",async()=>{
 const {value,state}=adapters();const core=createNexusCore(value);
 const result=await core.runTask("Add a safe feature");
 assert.equal(result.state,"awaiting_approval");
 assert.equal(state.planned.projectIntelligence.project.type,"Web/Vite");
 assert.equal(state.planned.projectIntelligence.codeAnalysis.edges.length,2);
 assert.ok(state.planned.planningGuidance.startWith.length>0);
 assert.equal(state.applied,0);
});
test("workspace intelligence is exposed as a read-only facade capability",async()=>{
 const {value}=adapters();const core=createNexusCore(value);
 const report=await core.inspectWorkspace();
 assert.equal(report.advisoryOnly,true);
 assert.equal(report.executionEnabled,false);
 assert.ok(report.sourceScan.readFiles>0);
});
test("test adapter receives adaptive selection metadata after approved changes",async()=>{
 const {value,state}=adapters({approve:async()=>true});
 const result=await createNexusCore(value).runTask("Add a safe feature");
 assert.equal(result.state,"completed");
 assert.ok(state.testPlan.verification);
 assert.ok(state.testPlan.verification.selection);
 assert.ok(state.testPlan.verification.selection.selectedTests.includes("src/core.test.js"));
});
