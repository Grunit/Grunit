import test from "node:test";
import assert from "node:assert/strict";
import {buildRepairContext,MAX_CONTEXT} from "./repair-context.js";
test("compacts execution errors and diagnostics for repair planning",()=>{
 const out=buildRepairContext({task:"fix build",execution:{status:"failed",errors:[{id:"compile",error:"Unresolved reference"}]},context:{diagnostics:{findings:[{code:"ANDROID_EXPORTED_REQUIRED",severity:"high",path:"app/Manifest.xml",message:"Missing exported"}]}}});
 assert.equal(out.repairFeedback.errors[0].error,"Unresolved reference");
 assert.equal(out.repairFeedback.diagnostics[0].severity,"high");
 assert.match(out.repairFeedback.trustBoundary,/untrusted/);
});
test("redacts common secrets and bounds feedback",()=>{
 const out=buildRepairContext({execution:{errors:[{error:"token=secret123"}]},verifiedSolutions:Array(20).fill({summary:"x".repeat(2400),pattern:"y".repeat(2400)})});
 assert.match(out.repairFeedback.errors[0].error,/REDACTED/);
 assert.ok(out.repairFeedbackCharacters<=MAX_CONTEXT);
 assert.ok(out.repairFeedback.verifiedSolutions.length<=5);
});
test("handles absent execution safely",()=>{
 const out=buildRepairContext();assert.equal(out.repairFeedback.executionStatus,"");assert.equal(out.repairFeedback.errors.length,0);
});

test("classifies Android build errors into actionable repair feedback",()=>{
 const out=buildRepairContext({execution:{status:"failed",errors:[{id:"assemble",error:"SDK location not found. Define a valid SDK location with ANDROID_HOME."},{id:"compile",error:"Unresolved reference: rememberSaveable"}]}});
 assert.ok(out.repairFeedback.buildFailures.some(x=>x.code==="ANDROID_SDK_NOT_FOUND"));
 assert.ok(out.repairFeedback.buildFailures.some(x=>x.code==="KOTLIN_UNRESOLVED_REFERENCE"));
 assert.ok(out.repairFeedback.buildFailures.every(x=>Array.isArray(x.nextChecks)&&x.nextChecks.length>0));
});
