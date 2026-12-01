import {createNodeWorkspaceHost} from "./node-workspace-host.js";
import {createWorkspaceManager} from "./workspace-manager.js";
import {applyFileOperations} from "./patch-apply.js";
/** Local filesystem composition. Approval is required for all write/delete operations. */
export function createNodeAgentWorkspace(root,{workspaceOptions={},patchOptions={},approval}={}){
 const host=createNodeWorkspaceHost(root),workspace=createWorkspaceManager(host,workspaceOptions);
 async function applyOperations(operations,{approved=false}={}){
  if(approved!==true)throw new Error("approval_required");
  return applyFileOperations(host,operations,true,patchOptions);
 }
 async function write(path,content,{approved=false}={}){
  if(approved!==true)throw new Error("approval_required");
  return workspace.write(path,content,true);
 }
 async function remove(path,{approved=false}={}){
  if(approved!==true)throw new Error("approval_required");
  return workspace.remove(path,true);
 }
 async function approve(request){if(typeof approval!=="function")return false;return (await approval(request))===true;}
 return {workspace,host,applyOperations,write,remove,approve};
}
