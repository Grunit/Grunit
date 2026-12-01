import test from "node:test";
import assert from "node:assert/strict";
import {createSafeStepExecutor} from "./safe-step-executor.js";
test("rejects model-proposed commands by accepting only file operation schema",async()=>{
 const executor=createSafeStepExecutor({workspace:{applyOperations:async()=>({status:"applied"})},proposeChanges:async()=>({command:"rm -rf /",operations:[]}),approval:async()=>true});
 const r=await executor({step:{id:"s1",title:"Implement feature"}});
 assert.equal(r.status,"no_changes");
});
test("requires explicit approval before applying a patch",async()=>{
 let applied=false;
 const executor=createSafeStepExecutor({workspace:{applyOperations:async()=>{applied=true;return {status:"applied"}}},proposeChanges:async()=>({operations:[{type:"create",path:"src/new.js",content:"export const ok=true;"}]}),approval:async()=>false});
 const r=await executor({step:{id:"s1",title:"Create file"}});
 assert.equal(r.status,"denied");assert.equal(applied,false);
});
test("applies a validated proposal after approval",async()=>{
 let received;
 const executor=createSafeStepExecutor({workspace:{applyOperations:async(ops,opts)=>{received={ops,opts};return {status:"applied"}}},proposeChanges:async()=>({operations:[{type:"create",path:"src/new.js",content:"ok"}]}),approval:async()=>true});
 const r=await executor({step:{id:"s1",title:"Create file"}});
 assert.equal(r.status,"applied");assert.equal(received.opts.approved,true);
});
test("rejects malformed file operation proposals",async()=>{
 const executor=createSafeStepExecutor({workspace:{applyOperations:async()=>{}},proposeChanges:async()=>({operations:[{type:"update",path:"x",content:"new"}]}),approval:async()=>true});
 await assert.rejects(executor({step:{id:"s1",title:"Update"}}),/Expected content required/);
});

test("blocks critical and high-risk changes before requesting approval",async()=>{
 let approvals=0,applies=0;
 const executor=createSafeStepExecutor({
  workspace:{applyOperations:async()=>{applies++;}},
  proposeChanges:async()=>({operations:[{type:"create",path:"src/unsafe.js",content:"const result=eval(input);"}]}),
  approval:async()=>{approvals++;return true;}
 });
 const result=await executor({step:{id:"s-risk",title:"Add dynamic code"}});
 assert.equal(result.status,"blocked");assert.equal(approvals,0);assert.equal(applies,0);
});
test("includes a quality report in the explicit approval request",async()=>{
 let request;
 const executor=createSafeStepExecutor({
  workspace:{applyOperations:async()=>({status:"applied"})},
  proposeChanges:async()=>({operations:[{type:"create",path:"src/safe.js",content:"export const ok=true;"}]}),
  approval:async value=>{request=value;return true;}
 });
 const result=await executor({step:{id:"s-safe",title:"Create safe file"}});
 assert.equal(result.status,"applied");assert.equal(request.quality.status,"clear");
});

test("passes original step detail and prior results to proposal callback",async()=>{
 let input;
 const executor=createSafeStepExecutor({workspace:{applyOperations:async()=>({status:"applied"})},proposeChanges:async value=>{input=value;return {operations:[]};},approval:async()=>true});
 await executor({task:"Build app",context:{},plan:{summary:"plan"},step:{id:"s2",title:"Implement screen",description:"Create UI"},completedResults:{s1:"analyzed files"}});
 assert.equal(input.step.description,"Create UI");
 assert.deepEqual(input.completedResults,{s1:"analyzed files"});
 assert.equal(input.networkAllowed,false);
});
test("does not report apply success when host reports failure",async()=>{
 const executor=createSafeStepExecutor({workspace:{applyOperations:async()=>({status:"failed",error:"write failed"})},proposeChanges:async()=>({operations:[{type:"create",path:"safe.js",content:"ok"}]}),approval:async()=>true});
 await assert.rejects(executor({step:{id:"s1",title:"Write"}}),/Workspace apply failed/);
});
