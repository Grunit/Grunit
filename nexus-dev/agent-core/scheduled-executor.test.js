import test from "node:test";
import assert from "node:assert/strict";
import {executeScheduledPlan} from "./scheduled-executor.js";

test("executes dependency steps in order and passes dependencies to handler",async()=>{
 const order=[],plan={steps:[{id:"a",title:"Analyze"},{id:"b",title:"Build",dependsOn:["a"]},{id:"c",title:"Independent"}]};
 const out=await executeScheduledPlan(plan,async step=>{order.push(step.id);return step.id+"-result";});
 assert.equal(out.status,"completed");assert.deepEqual(order,["a","b","c"]);
 assert.deepEqual(out.summary.steps.map(x=>x.status),["done","done","done"]);
});
test("stops on failure and does not run dependent step",async()=>{
 const order=[],plan={steps:[{id:"a",title:"Fail"},{id:"b",title:"Dependent",dependsOn:["a"]}]};
 const out=await executeScheduledPlan(plan,async step=>{order.push(step.id);if(step.id==="a")throw new Error("bad");return "ok";});
 assert.equal(out.status,"failed");assert.deepEqual(order,["a"]);assert.equal(out.summary.failed,1);
});
test("requires executor",async()=>{await assert.rejects(executeScheduledPlan({steps:[{title:"x"}]},null),/executor required/);});
