/** Prepare an execution queue from a validated plan; does not execute tasks or touch files. */
(function(root){"use strict";
const MAX_STEPS=30, MUTATIONS=new Set(["create","update","delete"]);
function prepareExecutionQueue(plan,options){
 options=options||{};
 if(!plan||!Array.isArray(plan.steps)||plan.steps.length<1||plan.steps.length>MAX_STEPS) return Object.freeze({status:"blocked",reason:"invalid_plan"});
 const seen=new Set(),queue=[];
 for(const step of plan.steps){
  if(!step||typeof step.id!=="string"||!step.id.trim()||seen.has(step.id)||typeof step.action!=="string")return Object.freeze({status:"blocked",reason:"invalid_step"});
  seen.add(step.id);
  if(!Array.isArray(step.dependsOn)||step.dependsOn.some(d=>typeof d!=="string"))return Object.freeze({status:"blocked",reason:"invalid_dependencies"});
  queue.push({id:step.id,action:step.action,title:step.title||step.id,dependsOn:step.dependsOn.slice(),requiresApproval:MUTATIONS.has(step.action),state:"queued"});
 }
 for(const item of queue)if(item.dependsOn.some(d=>!seen.has(d)||d===item.id))return Object.freeze({status:"blocked",reason:"invalid_dependency_reference"});
 // This implementation accepts only dependency order already reflected in the plan.
 const position=new Map(queue.map((s,i)=>[s.id,i]));
 for(const item of queue)if(item.dependsOn.some(d=>position.get(d)>=position.get(item.id)))return Object.freeze({status:"blocked",reason:"dependency_order"});
 const needsApproval=queue.some(s=>s.requiresApproval);
 if(needsApproval&&!options.approved)return Object.freeze({status:"awaiting_approval",reason:"approval_required",queue:Object.freeze(queue.map(s=>Object.freeze(s))),requiresApproval:true});
 return Object.freeze({status:"ready",queue:Object.freeze(queue.map(s=>Object.freeze(s))),requiresApproval:needsApproval,approved:!!options.approved});
}
const api={MAX_STEPS,prepareExecutionQueue};if(typeof module!=="undefined"&&module.exports)module.exports=api;if(root)root.NexusExecutionQueue=api;
})(typeof globalThis!=="undefined"?globalThis:this);
