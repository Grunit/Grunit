import test from "node:test";
import assert from "node:assert/strict";
import {runVerifiedRepairCycle} from "./verified-repair-cycle.js";
const callbacks={diagnose:async()=>({passed:false,status:"failed"}),propose:async()=>({summary:"fix",operations:[{type:"update",path:"src/a.js",expectedContent:"old",content:"fixed"}]}),apply:async()=>({status:"applied"}),verify:async()=>({passed:true,status:"passed"}),rollback:async()=>({status:"rolled_back"}),approve:async()=>true};
test("returns verified when initial diagnosis already passes",async()=>{const r=await runVerifiedRepairCycle({...callbacks,diagnose:async()=>({passed:true})});assert.equal(r.status,"verified");assert.equal(r.attempts,0);});
test("applies approved repair and verifies success",async()=>{let applied=false;const r=await runVerifiedRepairCycle({...callbacks,apply:async()=>{applied=true;return {status:"applied"}}});assert.equal(applied,true);assert.equal(r.status,"verified");assert.equal(r.attempts,1);});
test("verification failure rolls back before stopping",async()=>{let rolled=false;const r=await runVerifiedRepairCycle({...callbacks,verify:async()=>({passed:false,status:"failed"}),rollback:async()=>{rolled=true;return {status:"rolled_back"}}});assert.equal(rolled,true);assert.equal(r.status,"failed");});
test("rollback uncertainty blocks and requires manual review",async()=>{const r=await runVerifiedRepairCycle({...callbacks,verify:async()=>({passed:false}),rollback:async()=>({status:"unknown"})});assert.equal(r.status,"blocked");assert.match(r.error,/manual review/);});
test("denied repair does not apply",async()=>{let applied=false;const r=await runVerifiedRepairCycle({...callbacks,approve:async()=>false,apply:async()=>{applied=true;return {status:"applied"}}});assert.equal(r.status,"denied");assert.equal(applied,false);});
test("empty proposal blocks and bounded retries",async()=>{let count=0;const r=await runVerifiedRepairCycle({...callbacks,propose:async()=>({operations:[]}),maxAttempts:99,diagnose:async()=>{count++;return {passed:false}}});assert.equal(r.status,"blocked");assert.equal(count,1);});
test("verification log is bounded",async()=>{const r=await runVerifiedRepairCycle({...callbacks,verify:async()=>({passed:true,stdout:"x".repeat(30000)})});assert.equal(r.status,"verified");});
test("required callbacks validated",async()=>{await assert.rejects(runVerifiedRepairCycle({}),/diagnose callback required/);});

test("unsafe repair paths are blocked before approval",async()=>{let approved=false,applied=false;const r=await runVerifiedRepairCycle({...callbacks,propose:async()=>({operations:[{type:"create",path:"../escape.js",content:"x"}]}),approve:async()=>{approved=true;return true},apply:async()=>{applied=true;return {status:"applied"}}});assert.equal(r.status,"blocked");assert.equal(approved,false);assert.equal(applied,false);});
test("repair quality gate blocks dangerous code",async()=>{let approved=false;const r=await runVerifiedRepairCycle({...callbacks,propose:async()=>({operations:[{type:"create",path:"src/x.js",content:"eval(input)"}]}),approve:async()=>{approved=true;return true}});assert.equal(r.status,"blocked");assert.equal(approved,false);});
test("repair proposals must include update preconditions",async()=>{const r=await runVerifiedRepairCycle({...callbacks,propose:async()=>({operations:[{type:"update",path:"src/x.js",content:"new"}]})});assert.equal(r.status,"blocked");assert.match(r.error,/Invalid repair proposal/);});

test("dependency impact is included in approval request when graph supplied",async()=>{let captured;const r=await runVerifiedRepairCycle({...callbacks,approve:async req=>{captured=req;return true},dependencyGraph:{files:["src/a.js","src/b.js","src/a.test.js"],edges:[{from:"src/b.js",to:"src/a.js"}]}});assert.equal(r.status,"verified");assert.deepEqual(captured.impact.affectedFiles,["src/a.js","src/b.js"]);assert.deepEqual(captured.impact.suggestedTests,["src/a.test.js"]);assert.equal(captured.regression.testingStrategy,"affected-tests");});

test("repeated identical repair is blocked before second approval",async()=>{let applied=0,approved=0;const r=await runVerifiedRepairCycle({...callbacks,maxAttempts:2,apply:async()=>{applied++;return {status:"applied"}},approve:async()=>{approved++;return true},verify:async()=>({passed:false,status:"failed"})});assert.equal(r.status,"blocked");assert.match(r.error,/Repeated repair proposal/);assert.equal(applied,1);assert.equal(approved,1);});

test("repair approval includes ranked root cause evidence",async()=>{let request;const r=await runVerifiedRepairCycle({...callbacks,diagnose:async()=>({passed:false,findings:[{code:"IMPORT_MISSING",path:"src/a.js",message:"missing import",severity:"high"}]}),approve:async req=>{request=req;return true}});assert.equal(r.status,"verified");assert.ok(request.rootCauseReport.primary);assert.equal(request.rootCauseReport.primary.code,"IMPORT_MISSING");assert.equal(request.rootCauseReport.primary.path,"src/a.js");});


test("verified repairs feed safe outcome into learning memory",async()=>{const observed=[];const memory={observe:async x=>observed.push(x)};const r=await runVerifiedRepairCycle({...callbacks,diagnose:async()=>({passed:false,projectId:"demo",findings:[{code:"IMPORT_MISSING",message:"missing import"}]}),repairLearningEngine:memory});assert.equal(r.status,"verified");assert.equal(observed.length,1);assert.equal(observed[0].outcome,"success");assert.equal(observed[0].verified,true);assert.equal(observed[0].projectId,"demo");assert.ok(observed[0].strategy);});

test("failed repair is learned only after confirmed rollback",async()=>{const observed=[];const memory={observe:async x=>observed.push(x)};const r=await runVerifiedRepairCycle({...callbacks,diagnose:async()=>({passed:false,projectId:"demo",error:"build error"}),verify:async()=>({passed:false,status:"failed"}),rollback:async()=>({status:"rolled_back"}),repairLearningEngine:memory});assert.equal(r.status,"failed");assert.equal(observed.length,1);assert.equal(observed[0].outcome,"failure");assert.equal(observed[0].verified,false);});

test("unknown apply result is rolled back and never treated as success",async()=>{
 let verified=false,rolled=false;
 const r=await runVerifiedRepairCycle({...callbacks,apply:async()=>({status:"unknown"}),verify:async()=>{verified=true;return {passed:true}},rollback:async()=>{rolled=true;return {status:"rolled_back"}}});
 assert.equal(rolled,true);assert.equal(verified,false);assert.equal(r.status,"failed");
});
test("apply exception triggers rollback because host may have partially written",async()=>{
 let rolled=false;
 const r=await runVerifiedRepairCycle({...callbacks,apply:async()=>{throw new Error("host disconnected after write")},rollback:async request=>{rolled=true;assert.match(request.failure,/host disconnected/);return {status:"rolled_back"}}});
 assert.equal(rolled,true);assert.equal(r.status,"failed");
});
test("verification exception triggers rollback and records no verified success",async()=>{
 let rolled=false;const observed=[];
 const r=await runVerifiedRepairCycle({...callbacks,verify:async()=>{throw new Error("test runner crashed")},rollback:async()=>{rolled=true;return {status:"rolled_back"}},repairLearningEngine:{observe:async x=>observed.push(x)}});
 assert.equal(rolled,true);assert.equal(r.status,"failed");assert.equal(r.history[0].rollback,"confirmed");assert.equal(observed.length,1);assert.equal(observed[0].verified,false);
});
test("uncertain rollback after apply exception blocks for manual review",async()=>{
 const r=await runVerifiedRepairCycle({...callbacks,apply:async()=>{throw new Error("partial write")},rollback:async()=>({status:"unknown"})});
 assert.equal(r.status,"blocked");assert.match(r.error,/manual review/);
});
test("apply status must be exactly applied before verification",async()=>{
 let verifyCalls=0;
 const r=await runVerifiedRepairCycle({...callbacks,apply:async()=>({status:"completed"}),verify:async()=>{verifyCalls++;return {passed:true}},rollback:async()=>({status:"rolled_back"})});
 assert.equal(verifyCalls,0);assert.equal(r.status,"failed");
});
