import {planTasks} from "./adaptive-task-planner.js";
const MAX_TASKS=200,MAX_FILES=100,MAX_OUTPUT=20;
const clean=(v,n=500)=>String(v??"").replace(/[\u0000-\u001f]/g," ").trim().slice(0,n);
function safePath(p){return typeof p==="string"&&p.length<=300&&!p.startsWith("/")&&!p.includes("\\")&&!/^[a-z]:/i.test(p)&&!p.split("/").some(x=>!x||x==="..");}
function classify(t){const s=(t.title+" "+t.description).toLowerCase();if(/crash|security|vulner|broken|fail|bug|error|regression/.test(s))return "repair";if(/test|verify|validation|coverage/.test(s))return "verification";if(/document|readme|comment/.test(s))return "documentation";if(/refactor|architecture|dependency/.test(s))return "architecture";return "feature";}
const weights={repair:1.4,verification:1.1,architecture:1,feature:0.95,documentation:0.7};\nconst REPAIR_BONUS=25;
export function selectNextWork({tasks=[],completed=[],projectIntelligence=null,maxTasks=MAX_OUTPUT}={}){
 if(!Array.isArray(tasks)||tasks.length>MAX_TASKS)throw new RangeError("Task catalog limit exceeded");
 const intelligence=projectIntelligence&&typeof projectIntelligence==="object"?projectIntelligence:null;
 const topFiles=Array.isArray(intelligence?.priorities)?intelligence.priorities.slice(0,MAX_FILES).filter(f=>safePath(f.path)):[],fileScores=new Map(topFiles.map(f=>[f.path,Math.max(0,Math.min(100,Number(f.score)||0))]));
 const normalized=tasks.slice(0,MAX_TASKS).map(t=>({...t,title:clean(t?.title,120),description:clean(t?.description),files:Array.isArray(t?.files)?t.files.filter(safePath).slice(0,20):[]})).filter(t=>t.title);
 const planner=planTasks({tasks:normalized,completed,maxTasks:MAX_TASKS});
 const ranked=planner.tasks.map(t=>{const kind=classify(t),base=t.score??Math.round(t.priority*1.5),projectBonus=t.files.reduce((sum,p)=>sum+(fileScores.get(p)||0),0);const score=Math.round(base*weights[kind]+(kind==="repair"?REPAIR_BONUS:0)+Math.min(projectBonus,50));return {...t,kind,score,reason:kind==="repair"?"Repair-oriented task receives priority.":kind==="verification"?"Verification is prioritized after implementation.":projectBonus?"Task touches high-impact project files.":"Priority, risk, and effort score."};}).sort((a,b)=>b.score-a.score||a.rank-b.rank).slice(0,Math.max(1,Math.min(MAX_OUTPUT,Number(maxTasks)||MAX_OUTPUT))).map((t,i)=>({...t,rank:i+1}));
 const warnings=[...planner.warnings];if(intelligence?.architecture?.metrics?.cycles)warnings.push("Project dependency cycles detected; prefer isolated tasks.");if(intelligence?.codeAnalysis?.missingLocalImports?.length)warnings.push("Unresolved local imports exist; consider a repair task.");if(!normalized.length)warnings.push("No actionable tasks supplied.");
 return {nextTask:ranked[0]||null,rankedTasks:ranked,blockedTasks:planner.blockedTasks,missingDependencies:planner.missingDependencies,projectWarnings:warnings,metrics:{inputTasks:normalized.length,selectedTasks:ranked.length,completedCount:Array.isArray(completed)?completed.length:0},advisoryOnly:true,executionEnabled:false,limits:{maxTasks:MAX_TASKS,maxFiles:MAX_FILES,maxOutput:MAX_OUTPUT}};
}
export {MAX_TASKS,MAX_FILES,MAX_OUTPUT};