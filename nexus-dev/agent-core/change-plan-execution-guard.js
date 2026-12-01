const MAX_STEPS=30;
const FILE_ACTIONS=new Set(["create","update","delete"]);
function cleanPath(p){if(typeof p!=="string"||!p.trim())throw new Error("Invalid snapshot path");return p.replace(/\\\\/g,"/").trim().toLowerCase();}
export function prepareExecution(plan,{approved=false,snapshot={}}={}){
 if(!plan||plan.validated!==true||!Array.isArray(plan.steps)||plan.steps.length<1||plan.steps.length>MAX_STEPS)throw new Error("Validated plan required");
 if(plan.requiresApproval&&!approved)throw new Error("Approval required before execution");
 const files=new Set((Array.isArray(snapshot.files)?snapshot.files:[]).map(cleanPath));
 const byId=new Map(plan.steps.map(s=>[s.id,s])),done=new Set(),ordered=[];
 while(ordered.length<plan.steps.length){
  const ready=plan.steps.filter(s=>!done.has(s.id)&&s.dependsOn.every(d=>done.has(d)));
  if(!ready.length)throw new Error("Plan cannot be ordered");
  const step=ready[0];
  if(FILE_ACTIONS.has(step.action)){
   const path=cleanPath(step.file),exists=files.has(path);
   if(step.action==="create"&&exists)throw new Error("Create target already exists: "+step.file);
   if((step.action==="update"||step.action==="delete")&&!exists)throw new Error(step.action+" target missing: "+step.file);
   if(step.action==="create")files.add(path);
   if(step.action==="delete")files.delete(path);
  }
  ordered.push(Object.freeze({id:step.id,action:step.action,...(step.file?{file:step.file}:{}),title:step.title}));
  done.add(step.id);
 }
 return Object.freeze({prepared:true,approved:!!approved,steps:Object.freeze(ordered),finalFiles:Object.freeze([...files])});
}
