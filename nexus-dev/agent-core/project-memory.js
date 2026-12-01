const MAX_DECISIONS=100,MAX_TEXT=4000;
/** Injected persistent adapter contract: getItem/setItem. Decisions are scoped by project. */
export function createProjectMemory(storage,{key="nexus.project.memory.v1"}={}){
 if(!storage||typeof storage.getItem!=="function"||typeof storage.setItem!=="function")throw new TypeError("Storage adapter required");
 const load=()=>{try{const data=JSON.parse(storage.getItem(key)||"[]");return Array.isArray(data)?data:[]}catch{return[];}};
 const save=items=>storage.setItem(key,JSON.stringify(items.slice(0,MAX_DECISIONS)));
 function record({project,decision,rationale="",tags=[]}={}){
  if(!String(project||"").trim()||!String(decision||"").trim())throw new Error("Project and decision required");
  const item={id:"decision-"+Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,7),project:String(project).slice(0,200),decision:String(decision).slice(0,MAX_TEXT),rationale:String(rationale).slice(0,MAX_TEXT),tags:Array.isArray(tags)?tags.slice(0,20).map(t=>String(t).slice(0,100)):[],createdAt:new Date().toISOString()};
  const items=load();items.unshift(item);save(items);return item;
 }
 function list(project){const p=String(project||"").trim();return load().filter(x=>!p||x.project===p);}
 function search(project,query){const q=String(query||"").toLowerCase().trim();return list(project).filter(x=>!q||[x.decision,x.rationale,...(x.tags||[])].join(" ").toLowerCase().includes(q));}
 function remove(id){const items=load(),next=items.filter(x=>x.id!==id);save(next);return next.length!==items.length;}
 return {record,list,search,remove,clear:()=>save([])};
}
export {MAX_DECISIONS,MAX_TEXT};
