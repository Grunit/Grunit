import {validateProposal} from "./pipeline-contract.js";
import {assessChangeQuality} from "./change-quality-gate.js";
/** Converts a step into a bounded file proposal. It never executes model-supplied commands. */
export function createSafeStepExecutor({workspace,proposeChanges,approval,qualityGate=assessChangeQuality}={}){
 if(!workspace||typeof workspace.applyOperations!=="function")throw new TypeError("workspace.applyOperations required");
 if(typeof proposeChanges!=="function"||typeof approval!=="function"||typeof qualityGate!=="function")throw new TypeError("proposal, approval and quality gate callbacks required");
 return async ({task,context,plan,step,attempt=0,completedResults={}}={})=>{
  if(!step||typeof step.title!=="string")throw new TypeError("valid plan step required");
  const raw=await proposeChanges({task:String(task||""),context,plan,step,attempt,completedResults,allowedActions:["create","update","delete"],commandsAllowed:false,networkAllowed:false});
  const proposal=validateProposal(raw);
  if(!proposal.operations.length)return {status:"no_changes",stepId:step.id,summary:String(raw?.summary||"No file changes proposed").slice(0,500)};
  const quality=qualityGate(proposal.operations);
  if(!quality||quality.status==="blocked")return {status:"blocked",stepId:step.id,reason:"quality_gate_blocked",quality};
  const request={kind:"file_patch",stepId:step.id,summary:String(raw?.summary||step.title).slice(0,500),operations:proposal.operations.map(op=>({type:op.type,path:op.path,characters:typeof op.content==="string"?op.content.length:0})),quality};
  if(await approval(request)!==true)return {status:"denied",stepId:step.id,reason:"approval_required",quality};
  const result=await workspace.applyOperations(proposal.operations,{approved:true});
  if(result?.status==="failed"||result?.status==="blocked"||result?.status==="denied")throw new Error("Workspace apply failed: "+String(result.error||result.reason||result.status).slice(0,300));
  return {status:"applied",stepId:step.id,summary:request.summary,result,quality};
 };
}
