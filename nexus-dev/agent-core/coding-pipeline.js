/**
 * NEXUS DEV coding pipeline coordinator.
 * All model/host effects are injected. Every write proposal is validated,
 * quality-gated, and explicitly approved before the host can apply it.
 */
import {validatePlan,validateProposal} from "./pipeline-contract.js";
import {assessChangeQuality} from "./change-quality-gate.js";
const MAX_TASK=4000,MAX_REVIEW=2;
function validatePatch(raw){
 const proposal=validateProposal(raw);
 if(!proposal.operations.length)throw new Error("empty_proposal");
 const quality=assessChangeQuality(proposal.operations);
 if(quality.status==="blocked")return {proposal,quality,blocked:true};
 return {proposal,quality,blocked:false};
}
function testsPassed(result){if(typeof result?.passed==="boolean")return result.passed;return result?.status==="passed";}
export async function runCodingPipeline(handlers,task,options={}){
 if(!handlers||["analyze","plan","propose","apply","test","review"].some(k=>typeof handlers[k]!=="function"))throw new TypeError("all pipeline handlers required");
 const text=String(task||"").trim();if(!text||text.length>MAX_TASK)throw new RangeError("task length invalid");
 const trace=[],log=(stage,status,details={})=>trace.push({stage,status,details});
 const analyzed=await handlers.analyze(text);log("analyze","completed");
 const rawPlan=await handlers.plan(text,analyzed),plan=validatePlan(rawPlan);log("plan","completed",{steps:plan.steps.length});
 const rawProposal=await handlers.propose(text,plan,analyzed);log("propose","completed");
 let checked;
 try{checked=validatePatch(rawProposal);}catch(error){log("quality","blocked",{reason:String(error.message||error)});return {state:"blocked",trace,plan,error:String(error.message||error)};}
 log("quality",checked.quality.status,{issues:checked.quality.issues.length});
 if(checked.blocked)return {state:"blocked",trace,plan,proposal:checked.proposal,quality:checked.quality};
 let approved=options.approved===true;
 if(!approved&&typeof options.approveProposal==="function")approved=await options.approveProposal({task:text,phase:"initial",plan,proposal:checked.proposal,quality:checked.quality})===true;
 log("approval",approved?"granted":"required",{phase:"initial"});
 if(!approved)return {state:"awaiting_approval",trace,plan,proposal:checked.proposal,quality:checked.quality};
 let proposal=checked.proposal;
 let applied=await handlers.apply(proposal.operations,{approved:true,phase:"initial"}); 
 if(applied?.status!=="applied"){log("apply","failed",{phase:"initial",reportedStatus:applied?.status||"missing"});return {state:"apply_failed",trace,plan,proposal,applied};}
 log("apply","completed",{phase:"initial"});
 let testResult=await handlers.test(plan,applied);log("test",testsPassed(testResult)?"passed":"failed");
 let review=await handlers.review(text,plan,proposal,applied,testResult);
 if(!testsPassed(testResult))review={...review,accepted:false,testFailure:true};
 log("review",review?.accepted?"accepted":"needs_changes");
 for(let cycle=0;typeof handlers.proposeRepair==="function"&&!review?.accepted&&cycle<MAX_REVIEW;cycle++){
  const rawRepair=await handlers.proposeRepair({task:text,plan,proposal,applied,testResult,review,cycle});
  let repairCheck;
  try{repairCheck=validatePatch(rawRepair);}catch(error){log("repair_quality","blocked",{cycle:cycle+1,reason:String(error.message||error)});return {state:"needs_review",trace,plan,proposal,applied,testResult,review,error:String(error.message||error)};}
  log("repair_quality",repairCheck.quality.status,{cycle:cycle+1,issues:repairCheck.quality.issues.length});
  if(repairCheck.blocked)return {state:"needs_review",trace,plan,proposal:repairCheck.proposal,quality:repairCheck.quality,applied,testResult,review};
  const repairApproved=typeof options.approveProposal==="function"&&await options.approveProposal({task:text,phase:"repair",cycle:cycle+1,plan,proposal:repairCheck.proposal,quality:repairCheck.quality})===true;
  log("repair_approval",repairApproved?"granted":"required",{cycle:cycle+1});
  if(!repairApproved)return {state:"awaiting_repair_approval",trace,plan,proposal:repairCheck.proposal,quality:repairCheck.quality,applied,testResult,review};
  const repair=repairCheck.proposal;
  const repairApplied=await handlers.apply(repair.operations,{approved:true,phase:"repair",cycle:cycle+1});
  if(repairApplied?.status!=="applied"){log("repair_apply","failed",{cycle:cycle+1,reportedStatus:repairApplied?.status||"missing"});return {state:"apply_failed",trace,plan,proposal:repair,applied:repairApplied,testResult,review};}
  const retest=await handlers.test(plan,repairApplied);
  let nextReview=await handlers.review(text,plan,repair,repairApplied,retest);
  if(!testsPassed(retest))nextReview={...nextReview,accepted:false,testFailure:true};
  log("repair",nextReview?.accepted?"accepted":"needs_changes",{cycle:cycle+1,testPassed:testsPassed(retest)});
  proposal=repair;applied=repairApplied;testResult=retest;review=nextReview;
 }
 return {state:review?.accepted&&testsPassed(testResult)?"completed":"needs_review",trace,plan,proposal,applied,testResult,review};
}
export function getCodingPipelineLimits(){return {maxTaskLength:MAX_TASK,maxRepairCycles:MAX_REVIEW};}
