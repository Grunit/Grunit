const MAX_TEXT=1200,MAX_ATTEMPTS=5;
function clean(v,max=MAX_TEXT){return String(v??"").replace(/[\u0000-\u001F]/g," ").replace(/(?:api[_-]?key|token|password|secret)\s*[:=]\s*[^\s,;]+/ig,"[REDACTED]").slice(0,max).trim();}
function signature(v){return clean(v,500).toLowerCase().replace(/\b\d+\b/g,"<n>").replace(/\s+/g," ");}
function validPath(p){const s=clean(p,400);return !!s&&!s.startsWith("/")&&!s.includes("\\")&&! /^[a-z]:/i.test(s)&&!s.split("/").includes("..");}
/** Prevent repeating the same rejected or failed repair within one bounded session. */
export function createAntiRepeatGuard({maxAttempts=MAX_ATTEMPTS}={}){
 const limit=Math.max(1,Math.min(MAX_ATTEMPTS,Number.isInteger(maxAttempts)?maxAttempts:MAX_ATTEMPTS));
 const seen=new Map();
 function check({error,operations=[],strategy=""}={}){
  const err=signature(error),paths=(Array.isArray(operations)?operations:[]).map(x=>validPath(x?.path)?clean(x.path,400):"").filter(Boolean).sort(),strat=signature(strategy);
  if(!err)return {allowed:false,reason:"missing_error_signature",signature:"",attempts:0};
  const key=err+"|"+paths.join(",")+"|"+strat,attempts=seen.get(key)||0;
  if(attempts>=limit)return {allowed:false,reason:"repeat_limit_reached",signature:key,attempts};
  seen.set(key,attempts+1);
  return {allowed:true,reason:attempts?"retry_within_limit":"first_attempt",signature:key,attempts:attempts+1};
 }
 function recordFailure(input={}){const result=check(input);return {...result,allowed:false,reason:result.reason==="repeat_limit_reached"?result.reason:"recorded_failure"};}
 function reset(){seen.clear();}
 function stats(){return {uniqueStrategies:seen.size,totalAttempts:[...seen.values()].reduce((n,v)=>n+v,0),limit};}
 return Object.freeze({check,recordFailure,reset,stats});
}
export {MAX_ATTEMPTS};
