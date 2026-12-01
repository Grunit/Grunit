import { createTaskQueue } from "./project-task-queue.js";
import { createCommandRunner } from "./command-runner.js";
import { createAgentSession } from "./agent-session.js";
import { createCodingPipeline } from "./coding-pipeline.js";
import { createWorkspaceManager } from "./workspace-manager.js";
import { createPatchApplier } from "./patch-apply.js";

/** Composition root. Host adapters are mandatory and remain responsible for real I/O. */
export function createNexusCore(adapters = {}) {
 const required=["storage","workspace","plan","propose","review","runTests","applyPatch","approve","commandHost"];
 for(const key of required) if(!adapters[key]) throw new TypeError("Missing host adapter: "+key);
 const queue=createTaskQueue({storage:adapters.storage});
 const session=createAgentSession(adapters.sessionOptions);
 const workspace=createWorkspaceManager(adapters.workspace);
 const patchApplier=createPatchApplier(adapters.applyPatch);
 const runCommand=createCommandRunner({hostRun:adapters.commandHost,approval:adapters.approve,limits:adapters.commandLimits});
 const pipeline=createCodingPipeline({
  analyze:async task=>workspace.list(),
  plan:adapters.plan, propose:adapters.propose, approve:adapters.approve,
  apply:adapters.applyPatch, test:adapters.runTests, review:adapters.review,
  repair:adapters.repair
 });
 return Object.freeze({queue,session,workspace,patchApplier,runCommand,pipeline});
}
