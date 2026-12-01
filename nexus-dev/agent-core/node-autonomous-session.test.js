import test from "node:test";
import assert from "node:assert/strict";
import {createNodeAutonomousSession} from "./node-autonomous-session.js";
const validPlan={summary:"Test plan",steps:[{id:"s1",title:"Create feature"}]};
function makeSession({approval=async()=>true,repairPlanner}={}){
 return createNodeAutonomousSession(process.cwd(),{
  runtime:{generate:async()=>JSON.stringify(validPlan),networkEnabled:false},
  approval,
  stepExecutor:async()=>({status:"ok"}),
  repairPlanner,
  commandLimits:{timeoutMs:5000,outputBytes:1000,maxArgs:10}
 });
}
test("session requires an offline runtime and supplies a safe default executor",()=>{
 assert.throws(()=>createNodeAutonomousSession(".",{}),/local runtime/);
 const session=createNodeAutonomousSession(".",{runtime:{generate:async()=>"",networkEnabled:false},approval:async()=>true});\n assert.equal(typeof session.executeStep,"function");
});
test("session exposes planning, execution, verification and repair",()=>{
 const session=makeSession();
 for(const key of ["run","plan","runAndVerify","verify","repair"])assert.equal(typeof session[key],"function");
});
test("runAndVerify refuses verification when execution is incomplete",async()=>{
 const session=createNodeAutonomousSession(process.cwd(),{
  runtime:{generate:async()=>JSON.stringify(validPlan),networkEnabled:false},
  approval:async()=>true,
  stepExecutor:async()=>{throw new Error("step failed")}
 });
 const result=await session.runAndVerify("implement", "node-test");
 assert.equal(result.completed,false);
 assert.equal(result.verification,null);
});
test("runAndVerify uses the approval-gated predefined verifier",async()=>{
 let approved=0;
 const session=makeSession({approval:async()=>{approved++;return false;}});
 const result=await session.runAndVerify("implement", "node-test");
 assert.equal(result.completed,false);
 assert.equal(result.verification.status,"denied");
 assert.equal(approved,1);
});
