/**
 * Small injected checkpoint store for offline project workflows.
 * The adapter owns persistence; this module never touches browser or filesystem APIs.
 */
const KEY="nexus.project.workflows.v1",MAX_ITEMS=20,MAX_BYTES=120000;
const ID=/^[a-z0-9._-]{1,80}$/i;
const PHASES=["inspected","planned","creating","created","completed","denied","blocked","failed"];
const TRANSITIONS={inspected:["planned","failed"],planned:["creating","denied","blocked","failed"],creating:["created","denied","blocked"],created:["completed","failed"],completed:[],denied:[],blocked:[],failed:[]};
function allowedTransition(previous,next){return previous===next||TRANSITIONS[previous]?.includes(next)===true;}
function valid(row){
 if(!row||typeof row!=="object"||!ID.test(row.id||"")||typeof row.task!=="string"||row.task.length>8000||
  typeof row.profile!=="string"||row.profile.length===0||row.profile.length>80||typeof row.updatedAt!=="number"||!Number.isFinite(row.updatedAt)||row.updatedAt<0||!PHASES.includes(row.phase))return false;
 try{return JSON.stringify(row).length<=MAX_BYTES;}catch{return false;}
}
export function createWorkflowCheckpointStore(storage){
 if(!storage||typeof storage.getItem!=="function"||typeof storage.setItem!=="function")throw new TypeError("Storage adapter required");
 function read(){
  let value;try{value=JSON.parse(storage.getItem(KEY)||"[]");}catch{return [];}
  return Array.isArray(value)?value.filter(valid).slice(-MAX_ITEMS):[];
 }
 return Object.freeze({
  save(snapshot){
   if(!valid(snapshot))throw new TypeError("Invalid workflow checkpoint");
   const previous=read().find(x=>x.id===snapshot.id);
   if(!previous&&!["inspected","planned","denied"].includes(snapshot.phase))throw new Error("Invalid initial workflow checkpoint phase: "+snapshot.phase);
   if(previous&&(previous.task!==snapshot.task||previous.profile!==snapshot.profile))throw new Error("Workflow checkpoint identity is immutable");
   if(previous&&snapshot.updatedAt<previous.updatedAt)throw new Error("Workflow checkpoint timestamp cannot regress");
   if(previous&&!allowedTransition(previous.phase,snapshot.phase))throw new Error("Invalid workflow checkpoint transition: "+previous.phase+" -> "+snapshot.phase);
   const rows=read().filter(x=>x.id!==snapshot.id);rows.push(snapshot);
   const trimmed=rows.slice(-MAX_ITEMS),raw=JSON.stringify(trimmed);
   if(raw.length>MAX_BYTES)throw new Error("Workflow checkpoint storage limit reached");
   storage.setItem(KEY,raw);return snapshot.id;
  },
  get(id){return read().find(x=>x.id===id)||null;},
  resumable(){return read().filter(x=>["inspected","planned","creating","created"].includes(x.phase)).sort((a,b)=>b.updatedAt-a.updatedAt);},
  list(){return read().map(({id,task,profile,phase,updatedAt,error})=>({id,task,profile,phase,updatedAt,error}));},
  remove(id){const rows=read().filter(x=>x.id!==id);storage.setItem(KEY,JSON.stringify(rows));return rows.length;}
 });
}
export {KEY,MAX_ITEMS,MAX_BYTES};
