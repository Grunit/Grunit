import {validateProposal} from "./pipeline-contract.js";
import {assessChangeQuality} from "./change-quality-gate.js";
import {analyzeDependencyImpact} from "./dependency-impact-analyzer.js";
import {evaluateRegressionRisk} from "./regression-guard.js";
import {selectAdaptiveTests} from "./test-selection-engine.js";
import {suggestRepairStrategies} from "./repair-strategy-engine.js";
import {assessRootCause} from "./root-cause-intelligence.js";
const MAX_ATTEMPTS=2,MAX_LOG=12000,MAX_ERRORS=10;
function bounded(value){return String(value??"").replace(/[\u0000-\u001F]/g," ").slice(0,MAX_LOG);}
function safeVerification(result){
 return {passed:result?.passed===true,status:String(result?.status||"unknown").slice(0,80),exitCode:Number.isInteger(result?.exitCode)?result.exitCode:null,stdout:bounded(result?.stdout),stderr:bounded(result?.stderr)};
}
/**
 * Approval-gated repair cycle. All I/O is injected; this module never executes commands,
 * reads files, accesses the network, or treats diagnostic output as trusted instructions.
 * Rollback is delegated to the caller and must be safe for the host's workspace.
 */
export async function runVerifiedRepairCycle({diagnose,propose,apply,verify,rollback,approve,maxAttempts=1,dependencyGraph,repairLearningEngine,failedStrategies=[],availableStrategies,rootCause}={}){
 for(const [name,fn] of Object.entries({diagnose,propose,apply,verify,rollback,approve}))if(typeof fn!=="function")throw new TypeError(name+" callback required");
 const limit=Math.max(0,Math.min(MAX_ATTEMPTS,Number.isInteger(maxAttempts)?maxAttempts:1));
 const history=[],proposalFingerprints=new Set();
 for(let attempt=0;attempt<=limit;attempt++){
  const diagnostic=await diagnose({attempt,networkAllowed:false});
  if(diagnostic?.passed===true)return {status:"verified",attempts:attempt,diagnostic,history,networkAllowed:false};
  if(attempt===limit)return {status:"failed",attempts:attempt,diagnostic,history,networkAllowed:false};
  const rawProposal=await propose({diagnostic,attempt,networkAllowed:false,commandsAllowed:false});
  if(!rawProposal||!Array.isArray(rawProposal.operations)||rawProposal.operations.length===0)return {status:"blocked",attempts:attempt,diagnostic,history,error:"No valid repair proposal",networkAllowed:false};
  let proposal;
  try{proposal=validateProposal(rawProposal);}catch(error){return {status:"blocked",attempts:attempt,diagnostic,history,error:"Invalid repair proposal: "+bounded(error?.message),networkAllowed:false};}
  const fingerprint=JSON.stringify(proposal.operations.map(op=>({type:op.type,path:op.path,expectedContent:op.expectedContent??null,content:op.content??null})));
  if(proposalFingerprints.has(fingerprint))return {status:"blocked",attempts:attempt,diagnostic,history,error:"Repeated repair proposal detected; refusing to apply the same change again",networkAllowed:false};
  proposalFingerprints.add(fingerprint);
  const quality=assessChangeQuality(proposal.operations);
  if(!quality||quality.status==="blocked")return {status:"blocked",attempts:attempt,diagnostic,history,quality,error:"Repair quality gate blocked proposal",networkAllowed:false};
  const impact=dependencyGraph&&Array.isArray(dependencyGraph.files)&&Array.isArray(dependencyGraph.edges)?analyzeDependencyImpact({files:dependencyGraph.files,edges:dependencyGraph.edges,changedPaths:proposal.operations.map(x=>x.path)}):null;
  const regression=evaluateRegressionRisk({patch:{risk:quality?.risk||"unknown",totals:{files:proposal.operations.length}},impact});
  const testSelection=selectAdaptiveTests({changedFiles:proposal.operations.map(x=>x.path),affectedFiles:impact?.affectedFiles||proposal.operations.map(x=>x.path),suggestedTests:impact?.suggestedTests||[],testCatalog:dependencyGraph?.testCatalog||[],regressionRisk:regression});
  const rootCauseReport=assessRootCause({diagnostics:diagnostic?.findings||diagnostic?.diagnostics||[],buildFailures:diagnostic?.buildFailures||[],errorPatterns:failedStrategies,impact});
  const strategyHints=await suggestRepairStrategies({rootCause:rootCause||rootCauseReport.primary||diagnostic?.primary||diagnostic,query:bounded(JSON.stringify(diagnostic)),projectId:diagnostic?.projectId||"",failedStrategies,availableStrategies,repairLearningEngine,risk:quality?.risk||"medium"});
  const request={attempt,testSelection,strategyHints,rootCauseReport,summary:bounded(rawProposal.summary||"Repair proposal"),operations:proposal.operations.map(x=>({type:x.type,path:bounded(x.path).slice(0,300),characters:typeof x.content==="string"?Math.min(x.content.length,100000):0})),quality,impact,regression,networkAllowed:false};
  if(await approve(request)!==true)return {status:"denied",attempts:attempt,diagnostic,history,networkAllowed:false};
  let applied=null,verification=null;
  let failure=null;
  try{
   applied=await apply(proposal.operations,{approved:true,attempt,networkAllowed:false});
   if(applied?.status!=="applied")failure="Repair apply did not explicitly confirm success";
  }catch(error){failure="Repair apply threw: "+bounded(error?.message||error);}
  if(!failure){
   try{verification=safeVerification(await verify({attempt,networkAllowed:false}));}
   catch(error){failure="Verification threw: "+bounded(error?.message||error);verification={passed:false,status:"verification_error",exitCode:null,stdout:"",stderr:bounded(error?.message||error)};}
  }
  if(!failure&&verification.passed){
   history.push({attempt,diagnostic:bounded(JSON.stringify(diagnostic)),summary:request.summary,verification});
   const learningSignature=rootCauseReport?.primary?.code||rootCauseReport?.primary?.summary||rootCauseReport?.primary?.message||diagnostic?.error||diagnostic?.status||"repair verification";
   const learningStrategy=strategyHints?.strategies?.[0]?.id||"unknown";
   if(repairLearningEngine&&typeof repairLearningEngine.observe==="function"){try{await repairLearningEngine.observe({signature:bounded(learningSignature),projectId:diagnostic?.projectId||"",strategy:learningStrategy,outcome:"success",verified:true,evidence:bounded("Verified repair; status="+verification.status+"; exitCode="+verification.exitCode)});}catch{}}
   return {status:"verified",attempts:attempt+1,diagnostic,verification,history,networkAllowed:false};
  }
  if(!failure)failure="Verification did not pass";
  try{
   const rollbackResult=await rollback({operations:proposal.operations,applyResult:applied,verification,attempt,approved:true,networkAllowed:false,failure});
   if(rollbackResult?.status!=="rolled_back")return {status:"blocked",attempts:attempt+1,diagnostic,verification,history,rollbackResult,error:"Rollback not confirmed after "+failure+"; manual review required",networkAllowed:false};
  }catch(error){
   return {status:"blocked",attempts:attempt+1,diagnostic,verification,history,error:"Rollback callback failed after "+failure+": "+bounded(error?.message||error),networkAllowed:false};
  }
  history.push({attempt,diagnostic:bounded(JSON.stringify(diagnostic)),summary:request.summary,verification,failure,rollback:"confirmed"});
  const learningSignature=rootCauseReport?.primary?.code||rootCauseReport?.primary?.summary||rootCauseReport?.primary?.message||diagnostic?.error||diagnostic?.status||"repair verification";
  const learningStrategy=strategyHints?.strategies?.[0]?.id||"unknown";
  if(repairLearningEngine&&typeof repairLearningEngine.observe==="function"){try{await repairLearningEngine.observe({signature:bounded(learningSignature),projectId:diagnostic?.projectId||"",strategy:learningStrategy,outcome:"failure",verified:false,evidence:bounded(failure+"; rollback confirmed")} );}catch{}}
  if(failure.startsWith("Repair apply")||failure.startsWith("Verification threw"))continue;

 }
 return {status:"failed",attempts:limit,history,networkAllowed:false};
}
export {MAX_ATTEMPTS,MAX_LOG,MAX_ERRORS};
