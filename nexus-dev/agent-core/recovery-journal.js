/**
 * Bounded recovery journal backed by host-injected storage.
 * This module is offline-only and never touches filesystem/network itself.
 */
const KEY="nexus.recovery.journal.v1";
const MAX_ENTRIES=100, MAX_SERIALIZED=100000, MAX_TEXT=20000;
const STATES=new Set(["prepared","applied","rolled_back","rollback_failed"]);
function validEntry(e){
 return e&&typeof e==="object"&&Number.isInteger(e.seq)&&e.seq>0&&
 typeof e.id==="string"&&typeof e.path==="string"&&e.path.length<=500&&
 ["create","update","delete"].includes(e.operation)&&STATES.has(e.status)&&
 typeof e.taskId==="string"&&e.taskId.length<=120&&
 (e.original===null||typeof e.original==="string")&&
 (e.proposed===null||typeof e.proposed==="string")&&
 (e.original===null||e.original.length<=MAX_TEXT)&&
 (e.proposed===null||e.proposed.length<=MAX_TEXT);
}
export function createRecoveryJournal(storage){
 if(!storage||typeof storage.getItem!=="function"||typeof storage.setItem!=="function")throw new TypeError("Storage adapter required");
 function read(){
  const raw=storage.getItem(KEY);if(!raw)return [];
  let rows;try{rows=JSON.parse(raw);}catch{return [];}
  return Array.isArray(rows)?rows.filter(validEntry).slice(-MAX_ENTRIES):[];
 }
 function persist(rows){
  const trimmed=rows.slice(-MAX_ENTRIES),raw=JSON.stringify(trimmed);
  if(raw.length>MAX_SERIALIZED)throw new Error("Recovery journal size limit reached");
  storage.setItem(KEY,raw);return trimmed;
 }
 function append(input){
  if(!input||!["create","update","delete"].includes(input.operation))throw new TypeError("Invalid recovery operation");
  if(typeof input.path!=="string"||!input.path||input.path.length>500)throw new TypeError("Invalid recovery path");
  const original=input.original??null, proposed=input.proposed??null;
  if((original!==null&&typeof original!=="string")||(proposed!==null&&typeof proposed!=="string"))throw new TypeError("Recovery snapshots must be text or null");
  if((original&&original.length>MAX_TEXT)||(proposed&&proposed.length>MAX_TEXT))throw new RangeError("Recovery snapshot too large");
  const rows=read(),seq=(rows.at(-1)?.seq||0)+1;\n  const id=String(input.id||"recovery-"+seq);if(rows.some(e=>e.id===id))throw new Error("Recovery id already exists");
  const entry={seq,id,taskId:String(input.taskId||"").slice(0,120),path:input.path,operation:input.operation,original,proposed,status:"prepared",createdAt:input.createdAt??null};
  if(!validEntry(entry))throw new TypeError("Invalid recovery entry");
  persist([...rows,entry]);return entry;
 }
 function updateStatus(id,status){
  if(!STATES.has(status))throw new TypeError("Invalid recovery status");
  const rows=read(),idx=rows.findIndex(e=>e.id===id);if(idx<0)throw new Error("Recovery entry not found");
  rows[idx]={...rows[idx],status};persist(rows);return rows[idx];
 }
 return {append,markApplied:id=>updateStatus(id,"applied"),markRolledBack:id=>updateStatus(id,"rolled_back"),markRollbackFailed:id=>updateStatus(id,"rollback_failed"),get:id=>read().find(e=>e.id===id)||null,list:()=>read(),pending:()=>read().filter(e=>e.status==="prepared"||e.status==="rollback_failed"),clearResolved:()=>persist(read().filter(e=>e.status==="prepared"||e.status==="rollback_failed")).length,exportJSON:()=>JSON.stringify(read()),importJSON(raw){if(typeof raw!=="string"||raw.length>MAX_SERIALIZED)throw new RangeError("Recovery import too large");let parsed;try{parsed=JSON.parse(raw);}catch{throw new Error("Invalid recovery JSON");}if(!Array.isArray(parsed)||parsed.some(e=>!validEntry(e)))throw new Error("Invalid recovery entries");const merged=read();for(const e of parsed){const i=merged.findIndex(x=>x.id===e.id);if(i>=0)merged[i]=e;else merged.push(e);}return persist(merged).length;},limits:()=>({maxEntries:MAX_ENTRIES,maxSerialized:MAX_SERIALIZED,maxSnapshotCharacters:MAX_TEXT})};
}
export {KEY,MAX_ENTRIES,MAX_SERIALIZED,MAX_TEXT};
