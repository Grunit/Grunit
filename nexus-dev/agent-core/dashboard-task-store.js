(function(root){"use strict";
function createDashboardTaskStore({storage,engine,key="nexus.dashboard.tasks.v1"}={}){
 if(!storage||typeof storage.getItem!=="function"||typeof storage.setItem!=="function")throw new TypeError("Storage adapter required");
 if(!engine||typeof engine.makeTask!=="function"||typeof engine.transition!=="function")throw new TypeError("Task engine required");
 let tasks=[];
 try{const raw=storage.getItem(key),parsed=raw?JSON.parse(raw):[];if(Array.isArray(parsed))tasks=parsed.filter(t=>t&&typeof t.id==="string"&&typeof t.title==="string"&&engine.STATES.includes(t.state)&&Array.isArray(t.checklist)&&Array.isArray(t.lessons)).slice(0,100);}catch(_){tasks=[];}
 const list=()=>JSON.parse(JSON.stringify(tasks));
 function save(next){storage.setItem(key,JSON.stringify(next));tasks=next;return list();}
 function add(title,details=""){if(tasks.length>=100)throw new RangeError("Task queue limit reached");const task=engine.makeTask(title,details);save(tasks.concat(task));return JSON.parse(JSON.stringify(task));}
 function transition(id,state,note=""){const i=tasks.findIndex(t=>t.id===id);if(i<0)throw new Error("Task not found");const next=tasks.slice();next[i]=engine.transition(tasks[i],state,note);save(next);return JSON.parse(JSON.stringify(next[i]));}
 function remove(id){const next=tasks.filter(t=>t.id!==id);if(next.length===tasks.length)return false;save(next);return true;}
 function clear(){save([]);}
 function setChecklist(id,items){
  const index=tasks.findIndex(t=>t.id===id);if(index<0)throw new Error("Task not found");
  if(!Array.isArray(items)||items.length>20)throw new RangeError("Checklist must contain 0-20 items");
  let nextTask=JSON.parse(JSON.stringify(tasks[index]));
  nextTask.checklist=[];
  for(const item of items){const value=String(item??"").trim().slice(0,300);if(value)nextTask=engine.addChecklistItem(nextTask,value);}
  nextTask.updatedAt=new Date().toISOString();
  const next=tasks.slice();next[index]=nextTask;save(next);return JSON.parse(JSON.stringify(nextTask));
 }
 function checkChecklistItem(id,index,checked=true){
  const position=tasks.findIndex(t=>t.id===id);if(position<0)throw new Error("Task not found");
  const updated=engine.checkItem(tasks[position],index,checked);
  const next=tasks.slice();next[position]=updated;save(next);return JSON.parse(JSON.stringify(updated));
 }
 return Object.freeze({list,add,transition,setChecklist,checkChecklistItem,remove,clear});
}
const api={createDashboardTaskStore};if(typeof module!=="undefined"&&module.exports)module.exports=api;if(root)root.NexusDashboardStore=api;
})(typeof globalThis!=="undefined"?globalThis:this);