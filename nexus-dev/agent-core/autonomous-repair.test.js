import test from "node:test";import assert from "node:assert/strict";import {runWithRepair} from "./autonomous-repair.js";
test("repairs once after failed execution and completes",async()=>{
 let calls=0,replans=0;const initial={steps:[{id:"a",title:"first"}]};
 const out=await runWithRepair({task:"t",initialPlan:initial,maxRepairs:1,executeStep:async()=>{calls++;if(calls===1)throw Error("failed");return "ok";},replan:async()=>{replans++;return initial;}});
 assert.equal(out.status,"completed");assert.equal(out.attempts,1);assert.equal(calls,2);assert.equal(replans,1);
});
test("repair limit stops and preserves failure report",async()=>{
 const out=await runWithRepair({task:"t",initialPlan:{steps:[{id:"a",title:"fail"}]},maxRepairs:1,executeStep:async()=>{throw Error("failure");},replan:async()=>({steps:[{id:"a",title:"fail"}]})});
 assert.equal(out.status,"failed");assert.equal(out.history.length,2);
});
test("repair planner may block and plan validation remains active",async()=>{
 const out=await runWithRepair({task:"t",initialPlan:{steps:[{id:"a",title:"fail"}]},executeStep:async()=>{throw Error("bad");},replan:async()=>null});
 assert.equal(out.status,"blocked");
 await assert.rejects(runWithRepair({task:"t",initialPlan:{steps:[{id:"a",title:"ok"}]},executeStep:async()=>{},replan:async()=>({steps:[]})}),/executeStep and replan/);
});
