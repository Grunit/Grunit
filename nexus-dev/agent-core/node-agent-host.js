import {createNodeAgentWorkspace} from "./node-agent-workspace.js";
import {createNodeCommandHost} from "./node-command-host.js";
import {createCommandRunner} from "./command-runner.js";
import {createProjectVerifier} from "./project-verifier.js";
/** Composition of filesystem, subprocess, and predefined verification hosts. */
export function createNodeAgentHost(workspaceRoot,{approval,commandLimits={}}={}){
 if(typeof approval!=="function")throw new TypeError("approval callback required");
 const workspace=createNodeAgentWorkspace(workspaceRoot,{approval});
 const pendingApprovals=new Map();
 const fingerprint=request=>JSON.stringify([request.executable,request.args,request.timeoutMs]);
 // The runner creates a one-use approval ticket; raw command-host access has no ticket and fails closed.
 const commandHost=createNodeCommandHost(workspaceRoot,{
  ...commandLimits,
  authorizeCommand:async request=>{
   const key=fingerprint(request),count=pendingApprovals.get(key)||0;
   if(count<1)return false;
   if(count===1)pendingApprovals.delete(key);else pendingApprovals.set(key,count-1);
   return true;
  }
 });
 const approveAndTicket=async command=>{
  if(await approval(command)!==true)return false;
  const key=fingerprint(command);
  pendingApprovals.set(key,(pendingApprovals.get(key)||0)+1);
  return true;
 };
 const runCommand=createCommandRunner({hostRun:commandHost.run,approval:approveAndTicket,limits:commandLimits});
 const verifyProject=createProjectVerifier(runCommand);
 return Object.freeze({workspace,commandHost,runCommand,verifyProject});
}
