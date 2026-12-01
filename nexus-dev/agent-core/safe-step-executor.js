import {validateProposal} from "./pipeline-contract.js";
/** Converts a step into a bounded file proposal. It never executes model-supplied commands. */
export function createSafeStepExecutor({workspace,proposeChanges,approval}={}){
 if(!workspace||typeof workspace.applyOperations!=="function")throw new TypeError("workspace.applyOperations required");
 if(typeof proposeChanges!=="function"||typeof approval!=="function")throw new TypeError("proposal and approval callbacks required");
 return async ({task,context,plan,step,attempt=0}={})=>{
  if(!step||typeof step.title!=="string")throw new TypeError("valid plan step required");
  const raw=await proposeChanges({task:String(task||""),context,plan,step,attempt,allowedActions:["create","update","delete"],commandsAllowed:false,networkAllowed:false});
  const proposal=validateProposal(raw);
  if(!proposal.operations.length)return {status:"no_changes",stepId:step.id,summary:String(raw?.summary||"No file changes proposed").slice(0,500)};
  const request={kind:"file_patch",stepId:step.id,summary:String(raw?.summary||step.title).slice(0,500),operations:proposal.operations.map(op=>({type:op.type,path:op.path,characters:typeof op.content==="string"?op.content.length:0}))};
  if(await approval(request)!==true)return {status:"denied",stepId:step.id,reason:"approval_required"};
  const result=await workspace.applyOperations(proposal.operations,{approved:true});
  return {status:"applied",stepId:step.id,summary:request.summary,result};
 };
}
