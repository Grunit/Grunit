const MAX_TESTS=100,MAX_FAILURES=500,MAX_RISK=100;
const uniq=a=>[...new Set(a)];
/** Advisory regression selection. Failure attribution uses test-ID set differences, not counts. */
export function evaluateRegressionRisk({patch,impact,baselineFailures=[],currentFailures=[],availableTests=[]}={}){
 if(!Array.isArray(baselineFailures)||baselineFailures.length>MAX_FAILURES||!Array.isArray(currentFailures)||currentFailures.length>MAX_FAILURES)throw new RangeError("failure list limit exceeded");
 if(!Array.isArray(availableTests)||availableTests.length>MAX_TESTS)throw new RangeError("test list limit exceeded");
 const baseline=uniq(baselineFailures.map(String)),current=uniq(currentFailures.map(String));
 const before=new Set(baseline),after=new Set(current);
 const newFailures=current.filter(x=>!before.has(x)),fixedFailures=baseline.filter(x=>!after.has(x)),stillFailing=baseline.filter(x=>after.has(x));
 const riskReasons=[];
 const patchRisk=patch?.risk||"unknown";
 if(patchRisk==="high")riskReasons.push("Patch risk is high");
 else if(patchRisk==="medium")riskReasons.push("Patch risk is medium");
 if((patch?.totals?.files||patch?.files?.length||0)>5)riskReasons.push("Patch touches more than five files");
 if((patch?.totals?.added||0)+(patch?.totals?.removed||0)>250)riskReasons.push("Large line delta");
 if(impact?.testCoverage==="no-mapped-tests")riskReasons.push("No tests mapped to affected files");
 if(impact?.affectedCount>20)riskReasons.push("Large dependency impact");
 if(newFailures.length)riskReasons.push("New test failures detected");
 let score=patchRisk==="high"?50:patchRisk==="medium"?25:patchRisk==="low"?0:15;
 if((patch?.totals?.files||patch?.files?.length||0)>5)score+=15;
 if((patch?.totals?.added||0)+(patch?.totals?.removed||0)>250)score+=15;
 if(impact?.testCoverage==="no-mapped-tests")score+=20;
 if(impact?.affectedCount>20)score+=15;
 if(newFailures.length)score+=40;
 score=Math.min(100,score);
 const suggested=uniq([...(impact?.suggestedTests||[]),...availableTests]).slice(0,MAX_TESTS);
 const level=score>=70?"critical":score>=40?"high":score>=20?"medium":"low";
 const strategy=level==="critical"||level==="high"?"full-suite":level==="medium"?"affected-and-smoke":"affected-tests";
 return {riskScore:score,riskLevel:level,testingStrategy:strategy,selectedTests:suggested,needsFullSuite:strategy==="full-suite",failureDelta:{newFailures,fixedFailures,stillFailing},reasons:riskReasons,warnings:["Risk scoring is heuristic; it cannot replace executing tests.","Failure comparison is valid only when baseline/current identifiers represent comparable test runs."]};
}
export {MAX_TESTS,MAX_FAILURES,MAX_RISK};
