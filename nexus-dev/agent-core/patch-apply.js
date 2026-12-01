import { validateWorkspacePath } from "./workspace-manager.js";
const MAX_OPS=25, MAX_TEXT=20000;
export async function applyFileOperations(adapter, operations, approved=false, opts={}){
 if(!adapter||typeof adapter.read!=="function")throw new TypeError("adapter read required");
 if(!Array.isArray(operations)||operations.length>MAX_OPS)throw new RangeError("invalid operations");
 if(!approved)throw new Error("approval_required");
 const root=opts.root||"workspace", prepared=[], seen=new Set(), journal=opts.journal||null, taskId=String(opts.taskId||"");
 if(!journal||typeof journal.append!=="function"||typeof journal.markApplied!=="function"||
    typeof journal.markRolledBack!=="function"||typeof journal.markRollbackFailed!=="function")
  throw new Error("durable_recovery_journal_required");
 for(const op of operations){
  if(!op||!["create","update","delete"].includes(op.type))throw new TypeError("invalid operation type");
  const check=validateWorkspacePath(op.path,{root});if(!check.ok)throw new Error(check.reason);
  const path=check.path;if(seen.has(path))throw new Error("duplicate_operation_path");seen.add(path);
  const current=await adapter.read(path);
  if(op.type==="create"){
   if(current!==null&&current!==undefined)throw new Error("create_target_exists");
   if(typeof adapter.write!=="function")throw new Error("write_not_supported");
   if(typeof adapter.remove!=="function")throw new Error("rollback_remove_not_supported");
   const content=String(op.content??"");if(content.length>MAX_TEXT)throw new RangeError("content too large");
   prepared.push({type:op.type,path,content,original:null,proposed:content});
  }else if(op.type==="update"){
   if(current===null||current===undefined)throw new Error("update_target_missing");
   if(typeof op.expectedContent!=="string"||current!==op.expectedContent)throw new Error("stale_content_conflict");
   if(typeof adapter.write!=="function")throw new Error("write_not_supported");
   const content=String(op.content??"");if(content.length>MAX_TEXT)throw new RangeError("content too large");
   prepared.push({type:op.type,path,content,original:current,proposed:content});
  }else{
   if(current===null||current===undefined)throw new Error("delete_target_missing");
   if(typeof op.expectedContent!=="string"||current!==op.expectedContent)throw new Error("stale_content_conflict");
   if(typeof adapter.remove!=="function")throw new Error("remove_not_supported");
   if(typeof adapter.write!=="function")throw new Error("rollback_write_not_supported");
   prepared.push({type:op.type,path,original:current,proposed:null});
  }
 }
 const applied=[], results=[];
 try{
  for(const op of prepared){
   const latest=await adapter.read(op.path);
   if(op.type==="create"){if(latest!==null&&latest!==undefined)throw new Error("concurrent_create_conflict");}
   else if(latest!==op.original)throw new Error("concurrent_content_conflict");
   // Persist snapshot before mutation. Journal failures fail closed.
   const entry=journal.append({taskId,path:op.path,operation:op.type,original:op.original,proposed:op.proposed});
   if(!entry||typeof entry.id!=="string"||!entry.id)throw new Error("recovery_snapshot_not_persisted");
   const tracked={...op,journalId:entry.id};
   applied.push(tracked);
   if(op.type==="delete")await adapter.remove(op.path);else await adapter.write(op.path,op.content);
   journal.markApplied(entry.id);
   results.push({path:op.path,type:op.type,status:"applied"});
  }
 }catch(cause){
  if(applied.length===0)throw cause;
  const rollbackErrors=[];
  for(const op of applied.slice().reverse()){
   try{
    const current=await adapter.read(op.path);
    // Roll back only if the target still matches our attempted mutation.
    // Never overwrite/delete unrelated concurrent changes during recovery.
    if(op.original===null){
     if(current===op.proposed)await adapter.remove(op.path);
     else if(current!==null&&current!==undefined)throw new Error("rollback_create_drift");
    }else if(current===op.proposed)await adapter.write(op.path,op.original);
    else if(current!==op.original)throw new Error("rollback_update_drift");
    if(op.journalId)journal.markRolledBack(op.journalId);
   }catch(error){
    rollbackErrors.push({path:op.path,error:String(error?.message||error)});
    try{if(op.journalId)journal.markRollbackFailed(op.journalId);}catch(journalError){rollbackErrors.push({path:op.path,error:"journal_status_update_failed: "+String(journalError?.message||journalError)});}
   }
  }
  const failure=new Error(rollbackErrors.length?"patch_failed_rollback_incomplete":"patch_failed_rolled_back");
  failure.cause=cause;failure.rollbackErrors=rollbackErrors;failure.appliedBeforeFailure=applied.map(x=>x.path);
  throw failure;
 }
 return {status:"applied",results};
}
export function getPatchApplyLimits(){return {maxOperations:MAX_OPS,maxContentCharacters:MAX_TEXT};}
