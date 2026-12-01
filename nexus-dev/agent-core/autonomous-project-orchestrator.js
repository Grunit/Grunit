/** Runs a bounded inspect -> local-plan -> approved-create -> verified-build workflow.
 * This controller has no filesystem, shell, or network access; all capabilities are injected.
 */
const MAX_TASK=8000;
function stage(name,status,details={}){return Object.freeze({name,status,...details});}
function boundedObject(value,maxBytes=50000){
 if(!value||typeof value!=="object"||Array.isArray(value))return false;
 try{return JSON.stringify(value).length<=maxBytes;}catch{return false;}
}
function validSavedPlan(planning){
 if(!boundedObject(planning)||planning.networkAllowed!==false||planning.requiresApproval!==true||
  !boundedObject(planning.project,20000)||!Array.isArray(planning.steps)||planning.steps.length>100)return false;
 const ids=new Set();
 for(const step of planning.steps){
  if(!boundedObject(step,2000)||typeof step.id!=="string"||! /^[a-zA-Z0-9_-]{1,80}$/.test(step.id)||ids.has(step.id))return false;
  ids.add(step.id);
 }
 return true;
}
function validResume(snapshot,task,profile){
 if(!snapshot||snapshot.task!==task||snapshot.profile!==profile||!["inspected","planned","created"].includes(snapshot.phase))
  throw new Error("Workflow checkpoint is not resumable; manual review may be required");
 if(snapshot.phase==="inspected"&&!boundedObject(snapshot.projectContext,100000))
  throw new Error("Saved project context failed resume validation");
 if(snapshot.phase!=="inspected"&&!validSavedPlan(snapshot.planning))
  throw new Error("Saved local plan failed resume validation");
 if(snapshot.phase==="created"&&(!boundedObject(snapshot.creation,10000)||snapshot.creation.status!=="applied"))
  throw new Error("Saved project creation failed resume validation");
 return true;
}
export async function runAutonomousProjectWorkflow({task,inspect,plan,create,verify,profile,workflowId="workflow",checkpointStore=null,resumeSnapshot=null,resumeApproved=false}={}){
 if(typeof task!=="string"||!task.trim()||task.length>MAX_TASK)throw new TypeError("A bounded project task is required");
 for(const [name,fn] of Object.entries({inspect,plan,create,verify}))if(typeof fn!=="function")throw new TypeError(name+" handler required");
 if(typeof profile!=="string"||!profile.trim()||profile.length>80)throw new TypeError("verification profile required");
 if(checkpointStore&&typeof checkpointStore.save!=="function")throw new TypeError("Invalid workflow checkpoint store");
 if(resumeSnapshot&&resumeApproved!==true)throw new Error("Explicit approval is required to resume a workflow");
 if(resumeSnapshot)validResume(resumeSnapshot,task,profile);
 const stages=[];
 let projectContext=resumeSnapshot?.projectContext,planning=resumeSnapshot?.planning,creation=resumeSnapshot?.creation,verification;
 let phase=resumeSnapshot?.phase||"new";
 const save=async(nextPhase,error=null)=>{
  phase=nextPhase;
  if(checkpointStore)checkpointStore.save({id:workflowId,task,profile,phase,updatedAt:Date.now(),
   projectContext:phase==="inspected"?projectContext:undefined,
   planning:planning||undefined,
   creation:creation?{status:creation.status,projectName:creation.projectName,platform:creation.platform,manifest:creation.manifest}:undefined,
   error:error?String(error).slice(0,500):undefined});
 };
 try{
  if(phase==="new"){
   projectContext=await inspect();
   stages.push(stage("inspect","completed",{contextCharacters:JSON.stringify(projectContext??{}).length}));
   await save("inspected");
  }
  if(phase==="inspected"){
   planning=await plan(task,projectContext);
   if(!planning||planning.networkAllowed!==false||planning.requiresApproval!==true||!planning.project||!Array.isArray(planning.steps))
    throw new Error("Local planner result failed workflow contract");
   stages.push(stage("plan","completed",{stepCount:planning.steps.length,source:planning.source||"unknown"}));
   await save("planned");
  }
  if(phase==="planned"){
   await save("creating");
   creation=await create(planning.project);
   if(creation?.status!=="applied"){
    stages.push(stage("create",creation?.status||"failed"));
    const terminal=creation?.status==="denied"?"denied":"blocked";
    await save(terminal);
    return Object.freeze({status:terminal,completed:false,stages:Object.freeze(stages),projectContext,planning,creation,verification:null,workflowId,networkAllowed:false});
   }
   stages.push(stage("create","completed",{fileCount:creation.manifest?.length??creation.result?.applied?.length??null}));
   await save("created");
  }
  if(phase==="created"){
   verification=await verify(profile);
   const evidenceValid=boundedObject(verification,10000)&&typeof verification.passed==="boolean"&&
    (verification.exitCode===undefined||Number.isInteger(verification.exitCode))&&
    (verification.passed!==true||verification.exitCode===undefined||verification.exitCode===0);
   const verified=evidenceValid&&verification.passed===true;
   stages.push(stage("verify",verified?"passed":"failed",{profile,exitCode:verification?.exitCode??null,evidenceValid}));
   await save(verified?"completed":"failed",verified?null:"Project verification failed or returned invalid evidence");
   return Object.freeze({status:verified?"completed":"verification_failed",completed:verified,stages:Object.freeze(stages),projectContext,planning,creation,verification,workflowId,networkAllowed:false});
  }
  throw new Error("Workflow is not in a runnable phase: "+phase);
 }catch(error){
  stages.push(stage(phase==="new"?"inspect":phase==="inspected"?"plan":phase==="planned"||phase==="creating"?"create":"verify","failed",{error:String(error?.message||error).slice(0,500)}));
  if(phase!=="creating")await save("failed",error?.message||error);
  return Object.freeze({status:phase==="creating"?"manual_review_required":"failed",completed:false,stages:Object.freeze(stages),projectContext,planning,creation,verification,workflowId,networkAllowed:false});
 }
}
export {validResume};
