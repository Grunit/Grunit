import {createNodeWorkspaceHost} from "./node-workspace-host.js";
import {createWorkspaceManager} from "./workspace-manager.js";
import {applyFileOperations} from "./patch-apply.js";
import {recoverPendingOperations} from "./recovery-runner.js";
import fs from "node:fs";
import path from "node:path";
import {createRecoveryJournal} from "./recovery-journal.js";
/** Local filesystem composition. Approval is required for all write/delete operations. */
export function createNodeAgentWorkspace(root,{workspaceOptions={},patchOptions={},approval}={}){
 const host=createNodeWorkspaceHost(root),workspace=createWorkspaceManager(host,workspaceOptions);
 const journal=patchOptions.journal||createRecoveryJournal(createFileJournalStorage(root));
 const safePatchOptions={...patchOptions,journal};
 async function applyOperations(operations,{approved=false}={}){
  if(approved!==true)throw new Error("approval_required");
  return applyFileOperations(host,operations,true,safePatchOptions);
 }
 async function write(filePath,content,{approved=false}={}){
  if(approved!==true)throw new Error("approval_required");
  const value=String(content),current=await workspace.read(filePath);
  const operation=current===null||current===undefined
   ?{type:"create",path:filePath,content:value}
   :{type:"update",path:filePath,expectedContent:current,content:value};
  await applyOperations([operation],{approved:true});
  return {path:filePath,characters:value.length};
 }
 async function remove(filePath,{approved=false}={}){
  if(approved!==true)throw new Error("approval_required");
  const current=await workspace.read(filePath);
  if(current===null||current===undefined)throw new Error("delete_target_missing");
  await applyOperations([{type:"delete",path:filePath,expectedContent:current}],{approved:true});
  return {path:filePath,removed:true};
 }
 async function recover({approved=false}={}){
  if(approved!==true)return recoverPendingOperations(host,journal,{approved:false});
  return recoverPendingOperations(host,journal,{approved:true});
 }
 async function approve(request){if(typeof approval!=="function")return false;return (await approval(request))===true;}
 return {workspace,host,applyOperations,write,remove,recover,approve,journal};
}
function createFileJournalStorage(root){
 const directory=path.join(path.resolve(root),".nexus");
 const file=path.join(directory,"recovery-journal.json");
 function ensure(){
  fs.mkdirSync(directory,{recursive:true});
  const stat=fs.lstatSync(directory);
  if(!stat.isDirectory()||stat.isSymbolicLink())throw new Error("recovery_storage_directory_unsafe");
 }
 return {
  getItem(key){
   if(key!=="nexus.recovery.journal.v1")return null;
   ensure();
   try{return fs.readFileSync(file,"utf8");}catch(error){if(error.code==="ENOENT")return null;throw error;}
  },
  setItem(key,value){
   if(key!=="nexus.recovery.journal.v1")throw new Error("recovery_storage_key_invalid");
   if(typeof value!=="string"||value.length>100000)throw new RangeError("recovery_storage_size_limit");
   ensure();
   const temporary=file+".tmp";
   const fd=fs.openSync(temporary,"w",0o600);
   try{fs.writeFileSync(fd,value,{encoding:"utf8"});fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
   fs.renameSync(temporary,file);
  }
 };
}
