import { validateWorkspacePath } from "./workspace-manager.js";
const MAX_OPS=25, MAX_TEXT=20000;
export async function applyFileOperations(adapter, operations, approved=false, opts={}){
 if(!adapter||typeof adapter.read!=="function")throw new TypeError("adapter read required");
 if(!Array.isArray(operations)||operations.length>MAX_OPS)throw new RangeError("invalid operations");
 if(!approved)throw new Error("approval_required");
 const root=opts.root||"workspace", prepared=[], seen=new Set();
 // Preflight every operation before the first mutation.
 for(const op of operations){
  if(!op||!["create","update","delete"].includes(op.type))throw new TypeError("invalid operation type");
  const check=validateWorkspacePath(op.path,{root});if(!check.ok)throw new Error(check.reason);
  const path=check.path;if(seen.has(path))throw new Error("duplicate_operation_path");seen.add(path);
  const current=await adapter.read(path);
  if(op.type==="create"){
   if(current!==null&&current!==undefined)throw new Error("create_target_exists");
   if(typeof adapter.write!=="function")throw new Error("write_not_supported");
   const content=String(op.content??"");if(content.length>MAX_TEXT)throw new RangeError("content too large");
   prepared.push({type:op.type,path,content});
  }else if(op.type==="update"){
   if(current===null||current===undefined)throw new Error("update_target_missing");
   if(typeof op.expectedContent!=="string"||current!==op.expectedContent)throw new Error("stale_content_conflict");
   if(typeof adapter.write!=="function")throw new Error("write_not_supported");
   const content=String(op.content??"");if(content.length>MAX_TEXT)throw new RangeError("content too large");
   prepared.push({type:op.type,path,content});
  }else{
   if(current===null||current===undefined)throw new Error("delete_target_missing");
   if(typeof op.expectedContent!=="string"||current!==op.expectedContent)throw new Error("stale_content_conflict");
   if(typeof adapter.remove!=="function")throw new Error("remove_not_supported");
   prepared.push({type:op.type,path});
  }
 }
 const results=[];
 for(const op of prepared){
  if(op.type==="delete")await adapter.remove(op.path);else await adapter.write(op.path,op.content);
  results.push({path:op.path,type:op.type,status:"applied"});
 }
 return {status:"applied",results};
}
export function getPatchApplyLimits(){return {maxOperations:MAX_OPS,maxContentCharacters:MAX_TEXT};}
