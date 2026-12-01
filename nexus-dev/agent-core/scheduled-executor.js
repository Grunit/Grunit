import { createPlanScheduler } from "./plan-scheduler.js";

/** Executes independent plan steps in stable order, respecting dependencies.
 * Executor is host-injected; this module never runs commands or edits files.
 */
export async function executeScheduledPlan(plan, executor) {
 if(typeof executor!=="function") throw new TypeError("executor required");
 const scheduler=createPlanScheduler(plan);
 const results=[], errors=[];
 while(true){
  const ready=scheduler.ready();
  if(!ready.length) break;
  // Stable serial execution makes this predictable and avoids implicit parallelism.
  const step=ready[0];
  scheduler.start(step.id);
  try{
   const result=await executor({id:step.id,title:step.title,dependencies:scheduler.dependencies(step.id)});
   scheduler.complete(step.id,result??null);
   results.push({id:step.id,status:"done",result:result??null});
  }catch(error){
   scheduler.fail(step.id,String(error?.message||error));
   errors.push({id:step.id,error:String(error?.message||error).slice(0,1000)});
   break;
  }
 }
 return {status:scheduler.summary().complete?"completed":errors.length?"failed":"blocked",summary:scheduler.summary(),results,errors};
}
