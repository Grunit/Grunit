import { createTaskQueue } from "./project-task-queue.js";
import { createCommandRunner } from "./command-runner.js";
import { createAgentSession } from "./agent-session.js";
import { runCodingPipeline } from "./coding-pipeline.js";
import { createWorkspaceManager } from "./workspace-manager.js";
import { applyFileOperations } from "./patch-apply.js";
import { validatePlan, validateProposal } from "./pipeline-contract.js";
import { inspectWorkspaceIntelligence } from "./workspace-intelligence.js";
import { selectAdaptiveTests } from "./test-selection-engine.js";
const TEST_FILE=/(?:\.test|\.spec)\.[jt]sx?$|Test\.java$|_test\.py$/i;
function changedPathsFrom(applied){
 const rows=Array.isArray(applied?.results)?applied.results:[];
 return [...new Set(rows.map(x=>x?.path).filter(x=>typeof x==="string"))].slice(0,100);
}
function testCatalogFrom(context){
 const edges=context.projectIntelligence?.codeAnalysis?.edges||[];
 return context.files.filter(x=>TEST_FILE.test(x.path)).slice(0,500).map(x=>({
  id:x.path,path:x.path,targets:edges.filter(e=>e.from===x.path).map(e=>e.to).slice(0,50),tags:["discovered"]
 }));
}
/** Composition root. Adapters perform real I/O; this facade only wires modules. */
export function createNexusCore(adapters = {}) {
 const required=["storage","workspace","plan","propose","review","runTests","applyOperations","approve","commandHost"];
 for(const key of required) if(!adapters[key]) throw new TypeError("Missing host adapter: "+key);
 const queue=createTaskQueue({storage:adapters.storage});
 const workspace=createWorkspaceManager(adapters.workspace,adapters.workspaceOptions);
 const runCommand=createCommandRunner({hostRun:adapters.commandHost,approval:adapters.approve,limits:adapters.commandLimits});
 const applyApprovedOperations=operations=>applyFileOperations(adapters.applyOperations,operations,true,adapters.patchOptions);
 const applyOperations=async operations=>{const approved=await adapters.approve({capability:"file_changes",operations});if(approved!==true) return {status:"denied"};return applyApprovedOperations(operations);};
 const inspectWorkspace=async options=>inspectWorkspaceIntelligence(workspace,options);
 const runTests=async(plan,applied)=>{
  const changedPaths=changedPathsFrom(applied);
  const context=await inspectWorkspace({changedPaths});
  const impact=context.projectIntelligence.dependencyImpact;
  const catalogValue=typeof adapters.testCatalog==="function"?await adapters.testCatalog(context):Array.isArray(adapters.testCatalog)?adapters.testCatalog:testCatalogFrom(context);
  const selection=selectAdaptiveTests({changedFiles:changedPaths,affectedFiles:impact.affectedFiles,suggestedTests:impact.suggestedTests,testCatalog:Array.isArray(catalogValue)?catalogValue.slice(0,500):[],regressionRisk:adapters.regressionRisk||{}});
  const verification={changedPaths,impact,selection,sourceScan:context.sourceScan,advisoryOnly:true};
  return adapters.runTests({...plan,verification},applied);
 };
 return Object.freeze({
  queue,workspace,runCommand,inspectWorkspace,
  createSession:(sessionOptions)=>createAgentSession(sessionOptions),
  applyOperations,
  runTask:async(task,options={})=>runCodingPipeline({
   analyze:async()=>inspectWorkspace(),
   plan:async(text,analysis)=>validatePlan(await adapters.plan(text,analysis)),
   propose:async(text,plan,analysis)=>validateProposal(await adapters.propose(text,plan,analysis)),
   apply:applyApprovedOperations,
   test:runTests,
   review:adapters.review,
   proposeRepair:adapters.proposeRepair
  },task,{...options,approved:false,approveProposal:async request=>adapters.approve({capability:"file_changes",task:request.task,plan:request.plan,proposal:request.proposal})})
 });
}
