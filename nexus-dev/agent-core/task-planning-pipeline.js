/** Safe deterministic intent -> plan -> optional validation pipeline. No execution or IO. */
(function(root){"use strict";
function createTaskPlanningPipeline(options){
 options=options||{};
 const parse=options.parseIntent||(typeof require==="function"?require("./task-intent-parser.js").parseTaskIntent:null);
 const makePlan=options.makePlan||(typeof require==="function"?require("./task-plan-generator.js").makeTaskPlan:null);
 if(typeof parse!=="function"||typeof makePlan!=="function")throw new TypeError("Intent parser and planner are required");
 const validate=typeof options.validatePlan==="function"?options.validatePlan:null;
 function run(request){
  let intent,plan;
  try{intent=parse(request);plan=makePlan(intent);}
  catch(error){return Object.freeze({status:"blocked",reason:"planning_error",message:String(error&&error.message||error),intent:null,plan:null,requiresApproval:false});}
  if(validate){
   let result;
   try{result=validate(plan);}
   catch(error){return Object.freeze({status:"blocked",reason:"validation_error",message:String(error&&error.message||error),intent,plan,requiresApproval:!!plan.requiresApproval});}
   if(result===false||(result&&result.valid===false))return Object.freeze({status:"blocked",reason:"plan_rejected",message:result&&result.message||"Plan validation rejected the plan.",intent,plan,requiresApproval:!!plan.requiresApproval,validation:result||null});
  }
  return Object.freeze({status:"ready",intent,plan,requiresApproval:!!plan.requiresApproval,stages:Object.freeze(["intent","plan"].concat(validate?["validation"]:[])),validation:validate?Object.freeze({passed:true}):null});
 }
 return Object.freeze({run});
}
const api={createTaskPlanningPipeline};if(typeof module!=="undefined"&&module.exports)module.exports=api;if(root)root.NexusTaskPipeline=api;
})(typeof globalThis!=="undefined"?globalThis:this);
