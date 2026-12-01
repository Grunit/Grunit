import test from "node:test";
import assert from "node:assert/strict";
import {createRepairProgressTracker} from "./repair-progress-tracker.js";
test("tracker records successful steps and normalizes repeated error signatures",()=>{
 const tracker=createRepairProgressTracker();
 let state=tracker.recordExecution(0,{status:"failed",results:[{id:"step1",status:"applied"}],errors:[{id:"step2",error:"Gradle failed at line 22"}]});
 assert.equal(state.completedSteps.length,1);
 state=tracker.recordExecution(1,{status:"failed",errors:[{id:"step2",error:"Gradle failed at line 42"}]});
 assert.equal(state.recurringFailures[0].count,2);
 assert.equal(state.recurringFailures[0].signature,"gradle failed at line ##");
});
test("tracker bounds records and redacts credentials",()=>{
 const tracker=createRepairProgressTracker();
 tracker.recordExecution(0,{status:"failed",errors:[{error:"token=abc123 private failure"}]});
 const snapshot=tracker.snapshot();
 assert.doesNotMatch(JSON.stringify(snapshot),/abc123/);
 assert.match(JSON.stringify(snapshot),/REDACTED/);
 assert.match(snapshot.trustBoundary,/untrusted/);
});
