const MAX_STRATEGIES=50,MAX_RESULTS=8,MAX_TEXT=700;
function clean(v,max=MAX_TEXT){return String(v??"").replace(/[\u0000-\u001F]/g," ").replace(/(?:api[_-]?key|token|password|secret)\s*[:=]\s*[^\s,;]+/ig,"[REDACTED]").slice(0,max).trim();}
function norm(v){return clean(v,500).toLowerCase().replace(/\s+/g," ");}
function riskRank(v){return v==="critical"?4:v==="high"?3:v==="medium"?2:1;}
const DEFAULTS=[
 {id:"inspect-context",label:"Inspect relevant files and diagnostics",risk:"low",description:"Gather more evidence before changing code."},
 {id:"minimal-import-fix",label:"Fix missing or incorrect imports",risk:"low",description:"Use only when diagnostics point to import resolution."},
 {id:"dependency-config",label:"Review dependency and build configuration",risk:"medium",description:"Inspect dependency versions and build configuration."},
 {id:"targeted-refactor",label:"Make a small targeted code change",risk:"medium",description:"Prefer a minimal change aligned with root-cause evidence."},
 {id:"rollback-recent",label:"Revert the last unverified change",risk:"high",description:"Requires explicit approval and preserved rollback data."},
 {id:"request-evidence",label:"Request more diagnostics",risk:"low",description:"Stop repair attempts until evidence is sufficient."}
];
/** Advisory-only strategy ranking; never executes, edits or approves code. */
export async function suggestRepairStrategies({rootCause=null,query="",projectId="",failedStrategies=[],availableStrategies=null,repairLearningEngine=null,risk="medium",limit=MAX_RESULTS}={}){
 const base=Array.isArray(availableStrategies)?availableStrategies.slice(0,MAX_STRATEGIES):DEFAULTS;
 const candidates=base.filter(x=>x&&typeof x==="object").map(x=>({id:clean(x.id,120),label:clean(x.label||x.id,240),risk:["low","medium","high","critical"].includes(x.risk)?x.risk:"unknown",description:clean(x.description,400)})).filter(x=>x.id);
 const failed=new Set((Array.isArray(failedStrategies)?failedStrategies:[]).slice(0,MAX_STRATEGIES).map(norm).filter(Boolean));
 const rootText=norm([rootCause?.code,rootCause?.summary,rootCause?.message,query].filter(Boolean).join(" "));
 let learned=[];if(repairLearningEngine&&typeof repairLearningEngine.rank==="function"){try{learned=await repairLearningEngine.rank(rootText,{projectId,limit:MAX_RESULTS});}catch{learned=[];}}
 const scored=candidates.map(c=>{const words=norm(c.id+" "+c.label+" "+c.description).split(" ").filter(w=>w.length>3);let score=words.reduce((n,w)=>n+(rootText.includes(w)?2:0),0);
 const history=(Array.isArray(learned)?learned:[]).filter(h=>norm(h.strategy)===norm(c.id)||norm(h.strategy)===norm(c.label));
 const successes=history.reduce((n,h)=>n+Math.max(0,Number(h.verifiedSuccesses)||0),0),failures=history.reduce((n,h)=>n+Math.max(0,Number(h.failures)||0),0);
 score+=Math.min(20,successes*5)-Math.min(30,failures*8);
 if(failed.has(norm(c.id))||failed.has(norm(c.label)))score-=100;
 if(riskRank(c.risk)>riskRank(risk))score-=100;
 return {...c,score,verifiedSuccesses:successes,priorFailures:failures,excluded:score<0,advisory:true};})
 .filter(c=>!c.excluded).sort((a,b)=>b.score-a.score).slice(0,Math.max(1,Math.min(MAX_RESULTS,Number.isInteger(limit)?limit:MAX_RESULTS)));
 return {strategies:scored,source:"heuristic+verified-history",advisoryOnly:true,requiresApproval:true,requiresFreshVerification:true,networkAllowed:false};
}
export {MAX_STRATEGIES,MAX_RESULTS};
