const MAX_TASKS=200,MAX_TEXT=500,MAX_OUTPUT=100;
const ID=/^[a-z][a-z0-9_-]{0,39}$/;
function clean(v,max=MAX_TEXT){return String(v??"").replace(/[\u0000-\u001f]/g," ").trim().slice(0,max);}
function validPath(p){return typeof p==="string"&&p.length>0&&p.length<=300&&!p.startsWith("/")&&!p.includes("\\")&&!/^[a-z]:/i.test(p)&&!p.split("/").some(x=>!x||x==="..");}
function clamp(n,min,max){return Math.max(min,Math.min(max,Number.isFinite(Number(n))?Number(n):min));}
function normalizeTask(t){if(!t||typeof t!=="object"||!ID.test(String(t.id||"")))return null;const deps=Array.isArray(t.dependencies)?t.dependencies.filter(x=>ID.test(String(x))).slice(0,30):[];const files=Array.isArray(t.files)?t.files.filter(validPath).slice(0,30):[];return {id:String(t.id),title:clean(t.title,120),description:clean(t.description),dependencies:[...new Set(deps)],files:[...new Set(files)],priority:clamp(t.priority,0,100),risk:["low","medium","high","critical"].includes(t.risk)?t.risk:"medium",estimatedMinutes:clamp(t.estimatedMinutes,1,480)};}
const riskPenalty={low:0,medium:5,high:18,critical:35};
/** Deterministic advisory scheduler; never executes tasks. */
export function planTasks({tasks=[],completed=[],maxTasks=MAX_OUTPUT}={}){
 if(!Array.isArray(tasks)||tasks.length>MAX_TASKS)throw new RangeError("Task catalog limit exceeded");
 const limit=Math.floor(clamp(maxTasks,1,MAX_OUTPUT)),normalized=tasks.map(normalizeTask).filter(Boolean),seenIds=new Set(),duplicateTaskIds=new Set(),list=[];for(const task of normalized){if(seenIds.has(task.id)){duplicateTaskIds.add(task.id);continue;}seenIds.add(task.id);list.push(task);}const byId=new Map(list.map(t=>[t.id,t]));
 const done=new Set(Array.isArray(completed)?completed.filter(x=>ID.test(String(x))).slice(0,MAX_TASKS):[]);
 const duplicateIds=list.length!==byId.size,missing=[],blocked=new Set();
 for(const t of list){for(const d of t.dependencies)if(!byId.has(d)&&!done.has(d))missing.push({task:t.id,dependency:d});if(t.dependencies.some(d=>!byId.has(d)&&!done.has(d)))blocked.add(t.id);}
 const score=t=>Math.round(t.priority*1.5-riskPenalty[t.risk]+Math.max(0,20-t.estimatedMinutes/10));
 const initialReady=list.filter(t=>!done.has(t.id)&&!blocked.has(t.id)&&t.dependencies.every(d=>done.has(d))).length;
 const available=new Set(list.filter(t=>!done.has(t.id)&&!blocked.has(t.id)).map(t=>t.id)),scheduled=new Set(done),ordered=[];
 while(true){const frontier=list.filter(t=>available.has(t.id)&&t.dependencies.every(d=>scheduled.has(d))).sort((a,b)=>score(b)-score(a)||a.id.localeCompare(b.id));if(!frontier.length)break;const chosen=frontier[0];available.delete(chosen.id);scheduled.add(chosen.id);ordered.push(chosen);}
 const selected=ordered.slice(0,limit).map((t,i)=>({...t,rank:i+1,score:score(t),reason:t.dependencies.length?"Dependencies satisfied; priority adjusted for risk and effort.":"Priority adjusted for risk and effort."}));
 const cycleGroups=[],cycleNodes=new Set(),visiting=new Set(),visited=new Set(),stack=[];
 function visit(id){if(visited.has(id)||!byId.has(id))return; if(visiting.has(id)){const start=stack.indexOf(id);if(start>=0){const group=[...new Set(stack.slice(start))].sort();const key=group.join("|");if(!cycleGroups.some(x=>x.join("|")===key)){cycleGroups.push(group);for(const n of group)cycleNodes.add(n);}}return;}visiting.add(id);stack.push(id);for(const dep of byId.get(id).dependencies)visit(dep);stack.pop();visiting.delete(id);visited.add(id);}
 for(const t of list)visit(t.id);
 const unresolved=list.filter(t=>!done.has(t.id)&&!blocked.has(t.id)&&!scheduled.has(t.id)).map(t=>t.id);
 return {tasks:selected,metrics:{input:list.length,ready:initialReady,scheduled:ordered.length,selected:selected.length,blocked:blocked.size,missingDependencies:missing.length,cyclesOrUnresolved:unresolved.length,cycleGroups:cycleGroups.length,completed:done.size},blockedTasks:[...blocked].slice(0,MAX_TASKS),missingDependencies:missing.slice(0,MAX_TASKS),unresolved:unresolved.slice(0,MAX_TASKS),cycleGroups:cycleGroups.slice(0,MAX_TASKS),warnings:[...(duplicateTaskIds.size?["Duplicate task IDs ignored after the first occurrence: "+[...duplicateTaskIds].slice(0,20).join(", ")+"."]:[]),...(unresolved.length?["Unresolved tasks may be cyclic or depend on unresolved tasks."]:[]),...(cycleGroups.length?["Dependency cycles detected; these tasks require manual or automated replanning."]:[])],advisoryOnly:true,limits:{maxTasks:MAX_TASKS,maxOutput:MAX_OUTPUT}};
}

/** Adds bounded advisory detours and re-plans without executing anything. */
export function replanWithDetours({tasks=[],completed=[],detours=[],maxDetours=3,maxTasks=MAX_OUTPUT}={}){
 if(!Array.isArray(detours)||detours.length>10)throw new RangeError("Detour catalog limit exceeded");
 const limit=Math.floor(clamp(maxDetours,0,3)),existing=new Set(tasks.map(x=>String(x?.id||""))),accepted=[];
 for(const d of detours.slice(0,limit)){
  if(!d||typeof d!=="object")continue;
  const id=String(d.id||"");
  if(!ID.test(id)||existing.has(id)||accepted.some(x=>x.id===id))continue;
  const dependencies=Array.isArray(d.dependencies)?d.dependencies.filter(x=>ID.test(String(x))&&(existing.has(String(x))||accepted.some(y=>y.id===String(x)))).slice(0,10):[];
  const title=clean(d.title,120),description=clean(d.description,MAX_TEXT);
  if(!title)continue;
  accepted.push({id,title,description,dependencies,priority:clamp(d.priority,0,100),risk:["low","medium","high","critical"].includes(d.risk)?d.risk:"medium",estimatedMinutes:clamp(d.estimatedMinutes,1,480)});
 }
 const result=planTasks({tasks:[...tasks,...accepted],completed,maxTasks});
 return {...result,detoursAdded:accepted.length,detourIds:accepted.map(x=>x.id),advisoryOnly:true};
}

export {MAX_TASKS,MAX_OUTPUT};
