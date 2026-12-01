const MAX_TASK=4000, MAX_STEPS=30, MAX_OPS=25;
export function validatePlan(plan){
 if(!plan||!Array.isArray(plan.steps)||plan.steps.length>MAX_STEPS) throw new TypeError("Invalid plan steps");
 return Object.freeze({steps:plan.steps.map((s,i)=>{
  const title=String(s?.title||s?.task||"").trim();
  if(!title||title.length>500) throw new Error("Invalid step title at "+i);
  return Object.freeze({id:String(s.id||"step-"+(i+1)).slice(0,80),title,description:String(s.description||"").slice(0,2000),dependsOn:Array.isArray(s.dependsOn)?s.dependsOn.slice(0,MAX_STEPS).map(String):[]});
 })});
}
export function validateProposal(proposal){
 if(!proposal||!Array.isArray(proposal.operations)||proposal.operations.length>MAX_OPS) throw new TypeError("Invalid operations");
 return Object.freeze({operations:proposal.operations.map((op,i)=>{
  if(!op||!["create","update","delete"].includes(op.type)) throw new Error("Invalid op at "+i);
  if(typeof op.path!=="string"||!op.path||op.path.length>500) throw new Error("Invalid path");
  if(op.type!=="delete"&&(typeof op.content!=="string"||op.content.length>20000)) throw new Error("Invalid content");
  return Object.freeze({type:op.type,path:op.path,content:op.content,expectedContent:op.expectedContent});
 })});
}
