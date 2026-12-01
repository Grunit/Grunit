const KEY="nexus.repair.learning.v1",MAX_ITEMS=250,MAX_TEXT=1400,MAX_RESULTS=10;
function clean(v,max=MAX_TEXT){return String(v??"").replace(/[\u0000-\u001F]/g," ").replace(/(?:api[_-]?key|token|password|secret)\s*[:=]\s*[^\s,;]+/ig,"[REDACTED]").replace(/\b(?:gh[pousr]_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9_-]{20,})\b/g,"[REDACTED]").slice(0,max).trim();}
function normalizeKey(v){return clean(v,300).toLowerCase().replace(/\s+/g," ").replace(/\b\d+\b/g,"<n>");}
function bounded(n,min,max){return Math.max(min,Math.min(max,Number.isFinite(Number(n))?Number(n):min));}
function safeRecord(x){
 if(!x||typeof x!=="object"||!["success","failure"].includes(x.outcome))return null;
 const key=normalizeKey(x.signature||x.error||x.problem);if(!key)return null;
 return {key,signature:clean(x.signature||x.error||x.problem,400),projectId:clean(x.projectId,120),strategy:clean(x.strategy,160),outcome:x.outcome,verified:x.outcome==="success"&&x.verified===true,evidence:clean(x.evidence,500),timestamp:typeof x.timestamp==="string"&&Number.isFinite(Date.parse(x.timestamp))?x.timestamp:new Date().toISOString()};
}
/** Adaptive repair knowledge. It ranks historical approaches; it never executes or approves a repair. */
export function createRepairLearningEngine(storage,{key=KEY}={}){
 if(!storage||typeof storage.get!=="function"||typeof storage.set!=="function")throw new TypeError("Storage adapter get/set required");
 async function read(){const raw=await storage.get(key);return Array.isArray(raw)?raw.filter(x=>x&&typeof x.key==="string"&&["success","failure"].includes(x.outcome)).slice(0,MAX_ITEMS):[];}\n function fingerprint(x){return [x.key,x.projectId,x.strategy,x.outcome,x.verified,x.evidence].join("|");}
 async function observe(input={}){
  const item=safeRecord(input);if(!item)throw new TypeError("Valid repair outcome and signature required");
  const items=await read();const fp=fingerprint(item);const duplicate=items.find(x=>fingerprint(x)===fp);if(duplicate)return {...duplicate,deduplicated:true};items.unshift(item);await storage.set(key,items.slice(0,MAX_ITEMS));return item;
 }
 async function rank(query,{projectId="",limit=MAX_RESULTS}={}){
  const q=normalizeKey(query).split(" ").filter(Boolean),project=clean(projectId,120),cap=Math.floor(bounded(limit,1,MAX_RESULTS)),items=await read();
  const groups=new Map();
  for(const item of items){const score=q.reduce((n,w)=>n+(item.key.includes(w)?1:0),0)+(project&&item.projectId===project?1:0);if(score<=0)continue;
   const id=item.key+"|"+item.projectId+"|"+item.strategy;const g=groups.get(id)||{signature:item.signature,projectId:item.projectId,strategy:item.strategy,score,successes:0,failures:0,verifiedSuccesses:0,lastSeen:item.timestamp,evidence:[]};
   if(item.outcome==="success"){g.successes++;if(item.verified)g.verifiedSuccesses++;}else g.failures++;
   if(item.timestamp>g.lastSeen)g.lastSeen=item.timestamp;if(item.evidence&&g.evidence.length<3)g.evidence.push(item.evidence);groups.set(id,g);
  }
  return [...groups.values()].map(g=>({...g,confidence:Math.round(100*(g.verifiedSuccesses*2+Math.max(0,g.successes-g.verifiedSuccesses))/(g.verifiedSuccesses*2+g.successes+g.failures+2)),trustBoundary:"Historical advice only; requires fresh approval and verification."})).sort((a,b)=>b.verifiedSuccesses-a.verifiedSuccesses||b.confidence-a.confidence||b.score-a.score).slice(0,cap);
 }
 async function stats({projectId=""}={}){const items=await read(),project=clean(projectId,120),filtered=items.filter(x=>!project||x.projectId===project);return {records:filtered.length,successes:filtered.filter(x=>x.outcome==="success").length,verifiedSuccesses:filtered.filter(x=>x.verified).length,failures:filtered.filter(x=>x.outcome==="failure").length,projects:[...new Set(filtered.map(x=>x.projectId).filter(Boolean))].length};}
 async function clear(){await storage.set(key,[]);}\n async function exportSummary({projectId=""}={}){const items=await read(),project=clean(projectId,120),filtered=items.filter(x=>!project||x.projectId===project);return {version:1,generatedAt:new Date().toISOString(),records:filtered.map(x=>({signature:x.signature,projectId:x.projectId,strategy:x.strategy,outcome:x.outcome,verified:x.verified,evidence:x.evidence,timestamp:x.timestamp})),advisoryOnly:true};}
 return Object.freeze({observe,rank,stats,clear,exportSummary});
}
export {KEY,MAX_ITEMS,MAX_RESULTS};
