import test from "node:test";import assert from "node:assert/strict";
import {createPlanScheduler} from "./plan-scheduler.js";
test("runs DAG steps only when dependencies are complete",()=>{
 const s=createPlanScheduler({steps:[{id:"a",title:"first"},{id:"b",title:"second",dependsOn:["a"]}]});
 assert.deepEqual(s.ready().map(x=>x.id),["a"]);s.start("a");s.complete("a","ok");
 assert.equal(s.get("b").status,"ready");s.start("b");s.complete("b");
 assert.equal(s.summary().complete,true);assert.equal(s.summary().done,2);
});
test("blocks, retries, and fails steps with state validation",()=>{
 const s=createPlanScheduler({steps:[{id:"x",title:"task"}]});
 s.ready();s.block("x","waiting");assert.equal(s.get("x").status,"blocked");
 s.retry("x");s.start("x");s.fail("x","error");assert.equal(s.summary().failed,1);
 assert.throws(()=>s.start("x"),/Invalid step state/);
});
test("rejects cycles and unknown dependencies",()=>{
 assert.throws(()=>createPlanScheduler({steps:[{id:"a",title:"A",dependsOn:["b"]},{id:"b",title:"B",dependsOn:["a"]}]}),/cycle/);
 assert.throws(()=>createPlanScheduler({steps:[{id:"a",title:"A",dependsOn:["missing"]}]}),/Unknown dependency/);
});
test("caps step count and requires titles",()=>{
 assert.throws(()=>createPlanScheduler({steps:Array(31).fill({title:"x"})}),/Invalid scheduler plan/);
 assert.throws(()=>createPlanScheduler({steps:[{id:"a",title:""}]}),/Invalid or duplicate step/);
});
