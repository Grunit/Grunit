import test from "node:test";
import assert from "node:assert/strict";
import {createAgentSession} from "./agent-session.js";
import {runWorkflow} from "./agent-workflow.js";

test("workflow completes after accepted review", async()=>{
 const session=createAgentSession({id:"wf-1",task:"sample"}); let executed=0;
 const result=await runWorkflow({session,plan:async()=>({steps:[{type:"read",approvalRequired:false}]}),execute:async()=>{executed++;return "ok";},review:async()=>({accepted:true})});
 assert.equal(result.status,"completed");assert.equal(executed,1);assert.equal(session.snapshot().state,"completed");
});
test("approval denial prevents execution",async()=>{
 const session=createAgentSession({id:"wf-2",task:"sample"});let executed=0;
 const result=await runWorkflow({session,plan:async()=>({steps:[{type:"write",approvalRequired:true}]}),approve:async()=>false,execute:async()=>{executed++;},review:async()=>({accepted:true})});
 assert.equal(result.status,"approval_denied");assert.equal(executed,0);assert.equal(session.snapshot().state,"planning");
});
test("bounded review cycles end in failure",async()=>{
 const session=createAgentSession({id:"wf-3",task:"sample"});let cycles=0;
 const result=await runWorkflow({session,maxCycles:2,plan:async()=>({steps:[]}),execute:async()=>++cycles,review:async()=>({accepted:false})});
 assert.equal(result.status,"review_failed");assert.equal(result.cycles,2);assert.equal(session.snapshot().state,"failed");
});
