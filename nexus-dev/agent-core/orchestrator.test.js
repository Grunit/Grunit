const assert=require("assert");const orch=require("./orchestrator");const controller=require("./execution-controller");const validator=require("./planner-output");
const proposal={summary:"demo",steps:[{type:"inspect",title:"inspect files"},{type:"write",title:"change file",input:{path:"src/a.js"}}]};
assert.throws(()=>orch.assemble(proposal,[],controller,validator),/Approval required/);const approved=orch.assemble(proposal,[1],controller,validator);assert.equal(approved.steps[1].approved,true);
(async()=>{const result=await orch.executeProposal(proposal,[],{inspect:async()=>({files:[]})},controller,validator,{retries:0});assert.equal(result.status,"blocked");console.log("orchestrator tests passed");})().catch(e=>{console.error(e);process.exitCode=1;});
