import {evaluateRegressionRisk} from "./regression-guard.js";
import {selectAdaptiveTests} from "./test-selection-engine.js";
const MAX_BASE=500,MAX_CATALOG=500,MAX_REPORT=100;
function bounded(a,max,label){if(!Array.isArray(a)||a.length>max)throw new RangeError(label+" limit exceeded");return a;}
const unique=a=>[...new Set(a.map(String))];
/** Evidence-based regression review; does not execute tests or make code changes. */
export function reviewRegression({baseline={},current={},impact={},quality={},architecture={},tests=[]}={}){
 bounded(baseline.failures||[],MAX_BASE,"baseline failures");bounded(current.failures||[],MAX_BASE,"current failures");bounded(tests,MAX_CATALOG,"test catalog");
 const before=unique(baseline.failures||[]),after=unique(current.failures||[]),b=new Set(before),a=new Set(after);
 const newFailures=after.filter(x=>!b.has(x)),fixed=before.filter(x=>!a.has(x)),persisting=before.filter(x=>a.has(x));
 const findings=[];
 for(const id of newFailures.slice(0,MAX_REPORT))findings.push({severity:"high",kind:"new-test-failure",id,message:"Failure is present in current run but absent from baseline."});
 if(impact?.testCoverage==="no-mapped-tests")findings.push({severity:"medium",kind:"missing-test-mapping",message:"No mapped tests for impacted files; broader testing is recommended."});
 if(quality?.findings?.some(x=>x.severity==="critical"||x.severity==="high"))findings.push({severity:"high",kind:"quality-gate",message:"High-severity quality findings exist."});
 if(architecture?.metrics?.cycles>0)findings.push({severity:"medium",kind:"dependency-cycle",message:"Architecture graph reports dependency cycles."});
 const risk= Math.min(100,(newFailures.length*35)+(impact?.affectedCount>20?20:impact?.affectedCount>8?10:0)+(impact?.testCoverage==="no-mapped-tests"?20:0)+(quality?.metrics?.critical>0?30:quality?.metrics?.high>0?15:0)+(architecture?.metrics?.cycles>0?10:0));
 const riskLevel=risk>=70?"critical":risk>=40?"high":risk>=20?"medium":"low";
 const testsToRun=unique([...(impact?.suggestedTests||[]),...tests]).slice(0,MAX_REPORT);
 return {riskScore:risk,riskLevel,decision:riskLevel==="critical"?"block":riskLevel==="high"?"review-required":"proceed-with-tests",failureDelta:{newFailures,fixed,persisting},testsToRun,findings:findings.slice(0,MAX_REPORT),evidence:{affectedFiles:Math.min(1000,Number(impact?.affectedCount)||0),qualityScore:quality?.metrics?.overall??null,dependencyCycles:Math.min(100,Number(architecture?.metrics?.cycles)||0)},advisoryOnly:true,limitations:["Heuristic risk is not a guarantee.","Requires comparable test runs and accurate dependency inventory.","No tests are executed by this review."]};
}

/** Connects risk scoring to adaptive test selection for a single review report. */
export function buildRegressionReport({patch={},impact={},baselineFailures=[],currentFailures=[],testCatalog=[],quality={},architecture={}}={}){
 bounded(baselineFailures,MAX_BASE,"baseline failures");bounded(currentFailures,MAX_BASE,"current failures");bounded(testCatalog,MAX_CATALOG,"test catalog");
 const risk=evaluateRegressionRisk({patch,impact,baselineFailures,currentFailures});
 const selection=selectAdaptiveTests({changedFiles:impact.changedFiles||[],affectedFiles:impact.affectedFiles||[],suggestedTests:impact.suggestedTests||[],testCatalog,regressionRisk:risk});
 const review=reviewRegression({baseline:{failures:baselineFailures},current:{failures:currentFailures},impact,quality,architecture,tests:selection.selectedTests});
 const score=Math.max(review.riskScore,risk.riskScore);
 const level=score>=70?"critical":score>=40?"high":score>=20?"medium":"low";
 return {...review,riskScore:score,riskLevel:level,testingStrategy:selection.mode,testsToRun:selection.selectedTests,selection,patchRisk:risk.reasons,fullSuiteRequired:selection.mode==="full-suite",advisoryOnly:true};
}

export {MAX_BASE,MAX_CATALOG,MAX_REPORT};
