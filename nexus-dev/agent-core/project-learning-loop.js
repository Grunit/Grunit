const MAX_HISTORY=200,MAX_TEXT=300,MAX_TAGS=12;
function clean(v,n=MAX_TEXT){return String(v??"").replace(/[\\u0000-\\u001f]/g," ").replace(/(?:api[_-]?key|token|password|secret)\\s*[:=]\\s*[^\\s,;]+/ig,"[REDACTED]").replace(/\\b(?:gh[pousr]_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9_-]{20,})\\b/g,"[REDACTED]").trim().slice(0,n);}
const safeProject=v=>clean(v,120);
const validKind=v=>["repair","verification","architecture","feature","documentation"].includes(v);
const score=(success,failure)=>Math.round(100*(success+1)/(success+failure+2));
/** Project-scoped learning loop: accepts verified outcomes only as positive lessons. No execution or model training. */
export function createProjectLearningLoop(storage,{key="nexus.project.learning.v1"}={}){
 if(!storage||typeof storage.get!=="function"||typeof storage.set!=="function")throw new TypeError("Storage adapter get/set required");
 async function read(){try{const a=await storage.get(key);return Array.isArray(a)?a.filter(x=>x&&typeof x.projectId==="string"&&validKind(x.kind)&&["success","failure"].includes(x.outcome)).slice(0,MAX_HISTORY):[]}catch{return[];}}
 async function recordOutcome(input={}){
  const projectId=safeProject(input.projectId),kind=input.kind,task=clean(input.task||input.title,120),strategy=clean(input.strategy,180);
  if(!projectId||!validKind(kind)||!task||!["success","failure"].includes(input.outcome))throw new TypeError("Project, task, category and valid outcome required");
  if(input.outcome==="success"&&input.verified!==true)throw new Error("Unverified success cannot be learned");
  const item={projectId,kind,task,strategy,outcome:input.outcome,verified:input.outcome==="success"&&input.verified===true,tags:Array.isArray(input.tags)?input.tags.slice(0,MAX_TAGS).map(x=>clean(x,80)):[],timestamp:typeof input.timestamp==="string"&&Number.isFinite(Date.parse(input.timestamp))?input.timestamp:new Date().toISOString()};
  const history=await read();const fingerprint=x=>[x.projectId,x.kind,x.task.toLowerCase(),x.strategy,x.outcome,x.verified].join("|");
  if(history.some(x=>fingerprint(x)===fingerprint(item)))return { ...item,deduplicated:true };
  await storage.set(key,[item,...history].slice(0,MAX_HISTORY));return item;
 }
 async function recommendations({projectId,kind=null,limit=5}={}){
  const p=safeProject(projectId),history=(await read()).filter(x=>x.projectId===p&&(!kind||x.kind===kind));
  const groups=new Map();
  for(const x of history){const k=x.kind+"|"+x.task.toLowerCase()+"|"+x.strategy;const g=groups.get(k)||{kind:x.kind,task:x.task,strategy:x.strategy,successes:0,verifiedSuccesses:0,failures:0};if(x.outcome==="success"){g.successes++;if(x.verified)g.verifiedSuccesses++;}else g.failures++;groups.set(k,g);}
  return [...groups.values()].map(g=>({...g,confidence:score(g.verifiedSuccesses,g.failures),advisoryOnly:true})).sort((a,b)=>b.verifiedSuccesses-a.verifiedSuccesses||b.confidence-a.confidence||a.failures-b.failures).slice(0,Math.max(1,Math.min(10,Number(limit)||5)));
 }
 async function stats({projectId=""}={}){const p=safeProject(projectId),items=(await read()).filter(x=>!p||x.projectId===p);return {records:items.length,verifiedSuccesses:items.filter(x=>x.verified).length,failures:items.filter(x=>x.outcome==="failure").length,projects:[...new Set(items.map(x=>x.projectId))].length};}
 async function clear({projectId=""}={}){const p=safeProject(projectId);if(!p){await storage.set(key,[]);return;}await storage.set(key,(await read()).filter(x=>x.projectId!==p));}
 return Object.freeze({recordOutcome,recommendations,stats,clear});
}
export {MAX_HISTORY,MAX_TEXT,MAX_TAGS};
