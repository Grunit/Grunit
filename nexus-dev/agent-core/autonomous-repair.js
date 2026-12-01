import {validatePlan} from "./pipeline-contract.js";
import {executeScheduledPlan} from "./scheduled-executor.js";
import {createRepairProgressTracker} from "./repair-progress-tracker.js";
const MAX_REPAIRS=2;
export async function runWithRepair({task,initialPlan,executeStep,replan,maxRepairs=1,context={}}={}){
 if(typeof executeStep!=="function"||typeof replan!=="function")throw new TypeError("executeStep and replan callbacks required");
 const cap=Math.max(0,Math.min(MAX_REPAIRS,Number.isInteger(maxRepairs)?maxRepairs:1));
 let plan=validatePlan(initialPlan),history=[];const progressTracker=createRepairProgressTracker();
 for(let attempt=0;attempt<=cap;attempt++){
  const execution=await executeScheduledPlan(plan,async step=>executeStep({task,context,plan,step,attempt,networkAllowed:false}));
  const progress=progressTracker.recordExecution(attempt,execution);history.push({attempt,plan,execution,progress});
  if(execution.status==="completed")return {status:"completed",attempts:attempt,plan,execution,history,networkAllowed:false};
  if(attempt===cap)return {status:"failed",attempts:attempt,plan,execution,history,networkAllowed:false};
  const next=await replan({task,context,previousPlan:plan,execution,progress,attempt:attempt+1,networkAllowed:false});
  if(!next)return {status:"blocked",attempts:attempt+1,plan,execution,history,error:"Repair planner returned no plan",networkAllowed:false};
  plan=validatePlan(next);
 }
 return {status:"failed",attempts:cap,history,networkAllowed:false};
}
export {MAX_REPAIRS};
