import {createNodeAgentHost} from "./node-agent-host.js";
import {planWithLocalModel} from "./local-planner.js";
import {executeScheduledPlan} from "./scheduled-executor.js";
import {runWithRepair} from "./autonomous-repair.js";
import {createSafeStepExecutor} from "./safe-step-executor.js";
import {createLocalCodeProposer} from "./local-code-proposer.js";
/** Integrates local planning, model-proposed file edits, approval, verification, and repair. */
export function createNodeAutonomousSession(workspaceRoot,{runtime,approval,stepExecutor,repairPlanner,commandLimits={}}={}){
 if(!runtime||typeof runtime.generate!=="function")throw new TypeError("local runtime required");
 if(typeof approval!=="function")throw new TypeError("approval callback required");
 const host=createNodeAgentHost(workspaceRoot,{approval,commandLimits});
 const localProposer=createLocalCodeProposer({runtime,workspace:host.workspace.workspace});
 const executeStep=stepExecutor||createSafeStepExecutor({
  workspace:host.workspace,
  proposeChanges:localProposer,
  approval:request=>host.workspace.approve(request)
 });
 async function executeStepChecked(args){\n  const result=await executeStep({...args,host,networkAllowed:false});\n  if(result?.status==="denied")throw new Error("Step approval denied");\n  if(result?.status==="no_changes")throw new Error("No file changes proposed for step");\n  return result;\n }\n async function plan(task,context={}){return planWithLocalModel(runtime,task,context);}
 async function run(task,context={}){
  const planResult=await plan(task,context);
  const execution=await executeScheduledPlan(planResult,async step=>{
   const result=await executeStep({task,context,plan:planResult,step,host,networkAllowed:false});
   if(result?.status==="denied")throw new Error("Step approval denied");
   if(result?.status==="no_changes")throw new Error("No file changes proposed for step");
   return result;
  });
  return {task,plan:planResult,execution,completed:execution.status==="completed",networkAllowed:false};
 }
 async function runAndVerify(task,profile,context={}){
  const work=await run(task,context);
  if(!work.completed)return {...work,verification:null,completed:false};
  const verification=await host.verifyProject(profile);
  return {...work,verification,completed:verification.passed===true};
 }
 async function repair(task,initialPlan,context={}){
  if(typeof repairPlanner!=="function")throw new Error("repairPlanner_not_configured");
  return runWithRepair({task,initialPlan,context,executeStep:executeStepChecked,replan:args=>repairPlanner({...args,runtime,networkAllowed:false})});
 }
 return Object.freeze({host,plan,run,runAndVerify,verify:host.verifyProject,repair,runtime,executeStep});
}
