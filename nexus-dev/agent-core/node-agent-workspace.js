import {createNodeWorkspaceHost} from "./node-workspace-host.js";
import {createWorkspaceManager} from "./workspace-manager.js";
import {applyFileOperations} from "./patch-apply.js";
import {recoverPendingOperations} from "./recovery-runner.js";
import fs from "node:fs";
import path from "node:path";
import {randomUUID} from "node:crypto";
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
 const base=path.resolve(root);
 const directory=path.join(base,".nexus");
 const file=path.join(directory,"recovery-journal.json");
 function assertRegularOrMissing(target,label){
  try{
   const stat=fs.lstatSync(target);
   if(stat.isSymbolicLink()||!stat.isFile())throw new Error(label+"_unsafe");
  }catch(error){if(error.code!=="ENOENT")throw error;}
 }
 function ensure(){
  fs.mkdirSync(base,{recursive:true});
  const rootStat=fs.lstatSync(base);
  if(!rootStat.isDirectory()||rootStat.isSymbolicLink()||fs.realpathSync(base)!==base)throw new Error("recovery_storage_root_unsafe");
  try{
   const stat=fs.lstatSync(directory);
   if(!stat.isDirectory()||stat.isSymbolicLink())throw new Error("recovery_storage_directory_unsafe");
  }catch(error){
   if(error.code!=="ENOENT")throw error;
   fs.mkdirSync(directory,{mode:0o700});
  }
  fs.chmodSync(directory,0o700);
  assertRegularOrMissing(file,"recovery_storage_file");
 }
 return {
  getItem(key){
   if(key!=="nexus.recovery.journal.v1")return null;
   ensure();
   let fd;
   try{
    const noFollow=fs.constants.O_NOFOLLOW||0;
    fd=fs.openSync(file,fs.constants.O_RDONLY|noFollow);
    const stat=fs.fstatSync(fd);
    if(!stat.isFile())throw new Error("recovery_storage_file_unsafe");
    return fs.readFileSync(fd,"utf8");
   }catch(error){if(error.code==="ENOENT")return null;throw error;}
   finally{if(fd!==undefined)fs.closeSync(fd);}
  },
  setItem(key,value){
   if(key!=="nexus.recovery.journal.v1")throw new Error("recovery_storage_key_invalid");
   if(typeof value!=="string"||value.length>100000)throw new RangeError("recovery_storage_size_limit");
   ensure();
   const temporary=file+"."+randomUUID()+".tmp";
   let fd;
   try{
    fd=fs.openSync(temporary,"wx",0o600);
    fs.writeFileSync(fd,value,{encoding:"utf8"});
    fs.fsyncSync(fd);
    fs.closeSync(fd);fd=undefined;
    assertRegularOrMissing(file,"recovery_storage_file");
    fs.renameSync(temporary,file);
    const dirFd=fs.openSync(directory,fs.constants.O_RDONLY);
    try{fs.fsyncSync(dirFd);}finally{fs.closeSync(dirFd);}
   }finally{
    if(fd!==undefined)fs.closeSync(fd);
    try{fs.unlinkSync(temporary);}catch(error){if(error.code!=="ENOENT")throw error;}
   }
  }
 };
}
