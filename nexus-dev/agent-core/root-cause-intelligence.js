const MAX_ITEMS=100,MAX_TEXT=1200,MAX_SCORE=100;
function clean(v,max=MAX_TEXT){return String(v??"").replace(/[\u0000-\u001F]/g," ").replace(/(?:api[_-]?key|token|password|secret)\s*[:=]\s*[^\s,;]+/ig,"[REDACTED]").slice(0,max).trim();}
function safePath(v){const s=clean(v,400);return !!s&&!s.startsWith("/")&&!s.includes("\\")&&!s.split("/").some(p=>p===".."||p==="")&&! /^[A-Za-z]:/.test(s);}
function unique(xs){return [...new Set((Array.isArray(xs)?xs:[]).map(x=>clean(x,400)).filter(Boolean))].slice(0,MAX_ITEMS);}
function assessRootCause({diagnostics=[],buildFailures=[],errorPatterns=[],patch=null,impact=null}={}){
 const evidence=[];
 for(const f of (Array.isArray(diagnostics)?diagnostics:[]).slice(0,50))if(f&&typeof f==="object")evidence.push({code:clean(f.code,100),path:safePath(f.path)?clean(f.path,400):"",message:clean(f.message,500),severity:["critical","high","medium","low"].includes(f.severity)?f.severity:"unknown",source:"diagnostic"});
 for(const f of (Array.isArray(buildFailures)?buildFailures:[]).slice(0,50))if(f&&typeof f==="object")evidence.push({code:clean(f.code,100),path:safePath(f.path)?clean(f.path,400):"",message:clean(f.rootCause||f.message,500),severity:["critical","high","medium","low"].includes(f.severity)?f.severity:"unknown",source:"build-analysis"});
 for(const p of (Array.isArray(errorPatterns)?errorPatterns:[]).slice(0,20))if(p&&typeof p==="object")evidence.push({code:"RECURRING_ERROR",path:"",message:clean(p.signature,500),severity:"medium",source:"history",count:Math.max(0,Math.min(1000000,Number(p.count)||0))});
 const scores=new Map();
 for(const e of evidence){const key=e.code+"|"+e.path+"|"+e.message.slice(0,160);const s=(e.severity==="critical"?40:e.severity==="high"?30:e.severity==="medium"?15:5)+(e.source==="diagnostic"?20:e.source==="build-analysis"?15:0)+(e.count?Math.min(20,e.count):0);const old=scores.get(key)||{key,code:e.code,path:e.path,summary:e.message,score:0,evidence:[]};old.score=Math.min(MAX_SCORE,old.score+s);if(old.evidence.length<5)old.evidence.push(e.source);scores.set(key,old);}
 const ranked=[...scores.values()].sort((a,b)=>b.score-a.score).slice(0,10).map(x=>({...x,confidence:Math.min(95,x.score),confidenceLabel:x.score>=70?"high":x.score>=40?"medium":"low",trustBoundary:"Hypothesis, not proof; validate with tests and source inspection."}));
 return {ranked,primary:ranked[0]||null,confidence:ranked[0]?.confidence||0,impactedFiles:unique(impact?.affectedFiles),patchSummary:patch&&typeof patch==="object"?{changedFiles:unique(patch.changedFiles),addedLines:Math.max(0,Number(patch.addedLines)||0),removedLines:Math.max(0,Number(patch.removedLines)||0)}:null,needsMoreEvidence:!ranked.length||ranked[0].confidenceLabel==="low"};
}
export {assessRootCause,MAX_ITEMS,MAX_SCORE};
