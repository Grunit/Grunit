import { validateWorkspacePath } from "./workspace-manager.js";
const MAX_OPS=25, MAX_TEXT=20000;
export async function applyFileOperations(adapter, operations, approved=false, opts={}){
 if(!adapter||typeof adapter.read!=="function")throw new TypeError("adapter read required");
 if(!Array.isArray(operations)||operations.length>MAX_OPS)throw new RangeError("invalid operations");
 if(!approved)throw new Error("approval_required");
 const root=opts.root||"workspace", results=[];
 for(const op of operations){
  if(!op||!["create","update","delete"].includes(op.type))throw new TypeError("invalid operation type");
  const pathCheck=validateWorkspacePath(op.path,{root});if(!pathCheck.ok)throw new Error(pathCheck.reason);
  const path=pathCheck.path, current=await adapter.read(path);
  if(op.type==="create"){
   if(current!==null&&current!==undefined)throw new Error("create_target_exists");
   if(typeof adapter.write!=="function")throw new Error("write_not_supported");
   const content=String(op.content??"");if(content.length>MAX_TEXT)throw new RangeError("content too large");
   await adapter.write(path,content);results.push({path,type:op.type,status:"applied"});
  } else if(op.type==="update"){
   if(current===null||current===undefined)throw new Error("update_target_missing");
   if(typeof op.expectedContent!=="string"||current!==op.expectedContent)throw new Error("stale_content_conflict");
   if(typeof adapter.write!=="function")throw new Error("write_not_supported");
   const content=String(op.content??"");if(content.length>MAX_TEXT)throw new RangeError("content too large");
   await adapter.write(path,content);results.push({path,type:op.type,status:"applied"});
  } else {
   if(current===null||current===undefined)throw new Error("delete_target_missing");
   if(typeof op.expectedContent!=="string"||current!==op.expectedContent)throw new Error("stale_content_conflict");
   if(typeof adapter.remove!=="function")throw new Error("remove_not_supported");
   await adapter.remove(path);results.push({path,type:op.type,status:"applied"});
  }
 }
 return {status:"applied",results};
}
export function getPatchApplyLimits(){return {maxOperations:MAX_OPS,maxContentCharacters:MAX_TEXT};}
