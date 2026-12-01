import test from "node:test";
import assert from "node:assert/strict";
import {runAutonomousProjectWorkflow} from "./autonomous-project-orchestrator.js";
const plan={networkAllowed:false,requiresApproval:true,source:"local-model",project:{projectName:"Demo"},steps:[{id:"a"},{id:"b"},{id:"c"}]};
function handlers(overrides={}){return {inspect:async()=>({files:2}),plan:async()=>plan,create:async()=>({status:"applied",manifest:[{path:"index.html"}]}),verify:async()=>({passed:true,exitCode:0}),...overrides};}
function checkpointMemory(){const rows=new Map();return {save:x=>rows.set(x.id,structuredClone(x)),get:id=>rows.get(id)||null,list:()=>[...rows.values()]};}
test("workflow runs inspect, local plan, approved create, then verification in order",async()=>{
 const calls=[],store=checkpointMemory();
 const h=handlers({inspect:async()=>{calls.push("inspect");return {files:2};},plan:async(t,c)=>{calls.push("plan");assert.equal(c.files,2);return plan;},create:async p=>{calls.push("create");assert.equal(p.projectName,"Demo");return {status:"applied",manifest:[{}]};},verify:async p=>{calls.push("verify");assert.equal(p,"node-test");return {passed:true,exitCode:0};}});
 const r=await runAutonomousProjectWorkflow({task:"Create demo",profile:"node-test",workflowId:"f1",checkpointStore:store,...h});
 assert.equal(r.status,"completed");assert.equal(r.completed,true);assert.deepEqual(calls,["inspect","plan","create","verify"]);
 assert.deepEqual(r.stages.map(s=>s.status),["completed","completed","completed","passed"]);assert.equal(r.networkAllowed,false);
 assert.equal(store.get("f1").phase,"completed");
});
test("denied creation stops before build verification",async()=>{
 let verified=0;const r=await runAutonomousProjectWorkflow({task:"Create demo",profile:"node-test",...handlers({create:async()=>({status:"denied"}),verify:async()=>{verified++;return {passed:true};}})});
 assert.equal(r.status,"denied");assert.equal(r.verification,null);assert.equal(verified,0);
});
test("failed verification never reports project completion",async()=>{
 const r=await runAutonomousProjectWorkflow({task:"Create demo",profile:"node-test",...handlers({verify:async()=>({passed:false,exitCode:1})})});
 assert.equal(r.status,"verification_failed");assert.equal(r.completed,false);
});
test("invalid planner contract fails closed before writes",async()=>{
 let created=0;const r=await runAutonomousProjectWorkflow({task:"Create demo",profile:"node-test",...handlers({plan:async()=>({...plan,networkAllowed:true}),create:async()=>{created++;return {status:"applied"};}})});
 assert.equal(r.status,"failed");assert.equal(created,0);
});
test("resume from planned checkpoint requires explicit approval and skips completed work",async()=>{
 const calls=[],store=checkpointMemory();
 const resume={id:"f2",task:"Create demo",profile:"node-test",phase:"planned",planning:plan,projectContext:{files:3}};
 await assert.rejects(runAutonomousProjectWorkflow({task:resume.task,profile:resume.profile,resumeSnapshot:resume,checkpointStore:store,...handlers()}),/Explicit approval/);
 const r=await runAutonomousProjectWorkflow({task:resume.task,profile:resume.profile,workflowId:"f2",resumeSnapshot:resume,resumeApproved:true,checkpointStore:store,...handlers({inspect:async()=>{calls.push("inspect");return {};},plan:async()=>{calls.push("plan");return plan;},create:async()=>{calls.push("create");return {status:"applied"};},verify:async()=>{calls.push("verify");return {passed:true};}})});
 assert.equal(r.status,"completed");assert.deepEqual(calls,["create","verify"]);
});
test("interrupted create is never blindly replayed",async()=>{
 const store=checkpointMemory();
 const r=await runAutonomousProjectWorkflow({task:"Create demo",profile:"node-test",workflowId:"f3",checkpointStore:store,...handlers({create:async()=>{throw new Error("connection lost");}})});
 assert.equal(r.status,"manual_review_required");assert.equal(store.get("f3").phase,"creating");
 await assert.rejects(runAutonomousProjectWorkflow({task:"Create demo",profile:"node-test",resumeSnapshot:store.get("f3"),resumeApproved:true,...handlers()}),/not resumable/);
});
test("created checkpoint must prove that project creation was applied",async()=>{
 const resume={id:"f4",task:"Create demo",profile:"node-test",phase:"created",planning:plan,creation:{status:"denied"}};
 await assert.rejects(runAutonomousProjectWorkflow({task:resume.task,profile:resume.profile,resumeSnapshot:resume,resumeApproved:true,...handlers()}),/project creation failed/);
 const missing={...resume,creation:undefined};
 await assert.rejects(runAutonomousProjectWorkflow({task:missing.task,profile:missing.profile,resumeSnapshot:missing,resumeApproved:true,...handlers()}),/project creation failed/);
});
test("planned checkpoint rejects malformed or duplicate step identities",async()=>{
 const malformed={id:"f5",task:"Create demo",profile:"node-test",phase:"planned",planning:{...plan,steps:[{id:"same"},{id:"same"}]}};
 await assert.rejects(runAutonomousProjectWorkflow({task:malformed.task,profile:malformed.profile,resumeSnapshot:malformed,resumeApproved:true,...handlers()}),/local plan failed/);
});
test("inspected checkpoint requires a bounded project context",async()=>{
 const missing={id:"f6",task:"Create demo",profile:"node-test",phase:"inspected"};
 await assert.rejects(runAutonomousProjectWorkflow({task:missing.task,profile:missing.profile,resumeSnapshot:missing,resumeApproved:true,...handlers()}),/project context failed/);
});
test("missing verification profile is rejected",async()=>{await assert.rejects(runAutonomousProjectWorkflow({task:"Create demo",...handlers()}),/verification profile/);});

test("nonzero verification exit code cannot be overridden by passed flag",async()=>{const r=await runAutonomousProjectWorkflow({task:"Create demo",profile:"node-test",...handlers({verify:async()=>({passed:true,exitCode:1})})});assert.equal(r.status,"verification_failed");assert.equal(r.completed,false);assert.equal(r.stages.at(-1).status,"failed");});
test("malformed verification evidence fails closed",async()=>{const r=await runAutonomousProjectWorkflow({task:"Create demo",profile:"node-test",...handlers({verify:async()=>({passed:"true",exitCode:"0"})})});assert.equal(r.status,"verification_failed");assert.equal(r.completed,false);});
