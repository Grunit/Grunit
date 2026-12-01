const KEY="nexus.error.patterns.v1",MAX_ITEMS=200,MAX_TEXT=1200;
function clean(value,max=MAX_TEXT){
 return String(value??"").replace(/[\u0000-\u001F]/g," ").replace(/(?:api[_-]?key|token|password|secret)\s*[:=]\s*[^\s,;]+/ig,"[redacted]").replace(/\b(?:gh[pousr]_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9_-]{20,})\b/g,"[redacted]").slice(0,max).trim();
}
export function normalizeErrorSignature(value){
 return clean(value).toLowerCase()
  .replace(/\b[a-f0-9]{8,}\b/g,"<hash>")
  .replace(/\b[0-9a-f]{8}-[0-9a-f-]{27,}\b/g,"<id>")
  .replace(/(?:[a-z]:\\|\/)(?:[^\s:]+[\\/])+[^\s:]+/g,"<path>")
  .replace(/:\d+(?::\d+)?\b/g,":<line>")
  .replace(/\b\d+\b/g,"<n>")
  .replace(/\s+/g," ").slice(0,500);
}
export function createErrorPatternIndex(storage,{key=KEY}={}){
 if(!storage||typeof storage.get!=="function"||typeof storage.set!=="function")throw new TypeError("Storage adapter get/set required");
 async function read(){const raw=await storage.get(key);return Array.isArray(raw)?raw.filter(x=>x&&typeof x.signature==="string"&&Number.isInteger(x.count)&&x.count>0).slice(0,MAX_ITEMS):[];}
 async function record(error,{projectId="",task=""}={}){
  const message=clean(error),signature=normalizeErrorSignature(message);
  if(!signature)throw new Error("Non-empty error required");
  const items=await read(),existing=items.find(x=>x.signature===signature&&x.projectId===clean(projectId,120));
  const now=new Date().toISOString();
  if(existing){existing.count=Math.min(1000000,existing.count+1);existing.lastSeen=now;existing.lastTask=clean(task,300);}
  else items.unshift({signature,message,projectId:clean(projectId,120),count:1,firstSeen:now,lastSeen:now,lastTask:clean(task,300)});
  await storage.set(key,items.slice(0,MAX_ITEMS));
  return existing||items[0];
 }
 async function repeated({minimum=2,projectId=""}={}){
  const threshold=Math.max(2,Math.min(1000000,Number.isInteger(minimum)?minimum:2)),project=clean(projectId,120);
  return (await read()).filter(x=>x.count>=threshold&&(!project||x.projectId===project)).sort((a,b)=>b.count-a.count);
 }
 async function clear(){await storage.set(key,[]);}
 return Object.freeze({record,repeated,clear});
}
export {KEY,MAX_ITEMS};
