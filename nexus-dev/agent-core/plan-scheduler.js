const MAX_STEPS=30;
const STATUSES=new Set(["pending","ready","running","done","blocked","failed"]);
export function createPlanScheduler(plan){
 if(!plan||!Array.isArray(plan.steps)||plan.steps.length===0||plan.steps.length>MAX_STEPS)throw new TypeError("Invalid scheduler plan");
 const steps=new Map(),deps=new Map(),order=[];
 for(let i=0;i<plan.steps.length;i++){
  const s=plan.steps[i],id=String(s?.id||"step-"+(i+1)),title=String(s?.title||s?.task||"").trim();
  if(!title||title.length>500||steps.has(id))throw new Error("Invalid or duplicate step");
  const required=Array.isArray(s.dependsOn)?s.dependsOn.map(String):[];
  steps.set(id,{id,title,status:"pending",result:null,error:null,attempts:0});
  deps.set(id,required);order.push(id);
 }
 for(const [id,list] of deps)for(const d of list){if(!steps.has(d))throw new Error("Unknown dependency "+d);if(d===id)throw new Error("Self dependency");}
 const visiting=new Set(),visited=new Set();
 function visit(id){if(visiting.has(id))throw new Error("Dependency cycle");if(visited.has(id))return;visiting.add(id);for(const d of deps.get(id))visit(d);visiting.delete(id);visited.add(id);}
 for(const id of order)visit(id);
 function ready(){return order.filter(id=>{const s=steps.get(id);if(s.status==="ready")return true;if(s.status==="pending"&&deps.get(id).every(d=>steps.get(d).status==="done")){s.status="ready";return true;}return false;}).map(id=>steps.get(id));}
 function get(id){const s=steps.get(id);return s?{...s}:null;}
 function requireStatus(id,status){const s=steps.get(id);if(!s)throw new Error("Unknown step "+id);if(s.status!==status)throw new Error("Invalid step state "+s.status+" expected "+status);return s;}
 function start(id){const s=requireStatus(id,"ready");s.status="running";s.attempts++;return get(id);}
 function complete(id,result=null){const s=requireStatus(id,"running");s.status="done";s.result=result===undefined?null:result;ready();return get(id);}
 function block(id,reason=""){const s=steps.get(id);if(!s||!["ready","running"].includes(s.status))throw new Error("Cannot block step");s.status="blocked";s.error=String(reason).slice(0,1000);return get(id);}
 function retry(id){const s=requireStatus(id,"blocked");s.status="pending";s.error=null;ready();return get(id);}
 function fail(id,reason=""){const s=requireStatus(id,"running");s.status="failed";s.error=String(reason).slice(0,1000);return get(id);}
 function summary(){const rows=order.map(id=>get(id));return {steps:rows,total:rows.length,done:rows.filter(s=>s.status==="done").length,ready:rows.filter(s=>s.status==="ready").length,running:rows.filter(s=>s.status==="running").length,blocked:rows.filter(s=>s.status==="blocked").length,failed:rows.filter(s=>s.status==="failed").length,complete:rows.every(s=>s.status==="done")};}
 return {ready,start,complete,block,retry,fail,get,summary,dependencies:id=>deps.has(id)?deps.get(id).slice():null};
}
export {MAX_STEPS,STATUSES};
