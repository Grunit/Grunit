import test from "node:test";
import assert from "node:assert/strict";
import {runAutonomousProjectWorkflow} from "./autonomous-project-orchestrator.js";
const plan={networkAllowed:false,requiresApproval:true,source:"local-model",project:{projectName:"Demo"},steps:[{id:"a"},{id:"b"}]};
function handlers(overrides={}){return {
 inspect:async()=>({files:2}),
 plan:async()=>plan,
 create:async()=>({status:"applied",manifest:[{path:"index.html"}]}),
 verify:async()=>({passed:true,exitCode:0}),
 ...overrides
};}
test("workflow runs inspect, local plan, approved create, then verification in order",async()=>{
 const calls=[];
 const h=handlers({inspect:async()=>{calls.push("inspect");return {files:2};},plan:async(t,c)=>{calls.push("plan");assert.equal(c.files,2);return plan;},create:async p=>{calls.push("create");assert.equal(p.projectName,"Demo");return {status:"applied",manifest:[{}]};},verify:async p=>{calls.push("verify");assert.equal(p,"node-test");return {passed:true,exitCode:0};}});
 const r=await runAutonomousProjectWorkflow({task:"Create demo",profile:"node-test",...h});
 assert.equal(r.status,"completed");assert.equal(r.completed,true);
 assert.deepEqual(calls,["inspect","plan","create","verify"]);
 assert.deepEqual(r.stages.map(s=>s.status),["completed","completed","completed","passed"]);
 assert.equal(r.networkAllowed,false);
});
test("denied creation stops before build verification",async()=>{
 let verified=0;
 const r=await runAutonomousProjectWorkflow({task:"Create demo",profile:"node-test",...handlers({create:async()=>({status:"denied"}),verify:async()=>{verified++;return {passed:true};}})});
 assert.equal(r.status,"denied");assert.equal(r.verification,null);assert.equal(verified,0);
});
test("failed verification never reports project completion",async()=>{
 const r=await runAutonomousProjectWorkflow({task:"Create demo",profile:"node-test",...handlers({verify:async()=>({passed:false,exitCode:1})})});
 assert.equal(r.status,"verification_failed");assert.equal(r.completed,false);
});
test("invalid planner contract fails closed before writes",async()=>{
 let created=0;
 const r=await runAutonomousProjectWorkflow({task:"Create demo",profile:"node-test",...handlers({plan:async()=>({...plan,networkAllowed:true}),create:async()=>{created++;return {status:"applied"};}})});
 assert.equal(r.status,"failed");assert.equal(created,0);
});
test("missing verification profile is rejected",async()=>{
 await assert.rejects(runAutonomousProjectWorkflow({task:"Create demo",...handlers()}),/verification profile/);
});
