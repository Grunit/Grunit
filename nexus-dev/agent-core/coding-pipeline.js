/**
 * NEXUS DEV coding pipeline coordinator.
 * All model/host effects are injected; this module orchestrates a bounded flow.
 */
const MAX_TASK=4000, MAX_REVIEW=2;
const transition=(state,next)=>({from:state,to:next});
export async function runCodingPipeline(handlers, task, options={}){
 if(!handlers||["analyze","plan","propose","apply","test","review"].some(k=>typeof handlers[k]!=="function"))throw new TypeError("all pipeline handlers required");
 const text=String(task||"").trim();if(!text||text.length>MAX_TASK)throw new RangeError("task length invalid");
 const trace=[], log=(stage,status,details={})=>trace.push({stage,status,details});
 let state="started";
 const analyzed=await handlers.analyze(text);log("analyze","completed");state="analyzed";
 const plan=await handlers.plan(text,analyzed);if(!plan||!Array.isArray(plan.steps)||plan.steps.length>30)throw new Error("invalid plan");log("plan","completed",{steps:plan.steps.length});state="planned";
 const proposal=await handlers.propose(text,plan,analyzed);if(!Array.isArray(proposal.operations)||proposal.operations.length>25)throw new Error("invalid proposal");log("propose","completed",{operations:proposal.operations.length});state="proposed";
 let approved=options.approved===true;
 if(!approved&&typeof options.approveProposal==="function"){
  approved=await options.approveProposal({task:text,plan,proposal})===true;
  log("approval",approved?"granted":"denied");
 }
 if(!approved){log("apply","awaiting_approval");return {state:typeof options.approveProposal==="function"?"approval_denied":"awaiting_approval",trace,plan,proposal};}
 const applied=await handlers.apply(proposal.operations);log("apply","completed");state="applied";
 const testResult=await handlers.test(plan,applied);log("test",testResult&&testResult.status||"returned");state="tested";
 let review=await handlers.review(text,plan,proposal,applied,testResult);log("review",review&&review.accepted?"accepted":"needs_changes");state="reviewed";
 for(let cycle=0;typeof handlers.proposeRepair==="function"&&!review?.accepted&&cycle<MAX_REVIEW;cycle++){
  const repair=await handlers.proposeRepair({task:text,plan,proposal,applied,testResult,review,cycle});
  const repairApplied=await handlers.apply(repair.operations);
  const retest=await handlers.test(plan,repairApplied);
  review=await handlers.review(text,plan,repair,repairApplied,retest);
  trace.push({stage:"repair",status:review?.accepted?"accepted":"needs_changes",details:{cycle:cycle+1}});
  if(review?.accepted)return {state:"completed",trace,plan,proposal,applied:repairApplied,testResult:retest,review};
 }
 return {state:review?.accepted?"completed":"needs_review",trace,plan,proposal,applied,testResult,review};
}
export function getCodingPipelineLimits(){return {maxTaskLength:MAX_TASK,maxRepairCycles:MAX_REVIEW};}
