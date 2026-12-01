import { createPlanScheduler } from "./plan-scheduler.js";

/** Executes plan steps serially, passing bounded prior results and full step metadata.
 * Executor is host-injected; this module never runs commands or edits files.
 */
const MAX_RESULT_CHARS=4000;
function summarizeResult(value){
 let raw;
 try{raw=JSON.stringify(value);}catch{raw=String(value);}
 if(typeof raw!=="string")raw=String(value);
 return raw.slice(0,MAX_RESULT_CHARS);
}
export async function executeScheduledPlan(plan, executor) {
 if(typeof executor!=="function") throw new TypeError("executor required");
 const scheduler=createPlanScheduler(plan);
 const results=[], errors=[], completedResults={};
 const stepsById=new Map((plan.steps||[]).map((step,i)=>[String(step?.id||"step-"+(i+1)),step]));
 while(true){
  const ready=scheduler.ready();
  if(!ready.length) break;
  const stepState=ready[0], original=stepsById.get(stepState.id)||{};
  scheduler.start(stepState.id);
  try{
   const executionStep={...original,id:stepState.id,title:stepState.title,dependencies:scheduler.dependencies(stepState.id)};
   const result=await executor({step:executionStep,completedResults:{...completedResults}});
   scheduler.complete(stepState.id,result??null);
   results.push({id:stepState.id,status:"done",result:result??null});
   completedResults[stepState.id]=summarizeResult(result??null);
  }catch(error){
   scheduler.fail(stepState.id,String(error?.message||error));
   errors.push({id:stepState.id,error:String(error?.message||error).slice(0,1000)});
   break;
  }
 }
 return {status:scheduler.summary().complete?"completed":errors.length?"failed":"blocked",summary:scheduler.summary(),results,errors,completedResults};
}
