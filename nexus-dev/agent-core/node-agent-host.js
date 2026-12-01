import {createNodeAgentWorkspace} from "./node-agent-workspace.js";
import {createNodeCommandHost} from "./node-command-host.js";
import {createCommandRunner} from "./command-runner.js";
/** Composition of filesystem and subprocess hosts. All mutations and commands require approval. */
export function createNodeAgentHost(workspaceRoot,{approval,commandLimits={}}={}){
 if(typeof approval!=="function")throw new TypeError("approval callback required");
 const workspace=createNodeAgentWorkspace(workspaceRoot,{approval});
 const commandHost=createNodeCommandHost(workspaceRoot,commandLimits);
 const runCommand=createCommandRunner({hostRun:commandHost.run,approval,limits:commandLimits});
 return Object.freeze({workspace,commandHost,runCommand});
}
