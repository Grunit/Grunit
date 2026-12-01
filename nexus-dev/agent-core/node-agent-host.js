import {createNodeAgentWorkspace} from "./node-agent-workspace.js";
import {createNodeCommandHost} from "./node-command-host.js";
import {createCommandRunner} from "./command-runner.js";
import {createProjectVerifier} from "./project-verifier.js";
/** Composition of filesystem, subprocess, and predefined verification hosts. */
export function createNodeAgentHost(workspaceRoot,{approval,commandLimits={}}={}){
 if(typeof approval!=="function")throw new TypeError("approval callback required");
 const workspace=createNodeAgentWorkspace(workspaceRoot,{approval});
 const commandHost=createNodeCommandHost(workspaceRoot,commandLimits);
 const runCommand=createCommandRunner({hostRun:commandHost.run,approval,limits:commandLimits});
 const verifyProject=createProjectVerifier(runCommand);
 return Object.freeze({workspace,commandHost,runCommand,verifyProject});
}
