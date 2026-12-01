import { createTaskQueue } from "./project-task-queue.js";
import { createCommandRunner } from "./command-runner.js";
import { createAgentSession } from "./agent-session.js";
import { runCodingPipeline } from "./coding-pipeline.js";
import { createWorkspaceManager } from "./workspace-manager.js";
import { applyFileOperations } from "./patch-apply.js";
import { validatePlan, validateProposal } from "./pipeline-contract.js";

/** Composition root. Adapters perform real I/O; this facade only wires modules. */
export function createNexusCore(adapters = {}) {
 const required=["storage","workspace","plan","propose","review","runTests","applyOperations","approve","commandHost"];
 for(const key of required) if(!adapters[key]) throw new TypeError("Missing host adapter: "+key);
 const queue=createTaskQueue({storage:adapters.storage});
 const workspace=createWorkspaceManager(adapters.workspace,adapters.workspaceOptions);
 const runCommand=createCommandRunner({hostRun:adapters.commandHost,approval:adapters.approve,limits:adapters.commandLimits});
 const applyApprovedOperations=operations=>applyFileOperations(adapters.applyOperations,operations,true,adapters.patchOptions);
 const applyOperations=async operations=>{const approved=await adapters.approve({capability:"file_changes",operations});if(approved!==true) return {status:"denied"};return applyApprovedOperations(operations);};
 return Object.freeze({
  queue,workspace,runCommand,
  createSession:(sessionOptions)=>createAgentSession(sessionOptions),
  applyOperations,
  runTask:async(task,options={})=>runCodingPipeline({
   analyze:async text=>workspace.list(),
   plan:async(text,analysis)=>validatePlan(await adapters.plan(text,analysis)),
   propose:async(text,plan,analysis)=>validateProposal(await adapters.propose(text,plan,analysis)),
   apply:applyApprovedOperations,
   test:adapters.runTests,
   review:adapters.review,
   proposeRepair:adapters.proposeRepair
  },task,{...options,approved:false,approveProposal:async request=>adapters.approve({capability:"file_changes",task:request.task,plan:request.plan,proposal:request.proposal})})
 });
}
