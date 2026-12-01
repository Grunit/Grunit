const MAX_STEPS=30, MAX_OPS=25;
export function validatePlan(plan){
 if(!plan||!Array.isArray(plan.steps)||plan.steps.length===0||plan.steps.length>MAX_STEPS) throw new TypeError("Invalid plan steps");
 const steps=plan.steps.map((s,i)=>{
  const title=String(s?.title||s?.task||"").trim(),id=String(s?.id||"step-"+(i+1)).slice(0,80);
  if(!title||title.length>500) throw new Error("Invalid step title at "+i);
  return {id,title,description:String(s.description||"").slice(0,2000),dependsOn:Array.isArray(s.dependsOn)?s.dependsOn.slice(0,MAX_STEPS).map(String):[]};
 });
 const ids=new Set();
 for(const step of steps){if(ids.has(step.id))throw new Error("Duplicate step id");ids.add(step.id);}
 for(const step of steps)for(const dep of step.dependsOn){if(!ids.has(dep))throw new Error("Unknown dependency: "+dep);if(dep===step.id)throw new Error("Self dependency");}
 const graph=new Map(steps.map(s=>[s.id,s.dependsOn]));
 const visiting=new Set(),visited=new Set();
 function visit(id){if(visiting.has(id))throw new Error("Dependency cycle");if(visited.has(id))return;visiting.add(id);for(const d of graph.get(id)||[])visit(d);visiting.delete(id);visited.add(id);}
 for(const id of ids)visit(id);
 return Object.freeze({steps:steps.map(s=>Object.freeze(s))});
}
export function validateProposal(proposal){
 if(!proposal||!Array.isArray(proposal.operations)||proposal.operations.length>MAX_OPS) throw new TypeError("Invalid operations");
 return Object.freeze({operations:proposal.operations.map((op,i)=>{
  if(!op||!["create","update","delete"].includes(op.type)) throw new Error("Invalid op at "+i);
  if(typeof op.path!=="string"||!op.path||op.path.length>500) throw new Error("Invalid path");
  if(op.type!=="delete"&&(typeof op.content!=="string"||op.content.length>20000)) throw new Error("Invalid content");
  if((op.type==="update"||op.type==="delete")&&typeof op.expectedContent!=="string") throw new Error("Expected content required for "+op.type);
  return Object.freeze({type:op.type,path:op.path,content:op.content,expectedContent:op.expectedContent});
 })});
}
