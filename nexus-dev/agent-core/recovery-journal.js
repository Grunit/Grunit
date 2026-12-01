/**
 * Bounded, fail-closed recovery journal backed by host-injected storage.
 * Never silently drops malformed records or unresolved recovery snapshots.
 */
import {validateWorkspacePath} from "./workspace-manager.js";
const KEY="nexus.recovery.journal.v1";
const MAX_ENTRIES=100, MAX_SERIALIZED=100000, MAX_TEXT=20000;
const STATES=new Set(["prepared","applied","rolled_back","rollback_failed"]);
function validEntry(e){
 if(!e||typeof e!=="object"||Array.isArray(e)||!Number.isInteger(e.seq)||e.seq<1||
  typeof e.id!=="string"||!e.id||e.id.length>160||typeof e.path!=="string"||
  !validateWorkspacePath(e.path).ok||["create","update","delete"].includes(e.operation)===false||
  !STATES.has(e.status)||typeof e.taskId!=="string"||e.taskId.length>120||
  !(e.original===null||typeof e.original==="string")||
  !(e.proposed===null||typeof e.proposed==="string")||
  (e.original!==null&&e.original.length>MAX_TEXT)||
  (e.proposed!==null&&e.proposed.length>MAX_TEXT)||
  !(e.createdAt===null||typeof e.createdAt==="string"))return false;
 if(e.operation==="create")return e.original===null&&typeof e.proposed==="string";
 if(e.operation==="update")return typeof e.original==="string"&&typeof e.proposed==="string";
 return typeof e.original==="string"&&e.proposed===null;
}
function validateRows(rows){
 if(!Array.isArray(rows)||rows.length>MAX_ENTRIES)throw new Error("Recovery journal record limit exceeded");
 const ids=new Set();let lastSeq=0;
 for(const row of rows){
  if(!validEntry(row))throw new Error("Recovery journal contains an invalid record");
  if(ids.has(row.id)||row.seq<=lastSeq)throw new Error("Recovery journal sequence or id conflict");
  ids.add(row.id);lastSeq=row.seq;
 }
 return rows;
}
export function createRecoveryJournal(storage){
 if(!storage||typeof storage.getItem!=="function"||typeof storage.setItem!=="function")throw new TypeError("Storage adapter required");
 function read(){
  const raw=storage.getItem(KEY);if(raw===null||raw===undefined||raw==="")return [];
  if(typeof raw!=="string"||raw.length>MAX_SERIALIZED)throw new Error("Recovery journal storage is invalid or oversized");
  let rows;try{rows=JSON.parse(raw);}catch{throw new Error("Recovery journal is corrupted; original data preserved");}
  return validateRows(rows);
 }
 function persist(rows){
  validateRows(rows);
  const raw=JSON.stringify(rows);
  if(raw.length>MAX_SERIALIZED)throw new Error("Recovery journal size limit reached");
  storage.setItem(KEY,raw);
  return rows;
 }
 function compact(rows){
  if(rows.length<MAX_ENTRIES)return rows;
  const pending=rows.filter(e=>e.status==="prepared"||e.status==="rollback_failed");
  const resolved=rows.filter(e=>e.status!=="prepared"&&e.status!=="rollback_failed");
  const room=MAX_ENTRIES-1-pending.length;
  if(room<0)throw new Error("Recovery journal unresolved-entry limit reached");
  return [...(room===0?[]:resolved.slice(-room)),...pending].sort((a,b)=>a.seq-b.seq);
 }
 function append(input){
  if(!input||!["create","update","delete"].includes(input.operation))throw new TypeError("Invalid recovery operation");
  if(typeof input.path!=="string"||!validateWorkspacePath(input.path).ok)throw new TypeError("Invalid recovery path");
  const original=input.original??null,proposed=input.proposed??null;
  if((original!==null&&typeof original!=="string")||(proposed!==null&&typeof proposed!=="string"))throw new TypeError("Recovery snapshots must be text or null");
  if((original!==null&&original.length>MAX_TEXT)||(proposed!==null&&proposed.length>MAX_TEXT))throw new RangeError("Recovery snapshot too large");
  const rows=read(),seq=(rows.at(-1)?.seq||0)+1;
  const id=String(input.id||"recovery-"+seq);if(rows.some(e=>e.id===id))throw new Error("Recovery id already exists");
  const entry={seq,id,taskId:String(input.taskId||"").slice(0,120),path:input.path,operation:input.operation,original,proposed,status:"prepared",createdAt:input.createdAt??null};
  if(!validEntry(entry))throw new TypeError("Invalid recovery entry");
  persist([...compact(rows),entry].sort((a,b)=>a.seq-b.seq));return entry;
 }
 function updateStatus(id,status){
  if(!STATES.has(status))throw new TypeError("Invalid recovery status");
  const rows=read(),idx=rows.findIndex(e=>e.id===id);if(idx<0)throw new Error("Recovery entry not found");
  rows[idx]={...rows[idx],status};persist(rows);return rows[idx];
 }
 function importJSON(raw){
  if(typeof raw!=="string"||raw.length>MAX_SERIALIZED)throw new RangeError("Recovery import too large");
  let parsed;try{parsed=JSON.parse(raw);}catch{throw new Error("Invalid recovery JSON");}
  validateRows(parsed);
  const merged=read(),ids=new Set(merged.map(e=>e.id));
  for(const e of parsed){if(ids.has(e.id))throw new Error("Recovery import id conflict");ids.add(e.id);merged.push(e);}
  merged.sort((a,b)=>a.seq-b.seq);
  // Imported sequence collisions are rejected; imported snapshots are never silently replaced.
  validateRows(merged);
  persist(merged);return merged.length;
 }
 return {
  append,markApplied:id=>updateStatus(id,"applied"),markRolledBack:id=>updateStatus(id,"rolled_back"),
  markRollbackFailed:id=>updateStatus(id,"rollback_failed"),get:id=>read().find(e=>e.id===id)||null,
  list:()=>read(),pending:()=>read().filter(e=>e.status==="prepared"||e.status==="rollback_failed"),
  clearResolved(){const rows=read(),kept=rows.filter(e=>e.status==="prepared"||e.status==="rollback_failed");persist(kept);return rows.length-kept.length;},
  exportJSON:()=>JSON.stringify(read()),importJSON,limits:()=>({maxEntries:MAX_ENTRIES,maxSerialized:MAX_SERIALIZED,maxSnapshotCharacters:MAX_TEXT})
 };
}
export {KEY,MAX_ENTRIES,MAX_SERIALIZED,MAX_TEXT};
