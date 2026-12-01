import {planWithLocalModel} from "./local-planner.js";
import {executeScheduledPlan} from "./scheduled-executor.js";
/** End-to-end bounded task orchestration: context -> local plan -> serial DAG execution. */
export async function runAutonomousTask({task,runtime,projectContext={},executeStep}={}){
 if(typeof executeStep!=="function")throw new TypeError("executeStep host adapter required");
 const plan=await planWithLocalModel(runtime,task,projectContext);
 const execution=await executeScheduledPlan(plan,async step=>executeStep({task,projectContext,plan,step,networkAllowed:false}));
 return {task:String(task),plan,execution,networkAllowed:false,completed:execution.status==="completed"};
}
