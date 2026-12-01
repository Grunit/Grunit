const RESUMABLE=new Set(["queued","planning","working","testing","blocked"]);
/** Restore snapshots as reviewable resume candidates; never auto-run on load. */
export function listRecoveryCandidates(sessionStore){
 if(!sessionStore||typeof sessionStore.list!=="function"||typeof sessionStore.get!=="function")throw new TypeError("Session store required");
 return sessionStore.list().filter(s=>RESUMABLE.has(s.state)).map(meta=>{
  const snapshot=sessionStore.get(meta.id);
  return {id:meta.id,task:meta.task,state:meta.state,actions:meta.actions||0,retries:meta.retries||0,snapshot,requiresApproval:true,autoResume:false};
 });
}
export function prepareResume(candidate,{approved=false}={}){
 if(!candidate||!candidate.snapshot)throw new TypeError("Recovery candidate required");
 if(approved!==true) return {status:"approval_required",candidateId:candidate.id,autoResume:false};
 return {status:"ready",candidateId:candidate.id,task:candidate.task,state:candidate.state,history:Array.isArray(candidate.snapshot.history)?candidate.snapshot.history.slice(-80):[],autoResume:false,requiresHostExecutor:true};
}
export {RESUMABLE};
