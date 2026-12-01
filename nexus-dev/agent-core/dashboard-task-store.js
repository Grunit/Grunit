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
 return Object.freeze({list,add,transition,remove,clear});
}
const api={createDashboardTaskStore};if(typeof module!=="undefined"&&module.exports)module.exports=api;if(root)root.NexusDashboardStore=api;
})(typeof globalThis!=="undefined"?globalThis:this);