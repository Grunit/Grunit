import {createNodeAgentHost} from "./node-agent-host.js";
import {planWithLocalModel} from "./local-planner.js";
import {executeScheduledPlan} from "./scheduled-executor.js";
import {runWithRepair} from "./autonomous-repair.js";
/** Integrates local planning, approval-gated execution, verification, and bounded repair. */
export function createNodeAutonomousSession(workspaceRoot,{runtime,approval,stepExecutor,repairPlanner,commandLimits={}}={}){
 if(!runtime||typeof runtime.generate!=="function")throw new TypeError("local runtime required");
 if(typeof stepExecutor!=="function")throw new TypeError("stepExecutor adapter required");
 const host=createNodeAgentHost(workspaceRoot,{approval,commandLimits});
 async function plan(task,context={}){return planWithLocalModel(runtime,task,context);}
 async function run(task,context={}){
  const planResult=await plan(task,context);
  const execution=await executeScheduledPlan(planResult,step=>stepExecutor({task,context,plan:planResult,step,host,networkAllowed:false}));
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
  return runWithRepair({task,initialPlan,context,executeStep:args=>stepExecutor({...args,host,networkAllowed:false}),replan:args=>repairPlanner({...args,runtime,networkAllowed:false})});
 }
 return Object.freeze({host,plan,run,runAndVerify,verify:host.verifyProject,repair,runtime});
}
