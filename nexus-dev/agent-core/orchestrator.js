/** NEXUS orchestration glue: validated model proposal -> host approval -> bounded execution. */
(function(root){ "use strict";
function assemble(plan,approvedIndices,controller,validator){if(!controller||!validator)throw new Error("Controller and validator required");const approved=new Set(Array.isArray(approvedIndices)?approvedIndices.filter(Number.isInteger):[]);const parsed=validator.parse(typeof plan==="string"?plan:JSON.stringify(plan));const steps=parsed.steps.map((s,i)=>({type:s.type,title:s.title,input:s.input,approved:s.approvalRequired&&approved.has(i)}));return controller.createRun(parsed.summary||"NEXUS task",steps);}
async function executeProposal(plan,approvedIndices,handlers,controller,validator,opts){try{const run=assemble(plan,approvedIndices,controller,validator);return await controller.execute(run,handlers,opts);}catch(error){if(/Approval required/.test(String(error?.message||error)))return {status:"blocked",reason:"approval_required"};throw error;}}
const api={assemble,executeProposal};if(typeof module!=="undefined"&&module.exports)module.exports=api;if(root)root.NexusOrchestrator=api;
})(typeof globalThis!=="undefined"?globalThis:this);
