const MAX_TASKS=30,MAX_FILES=20,MAX_TEXT=400;
function clean(v,max=MAX_TEXT){return String(v??"").split("").filter(ch=>ch.charCodeAt(0)>=32).join("").trim().slice(0,max);}
function safePath(p){return typeof p==="string"&&p.length<=300&&!p.startsWith("/")&&!p.includes("\\\\")&&! /^[a-z]:/i.test(p)&&!p.split("/").some(x=>!x||x==="..");}
function slug(s){return clean(s,100).toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,40)||"project-task";}
export function suggestProjectTasks(intelligence,{diagnostics=[],maxTasks=MAX_TASKS}={}){
 if(!intelligence||typeof intelligence!=="object")return {tasks:[],metrics:{suggestions:0,diagnostics:0},advisoryOnly:true,executionEnabled:false};
 const limit=Math.max(1,Math.min(MAX_TASKS,Math.floor(Number(maxTasks)||MAX_TASKS))),tasks=[],seen=new Set();
 const add=(title,description,priority,category,files=[])=>{title=clean(title,120);if(!title)return;const prefix=category+"-",id=prefix+slug(title).slice(0,Math.max(1,39-prefix.length));if(seen.has(id))return;seen.add(id);tasks.push({id,title,description:clean(description,MAX_TEXT),priority:Math.max(1,Math.min(100,priority)),category,files:files.filter(safePath).slice(0,MAX_FILES),source:"project-intelligence",advisoryOnly:true});};
 for(const s of (Array.isArray(intelligence.suggestions)?intelligence.suggestions:[]).slice(0,MAX_TASKS)){
  const text=clean(s);if(!text)continue;const priority=/unresolved|missing|cycle|review/i.test(text)?85:65;
  add("Review: "+text,"Generated from project analysis. Inspect evidence and verify before making changes.",priority,"analysis");
 }
 const cycleCount=Number(intelligence.architecture?.metrics?.cycles)||0;if(cycleCount>0)add("Resolve dependency cycle candidates","Architecture analysis detected "+Math.min(cycleCount,1000)+" dependency cycle(s). Confirm findings and plan a safe refactor.",90,"architecture");
 const missing=Array.isArray(intelligence.codeAnalysis?.missingLocalImports)?intelligence.codeAnalysis.missingLocalImports.slice(0,20):[];
 if(missing.length)add("Investigate unresolved local imports","Review unresolved import references from bounded source analysis.",95,"repair");
 for(const d of (Array.isArray(diagnostics)?diagnostics:[]).slice(0,50)){if(!d||typeof d!=="object")continue;const sev=d.severity==="critical"?100:d.severity==="high"?90:d.severity==="medium"?70:50;const path=safePath(d.path)?[d.path]:[];add("Investigate "+clean(d.code||"diagnostic",80)+": "+clean(d.message,80),"Diagnostic finding; reproduce and verify before repair.",sev,"diagnostic",path);}
 const bounded=tasks.slice(0,limit).map((t,i)=>({...t,rank:i+1}));return {tasks:bounded,metrics:{suggestions:tasks.length,diagnostics:Array.isArray(diagnostics)?Math.min(diagnostics.length,50):0},advisoryOnly:true,executionEnabled:false,limits:{maxTasks:MAX_TASKS,maxFiles:MAX_FILES}};
}
export {MAX_TASKS,MAX_FILES};
