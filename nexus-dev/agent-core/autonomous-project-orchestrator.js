/** Runs the bounded inspect -> local-plan -> approved-create -> verified-build workflow.
 * This controller has no filesystem, shell, or network access; all capabilities are injected.
 */
const MAX_TASK=8000;
function stage(name,status,details={}){return Object.freeze({name,status,...details});}
export async function runAutonomousProjectWorkflow({task,inspect,plan,create,verify,profile}={}){
 if(typeof task!=="string"||!task.trim()||task.length>MAX_TASK)throw new TypeError("A bounded project task is required");
 for(const [name,fn] of Object.entries({inspect,plan,create,verify}))if(typeof fn!=="function")throw new TypeError(name+" handler required");
 if(typeof profile!=="string"||!profile.trim())throw new TypeError("verification profile required");
 const stages=[];
 let projectContext,planning,creation,verification;
 try{
  projectContext=await inspect();
  stages.push(stage("inspect","completed",{contextCharacters:JSON.stringify(projectContext??{}).length}));
  planning=await plan(task,projectContext);
  if(!planning||planning.networkAllowed!==false||planning.requiresApproval!==true||!planning.project||!Array.isArray(planning.steps))
   throw new Error("Local planner result failed workflow contract");
  stages.push(stage("plan","completed",{stepCount:planning.steps.length,source:planning.source||"unknown"}));
  creation=await create(planning.project);
  if(creation?.status!=="applied"){
   stages.push(stage("create",creation?.status||"failed"));
   return Object.freeze({status:creation?.status==="denied"?"denied":"blocked",completed:false,stages:Object.freeze(stages),projectContext,planning,creation,verification:null,networkAllowed:false});
  }
  stages.push(stage("create","completed",{fileCount:creation.manifest?.length??creation.result?.applied?.length??null}));
  verification=await verify(profile);
  stages.push(stage("verify",verification?.passed===true?"passed":"failed",{profile,exitCode:verification?.exitCode??null}));
  return Object.freeze({status:verification?.passed===true?"completed":"verification_failed",completed:verification?.passed===true,stages:Object.freeze(stages),projectContext,planning,creation,verification,networkAllowed:false});
 }catch(error){
  stages.push(stage(stages.length===0?"inspect":stages.length===1?"plan":stages.length===2?"create":"verify","failed",{error:String(error?.message||error).slice(0,500)}));
  return Object.freeze({status:"failed",completed:false,stages:Object.freeze(stages),projectContext,planning,creation,verification,networkAllowed:false});
 }
}
