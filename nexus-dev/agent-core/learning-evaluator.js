/** Deterministic gate for recording a practice lesson as verified. No test/build execution here. */
(function(root){"use strict";
const REQUIRED=["exercise","expected","observed","verification","reviewed"];
function evaluate(record){
 record=record||{};const missing=REQUIRED.filter(k=>typeof record[k]!=="string"||!record[k].trim());
 const passed=record.passed===true;
 const evidence=record.evidence;
 const hasEvidence=Array.isArray(evidence)&&evidence.some(x=>typeof x==="string"&&x.trim());
 const issues=[];
 if(missing.length)issues.push("Missing fields: "+missing.join(", "));
 if(!passed)issues.push("Exercise must be marked passed by the host after actual execution");
 if(!hasEvidence)issues.push("At least one evidence item (test/build/log reference) is required");
 const verified=missing.length===0&&passed&&hasEvidence;
 return {verified,issues,record:verified?{exercise:record.exercise.trim(),expected:record.expected.trim(),observed:record.observed.trim(),verification:record.verification.trim(),reviewed:record.reviewed.trim(),evidence:evidence.filter(x=>typeof x==="string"&&x.trim())}:null};
}
const api={REQUIRED,evaluate};if(typeof module!=="undefined"&&module.exports)module.exports=api;if(root)root.NexusLearningEvaluator=api;
})(typeof globalThis!=="undefined"?globalThis:this);