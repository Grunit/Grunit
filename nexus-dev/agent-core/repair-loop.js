/** Bounded repair loop. Injected callbacks only; no ambient tools or FS. */
(function(root){ "use strict";
const MAX_REPAIRS=3,MAX_FEEDBACK=4000,MAX_HISTORY=MAX_REPAIRS+1;
function feedbackFrom(result){const raw=result&&(result.error||result.summary)||"Execution failed";return String(raw).slice(0,MAX_FEEDBACK);}
async function run(task,initial,callbacks,opts){
 opts=opts||{};const requested=Number.isInteger(opts.maxRepairs)?opts.maxRepairs:2;const max=Math.max(0,Math.min(MAX_REPAIRS,requested));
 if(!callbacks||typeof callbacks.execute!=="function"||typeof callbacks.replan!=="function")throw new Error("execute and replan callbacks required");
 let plan=initial,history=[];
 for(let attempt=0;attempt<=max;attempt++){
  const result=await callbacks.execute(plan,{task,attempt});history.push(Object.freeze({attempt,result}));
  if(result&&result.status==="done")return Object.freeze({status:"done",attempts:attempt,plan,result,history:Object.freeze(history)});
  if(attempt===max)break;
  const next=await callbacks.replan(Object.freeze({task,previousPlan:plan,feedback:feedbackFrom(result),attempt:attempt+1}));
  if(!next)return Object.freeze({status:"blocked",attempts:attempt+1,history:Object.freeze(history),error:"Repair planner returned no plan"});
  plan=next;
 }
 return Object.freeze({status:"failed",attempts:max,history:Object.freeze(history.slice(0,MAX_HISTORY)),error:"Repair limit reached"});
}
const api={MAX_REPAIRS,MAX_FEEDBACK,run};if(typeof module!=="undefined"&&module.exports)module.exports=api;if(root)root.NexusRepairLoop=api;
})(typeof globalThis!=="undefined"?globalThis:this);
