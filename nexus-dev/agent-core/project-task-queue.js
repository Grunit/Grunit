const MAX_TASKS=100, MAX_TEXT=4000;
const STATUSES=new Set(["queued","running","blocked","done","failed","cancelled"]);
export function createTaskQueue({storage}={}) {
 if(!storage||typeof storage.get!=="function"||typeof storage.set!=="function") throw new TypeError("Storage adapter required");
 const key="nexus.tasks.v1";
 const read=()=>{const a=storage.get(key);return Array.isArray(a)?a:[]};
 const write=a=>storage.set(key,a);
 return {
 list(){return read().map(x=>({...x}));},
 add(task){
  if(read().length>=MAX_TASKS) throw new Error("Queue capacity reached");
  const title=String(task?.title||"").trim(); if(!title||title.length>MAX_TEXT) throw new Error("Invalid title");
  const id=String(task.id||"task-"+Date.now()+"-"+read().length);
  if(read().some(x=>x.id===id)) throw new Error("Duplicate task id");
  const item={id,title,description:String(task.description||"").slice(0,MAX_TEXT),status:"queued",createdAt:Number(task.createdAt)||Date.now()};
  write([...read(),item]); return {...item};
 },
 update(id,status){if(!STATUSES.has(status)) throw new Error("Invalid status"); const a=read(); const i=a.findIndex(x=>x.id===id); if(i<0) throw new Error("Task not found"); a[i]={...a[i],status}; write(a); return {...a[i]};},
 remove(id){const a=read(); if(!a.some(x=>x.id===id)) return false; write(a.filter(x=>x.id!==id)); return true;},
 clear(){write([]);}
 };
}
