import {validateWorkspacePath} from "./workspace-manager.js";

/**
 * Reconcile interrupted journal entries.
 * Dry-run is read-only. File and journal changes require explicit approval.
 * Recovery is conservative: only the exact proposed snapshot may be replaced.
 */
export async function recoverPendingOperations(adapter,journal,{approved=false,root="workspace"}={}){
 if(!adapter||typeof adapter.read!=="function")throw new TypeError("adapter read required");
 if(!journal||typeof journal.pending!=="function"||typeof journal.markRolledBack!=="function"||typeof journal.markRollbackFailed!=="function")
  throw new TypeError("recovery journal required");
 const pending=journal.pending(),results=[];
 for(const entry of pending){
  const check=validateWorkspacePath(entry.path,{root});
  if(!check.ok){results.push({id:entry.id,path:entry.path,status:"unsafe_path"});continue;}
  try{
   const current=await adapter.read(check.path);
   if(current===entry.original){
    if(approved)journal.markRolledBack(entry.id);
    results.push({id:entry.id,path:entry.path,status:approved?"already_restored":"would_mark_rolled_back"});
    continue;
   }
   if(current!==entry.proposed){
    if(approved)journal.markRollbackFailed(entry.id);
    results.push({id:entry.id,path:entry.path,status:"conflict"});
    continue;
   }
   const action=entry.original===null?"remove":"write";
   if(!approved){results.push({id:entry.id,path:entry.path,status:"would_restore",action});continue;}
   if(entry.original===null){
    if(typeof adapter.remove!=="function")throw new Error("recovery_remove_not_supported");
    await adapter.remove(check.path);
   }else{
    if(typeof adapter.write!=="function")throw new Error("recovery_write_not_supported");
    await adapter.write(check.path,entry.original);
   }
   const verified=await adapter.read(check.path);
   if(verified!==entry.original)throw new Error("recovery_verification_failed");
   journal.markRolledBack(entry.id);
   results.push({id:entry.id,path:entry.path,status:"restored",action});
  }catch(error){
   if(approved){
    try{journal.markRollbackFailed(entry.id);}catch(statusError){
     results.push({id:entry.id,path:entry.path,status:"journal_status_update_failed",error:String(statusError?.message||statusError)});
     continue;
    }
   }
   results.push({id:entry.id,path:entry.path,status:"failed",error:String(error?.message||error)});
  }
 }
 return {status:approved?"completed":"approval_required",dryRun:!approved,results};
}
