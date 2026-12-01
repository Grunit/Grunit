// Root-cause signal ranking. Heuristic only; it never edits or executes code.
const MAX_TEXT=20000,MAX_FILES=40;
const clean=(v,n=MAX_TEXT)=>String(v??"").slice(0,n);
const safePath=p=>{const s=String(p??"").replace(/\\/g,"/");return(!s||s.startsWith("/")||s.split("/").includes("..")||/^[A-Za-z]:/.test(s))?null:s.slice(0,500);};
const signals=[
 {cause:"source-location",weight:90,re:/([\w./\\-]+\.(?:kt|java|js|ts|tsx|jsx|py)):(\d+)/g},
 {cause:"missing-symbol",weight:55,re:/cannot find symbol|unresolved reference|undefined variable|is not defined/ig},
 {cause:"dependency-resolution",weight:60,re:/could not resolve|failed to resolve|dependency .* not found|module not found/ig},
 {cause:"type-incompatibility",weight:50,re:/type mismatch|incompatible types|not assignable|cannot be applied/ig},
 {cause:"test-regression",weight:45,re:/assertion failed|test failed|expected .* but was/ig},
 {cause:"runtime-crash",weight:40,re:/exception|fatal error|crash|segmentation fault/ig}
];
export function analyzeRepairRootCause(input={}){
 const log=clean(input.log??input.errorLog),files=(Array.isArray(input.changedFiles)?input.changedFiles:[]).map(safePath).filter(Boolean).slice(0,MAX_FILES);
 const counts=new Map(),evidence=[];
 for(const s of signals){s.re.lastIndex=0;const matches=[...log.matchAll(s.re)];if(matches.length){counts.set(s.cause,(counts.get(s.cause)||0)+s.weight*Math.min(matches.length,3));evidence.push({cause:s.cause,count:matches.length,sample:clean(matches[0][0],180)});}}
 const located=[...log.matchAll(/([\w./\\-]+\.(?:kt|java|js|ts|tsx|jsx|py)):(\d+)/g)].map(m=>({file:safePath(m[1]),line:Number(m[2])})).filter(x=>x.file);
 const byFile=new Map();for(const f of files)byFile.set(f,0);
 for(const loc of located)if(byFile.has(loc.file))byFile.set(loc.file,byFile.get(loc.file)+90);
 for(const f of files){const base=f.split("/").pop();if(base&&log.toLowerCase().includes(base.toLowerCase()))byFile.set(f,byFile.get(f)+20);if(/test|spec/i.test(f)&&counts.has("test-regression"))byFile.set(f,byFile.get(f)+10);}
 const candidates=[...byFile].map(([file,score])=>({file,score,reasons:score?["log/location signal"]:[]})).sort((a,b)=>b.score-a.score||a.file.localeCompare(b.file)).slice(0,5);
 const rankedCauses=[...counts].map(([cause,score])=>({cause,score})).sort((a,b)=>b.score-a.score);
 const total=rankedCauses.reduce((a,x)=>a+x.score,0),confidence=rankedCauses.length?Math.min(0.95,rankedCauses[0].score/Math.max(total,1)):0;
 return {primaryCause:rankedCauses[0]?.cause??"unknown",rankedCauses,candidates,evidence,confidence:Math.round(confidence*100)/100,advice:rankedCauses.length?["Review evidence before editing","Prefer smallest localized change","Run targeted tests after repair"]:["Insufficient signals: collect a fuller error log"],safeToAutoRepair:false};
}
export function compareRepairHypotheses(input={}){
 const result=analyzeRepairRootCause(input);
 return result.rankedCauses.map((c,i)=>({rank:i+1,cause:c.cause,score:c.score,confidence:result.confidence,files:result.candidates.slice(0,3).map(f=>f.file),requiresHumanReview:true}));
}
export const REPAIR_INTELLIGENCE_LIMITS={maxLogChars:MAX_TEXT,maxFiles:MAX_FILES,maxEvidenceItems:signals.length};
