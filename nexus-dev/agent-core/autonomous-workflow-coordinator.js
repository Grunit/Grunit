import {planTasks,replanWithDetours} from "./adaptive-task-planner.js";
import {createTaskQueue} from "./project-task-queue.js";
import {createRepairLearningEngine} from "./repair-learning-engine.js";
import {selectNextWork} from "./smart-work-selector.js";
import {createProjectLearningLoop} from "./project-learning-loop.js";
import {analyzeProjectIntelligence} from "./project-intelligence-engine.js";
import {suggestProjectTasks} from "./project-task-suggester.js";
const MAX_CATALOG=200,MAX_DETOURS=3;
function clean(v,max=500){return String(v??"").replace(/[\u0000-\u001f]/g," ").trim().slice(0,max);}
function safeId(v){return /^[a-z][a-z0-9_-]{0,39}$/.test(String(v||""));}
export function createAutonomousWorkflowCoordinator({storage}={}){
 if(!storage||typeof storage.get!=="function"||typeof storage.set!=="function")throw new TypeError("Storage adapter get/set required");
 const queue=createTaskQueue({storage}),learning=createRepairLearningEngine(storage),projectLearning=createProjectLearningLoop(storage);
 let latestProjectIntelligence=null;
 function plan(catalog,{completed=[],maxTasks=100}={}){
  if(!Array.isArray(catalog)||catalog.length>MAX_CATALOG)throw new RangeError("Task catalog limit exceeded");
  const result=planTasks({tasks:catalog,completed,maxTasks});
  const existing=new Set(queue.list().map(x=>x.id)),queued=[];
  for(const task of result.tasks){if(existing.has(task.id))continue;const added=queue.add({id:task.id,title:task.title,description:task.description});queued.push(added.id);}
  return {...result,queuedIds:queued,queueSize:queue.list().length,advisoryOnly:true};
 }
 function replanBlocked({tasks=[],completed=[],detours=[],maxDetours=MAX_DETOURS,maxTasks=100}={}){
  if(!Array.isArray(detours)||detours.length>10)throw new RangeError("Detour input limit exceeded");
  const bounded=Math.min(MAX_DETOURS,Math.max(0,Math.floor(Number(maxDetours)||0)));
  const result=replanWithDetours({tasks,completed,detours:detours.slice(0,bounded),maxDetours:bounded,maxTasks});
  const queued=[],existing=new Set(queue.list().map(x=>x.id));
  for(const task of result.tasks)if(!existing.has(task.id)){queue.add({id:task.id,title:task.title,description:task.description});queued.push(task.id);}
  return {...result,queuedIds:queued,queueSize:queue.list().length,advisoryOnly:true};
 }
 function analyzeProject(options={}){latestProjectIntelligence=analyzeProjectIntelligence(options);return latestProjectIntelligence;}
 function suggestWork(options={}){return suggestProjectTasks(options.projectIntelligence||latestProjectIntelligence,options);}
 function planSuggestedWork(options={}){
  const discovery=suggestWork(options);
  const catalog=discovery.tasks.map(t=>({...t,risk:t.priority>=90?"high":t.priority>=70?"medium":"low",estimatedMinutes:t.category==="diagnostic"?45:30}));
  const planned=plan(catalog,{maxTasks:options.maxTasks||100});
  return {...planned,discovery:{metrics:discovery.metrics,generatedTasks:discovery.tasks.length},executionEnabled:false,advisoryOnly:true};
 }
 function selectWork(options={}){return selectNextWork({...options,projectIntelligence:options.projectIntelligence||latestProjectIntelligence});}
 async function recordProjectOutcome(input={}){return projectLearning.recordOutcome(input);}
 async function recordTaskOutcome(input={}){
  const taskId=clean(input.taskId,100),status=input.status;
  if(!safeId(taskId)||!["done","failed"].includes(status))throw new TypeError("Valid task id and terminal status required");
  if(status==="done"&&input.verified!==true)throw new Error("Task completion requires verification");
  const item=await projectLearning.recordOutcome({projectId:input.projectId,kind:input.kind||"repair",task:input.task||input.title||taskId,strategy:input.strategy||"",outcome:status==="done"?"success":"failure",verified:status==="done"&&input.verified===true,tags:input.tags,timestamp:input.timestamp});
  const current=queue.list().find(x=>x.id===taskId);
  if(current)queue.update(taskId,status);
  return {...item,taskId,queueUpdated:!!current};
 }
 async function recommendProjectStrategies(options={}){return projectLearning.recommendations(options);}
 async function projectLearningStats(options={}){return projectLearning.stats(options);}
 function setStatus(id,status){return queue.update(clean(id,100),status);}
 async function recordRepair(outcome){
  if(!outcome||outcome.outcome!=="success"||outcome.verified!==true)throw new Error("Only verified successful repairs may be learned");
  return learning.observe({...outcome,signature:clean(outcome.signature||outcome.error,400),strategy:clean(outcome.strategy,160),evidence:clean(outcome.evidence,500)});
 }
 async function recommendRepair(query,options={}){return learning.rank(clean(query,400),options);}
 async function report(){return {queue:queue.list(),learning:await learning.stats(),projectLearning:await projectLearning.stats(),safety:{planningAdvisory:true,executionEnabled:false,approvalRequiredForWrites:true}};}
 return Object.freeze({plan,replanBlocked,analyzeProject,suggestWork,planSuggestedWork,selectWork,recordProjectOutcome,recordTaskOutcome,recommendProjectStrategies,projectLearningStats,setStatus,recordRepair,recommendRepair,report,clearLearning:learning.clear,clearProjectLearning:projectLearning.clear});
}
