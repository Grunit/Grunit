import test from "node:test";import assert from "node:assert/strict";
import {runAutonomousTask} from "./autonomous-task.js";
test("connects offline planner to dependency scheduler and injected executor",async()=>{
 const seen=[];
 const runtime={networkEnabled:false,generate:async()=>JSON.stringify({summary:"Demo",steps:[{id:"a",title:"Analyze"},{id:"b",title:"Implement",dependsOn:["a"]}]})};
 const out=await runAutonomousTask({task:"Demo task",runtime,projectContext:{files:2},executeStep:async input=>{seen.push(input.step.id);return {step:input.step.id};}});
 assert.equal(out.completed,true);assert.deepEqual(seen,["a","b"]);assert.equal(out.execution.summary.done,2);
});
test("failure halts dependent work and returns incomplete",async()=>{
 const runtime={networkEnabled:false,generate:async()=>JSON.stringify({steps:[{id:"a",title:"Fail"},{id:"b",title:"Next",dependsOn:["a"]}]})};
 const seen=[];const out=await runAutonomousTask({task:"task",runtime,executeStep:async({step})=>{seen.push(step.id);throw Error("host failure");}});
 assert.equal(out.completed,false);assert.deepEqual(seen,["a"]);assert.equal(out.execution.status,"failed");
});
test("requires host executor",async()=>{await assert.rejects(runAutonomousTask({task:"t",runtime:{networkEnabled:false,generate:async()=>"{\"steps\":[{\"title\":\"x\"}]}"}}),/executeStep/);});
