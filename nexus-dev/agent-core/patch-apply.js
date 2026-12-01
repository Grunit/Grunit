import { validateWorkspacePath } from "./workspace-manager.js";
const MAX_OPS=25, MAX_TEXT=20000;
export async function applyFileOperations(adapter, operations, approved=false, opts={}){
 if(!adapter||typeof adapter.read!=="function")throw new TypeError("adapter read required");
 if(!Array.isArray(operations)||operations.length>MAX_OPS)throw new RangeError("invalid operations");
 if(!approved)throw new Error("approval_required");
 const root=opts.root||"workspace", prepared=[], seen=new Set();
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
   prepared.push({type:op.type,path,content,original:null});
  }else if(op.type==="update"){
   if(current===null||current===undefined)throw new Error("update_target_missing");
   if(typeof op.expectedContent!=="string"||current!==op.expectedContent)throw new Error("stale_content_conflict");
   if(typeof adapter.write!=="function")throw new Error("write_not_supported");
   const content=String(op.content??"");if(content.length>MAX_TEXT)throw new RangeError("content too large");
   prepared.push({type:op.type,path,content,original:current});
  }else{
   if(current===null||current===undefined)throw new Error("delete_target_missing");
   if(typeof op.expectedContent!=="string"||current!==op.expectedContent)throw new Error("stale_content_conflict");
   if(typeof adapter.remove!=="function")throw new Error("remove_not_supported");
   if(typeof adapter.write!=="function")throw new Error("rollback_write_not_supported");
   prepared.push({type:op.type,path,original:current});
  }
 }
 const applied=[], results=[];
 try{
  for(const op of prepared){
   // Recheck immediately before mutation to reduce preflight TOCTOU risk.
   const latest=await adapter.read(op.path);
   if(op.type==="create"){if(latest!==null&&latest!==undefined)throw new Error("concurrent_create_conflict");}
   else if(latest!==op.original)throw new Error("concurrent_content_conflict");
   applied.push(op);
   if(op.type==="delete")await adapter.remove(op.path);else await adapter.write(op.path,op.content);
   results.push({path:op.path,type:op.type,status:"applied"});
  }
 }catch(cause){
  const rollbackErrors=[];
  for(const op of applied.slice().reverse()){
   try{
    if(op.original===null){const current=await adapter.read(op.path);if(current!==null&&current!==undefined)await adapter.remove(op.path);}
    else await adapter.write(op.path,op.original);
   }catch(error){rollbackErrors.push({path:op.path,error:String(error?.message||error)});}
  }
  const failure=new Error(rollbackErrors.length?"patch_failed_rollback_incomplete":"patch_failed_rolled_back");
  failure.cause=cause;failure.rollbackErrors=rollbackErrors;failure.appliedBeforeFailure=applied.map(x=>x.path);
  throw failure;
 }
 return {status:"applied",results};
}
export function getPatchApplyLimits(){return {maxOperations:MAX_OPS,maxContentCharacters:MAX_TEXT};}
