import {createNodeAgentHost} from "./node-agent-host.js";
import {planWithLocalModel} from "./local-planner.js";
import {executeScheduledPlan} from "./scheduled-executor.js";
import {runWithRepair} from "./autonomous-repair.js";
import {createSafeStepExecutor} from "./safe-step-executor.js";
import {createLocalCodeProposer} from "./local-code-proposer.js";
/** Integrates local planning, model-proposed file edits, approval, verification, and repair. */
export function createNodeAutonomousSession(workspaceRoot,{runtime,approval,stepExecutor,repairPlanner,commandLimits={},solutionLibrary,errorIndex,projectId=""}={}){
 if(!runtime||typeof runtime.generate!=="function")throw new TypeError("local runtime required");
 if(typeof approval!=="function")throw new TypeError("approval callback required");
 const host=createNodeAgentHost(workspaceRoot,{approval,commandLimits});
 const localProposer=createLocalCodeProposer({runtime,workspace:host.workspace.workspace});
 const executeStep=stepExecutor||createSafeStepExecutor({
  workspace:host.workspace,
  proposeChanges:localProposer,
  approval:request=>host.workspace.approve(request)
 });
 async function executeStepChecked(args){
  const result=await executeStep({...args,host,networkAllowed:false});
  if(result?.status==="blocked")throw new Error("Step quality gate blocked proposed changes");
  if(result?.status==="denied")throw new Error("Step approval denied");
  if(result?.status==="no_changes")throw new Error("No file changes proposed for step");
  return result;
 }
 async function plan(task,context={}){return planWithLocalModel(runtime,task,context);}
 async function run(task,context={}){
  const verifiedSolutions=solutionLibrary&&typeof solutionLibrary.search==="function"
   ?await solutionLibrary.search(String(task||""),{projectId,limit:8}):[];
  const enrichedContext={...(context&&typeof context==="object"?context:{}),verifiedSolutions};
  const planResult=await plan(task,enrichedContext);
  const execution=await executeScheduledPlan(planResult,step=>executeStepChecked({task,context:enrichedContext,plan:planResult,step}));
  let diagnostics=null;
  if(execution.status==="failed"&&errorIndex&&typeof errorIndex.record==="function"){
   diagnostics=[];
   for(const failure of execution.errors||[]){
    try{diagnostics.push(await errorIndex.record(failure.error,{projectId,task}));}
    catch(error){diagnostics.push({status:"not_recorded",reason:String(error?.message||error).slice(0,200)});}
   }
  }
  return {task,plan:planResult,execution,completed:execution.status==="completed",verifiedSolutions,diagnostics,networkAllowed:false};
 }
 async function runAndVerify(task,profile,context={},lesson){
  const work=await run(task,context);
  if(!work.completed)return {...work,verification:null,learning:null,completed:false};
  const verification=await host.verifyProject(profile);
  let learning=null;
  if(verification.passed===true&&lesson&&solutionLibrary&&typeof solutionLibrary.record==="function"){
   try{learning=await solutionLibrary.record({...lesson,projectId:lesson.projectId||projectId,verification,evidence:lesson.evidence||[]});}
   catch(error){learning={status:"not_saved",reason:String(error?.message||error).slice(0,300)};}
  }
  return {...work,verification,learning,completed:verification.passed===true};
 }
 async function repair(task,initialPlan,context={}){
  if(typeof repairPlanner!=="function")throw new Error("repairPlanner_not_configured");
  return runWithRepair({task,initialPlan,context,executeStep:executeStepChecked,replan:args=>repairPlanner({...args,runtime,networkAllowed:false})});
 }
 return Object.freeze({host,plan,run,runAndVerify,verify:host.verifyProject,repair,runtime,executeStep});
}
