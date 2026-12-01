const ID=/^[a-z][a-z0-9-]{0,39}$/;
const MAX_STEPS=30,MAX_TEXT=8000;
function text(value,label,max=500){
 if(typeof value!=="string")throw new TypeError(label+" must be text");
 const v=value.trim();if(!v||v.length>max||/[\u0000-\u001f]/.test(v))throw new Error("Invalid "+label);
 return v;
}
function safePath(path){
 const p=text(path,"file path",240).replace(/\\/g,"/");
 if(p.startsWith("/")||/^[a-z]:/i.test(p)||p.split("/").some(x=>x===".."||x==="")||p.split("/").some(x=>x==="."))throw new Error("Unsafe file path: "+p);
 return p;
}
export function validateChangePlan(plan){
 if(!plan||typeof plan!=="object"||Array.isArray(plan))throw new TypeError("Plan object required");
 const summary=text(plan.summary,"plan summary",1000);
 if(!Array.isArray(plan.steps)||plan.steps.length<1||plan.steps.length>MAX_STEPS)throw new Error("Plan must contain 1 to 30 steps");
 const seen=new Set(),files=new Set();
 const steps=plan.steps.map((step,index)=>{
  if(!step||typeof step!=="object")throw new TypeError("Invalid plan step "+index);
  const id=text(step.id,"step id",40);if(!ID.test(id)||seen.has(id))throw new Error("Invalid or duplicate step id: "+id);seen.add(id);
  const title=text(step.title,"step title",160);
  const description=step.description===undefined?"":text(step.description,"step description",MAX_TEXT);
  const action=step.action===undefined?"inspect":step.action;
  if(!["inspect","create","update","delete","test","build"].includes(action))throw new Error("Unsupported plan action: "+action);
  const file=step.file===undefined?undefined:safePath(step.file);
  if(["create","update","delete"].includes(action)&&!file)throw new Error("File path required for "+action);
  if(file&&["create","update","delete"].includes(action)){const key=file.toLowerCase();if(files.has(key))throw new Error("Plan file collision: "+file);files.add(key);}
  const dependsOn=step.dependsOn===undefined?[]:step.dependsOn;
  if(!Array.isArray(dependsOn)||dependsOn.length>MAX_STEPS||dependsOn.some(x=>typeof x!=="string")||new Set(dependsOn).size!==dependsOn.length)throw new Error("Invalid dependencies for "+id);
  if(dependsOn.includes(id))throw new Error("Self dependency: "+id);
  return Object.freeze({id,title,description,action,...(file?{file}:{}),dependsOn:Object.freeze([...dependsOn])});
 });
 for(const step of steps)for(const dep of step.dependsOn)if(!seen.has(dep))throw new Error("Unknown dependency "+dep+" in "+step.id);
 const map=new Map(steps.map(s=>[s.id,s])),visited=new Set(),active=new Set();
 function visit(id){if(active.has(id))throw new Error("Plan dependency cycle at "+id);if(visited.has(id))return;active.add(id);for(const dep of map.get(id).dependsOn)visit(dep);active.delete(id);visited.add(id);}
 for(const id of map.keys())visit(id);
 return Object.freeze({summary,steps:Object.freeze(steps),requiresApproval:steps.some(s=>["create","update","delete"].includes(s.action)),validated:true});
}
