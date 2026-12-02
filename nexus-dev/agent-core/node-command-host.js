import {spawn} from "node:child_process";
import path from "node:path";
const ALLOWED=new Set(["node","npm","npx","python","python3","pytest","git","gradle","./gradlew"]);
const DENIED=/\b(rm\s+-rf|sudo|shutdown|reboot|mkfs|dd\s+if=|curl\s+.*\|\s*(sh|bash)|wget\s+.*\|\s*(sh|bash))\b/i;
export function createNodeCommandHost(workspaceRoot,{timeoutMs=120000,outputBytes=20000}={}){
 if(!workspaceRoot)throw new TypeError("workspace root required");
 const root=path.resolve(workspaceRoot);
 async function run(command,{outputBytes:cap=outputBytes}={}){
  if(!command||!ALLOWED.has(command.executable))throw new Error("Executable denied");
  if(!Array.isArray(command.args)||command.args.some(a=>typeof a!=="string"||a.includes("\0")))throw new Error("Invalid arguments");
  if(command.args.some(a=>DENIED.test(a)))throw new Error("Dangerous command pattern denied");
  const cwd=root,limit=Math.max(1,Math.min(outputBytes,cap)),timeout=Math.max(1,Math.min(timeoutMs,command.timeoutMs||timeoutMs));
  return await new Promise((resolve,reject)=>{
   const child=spawn(command.executable,command.args,{cwd, shell:false, windowsHide:true, env:{PATH:process.env.PATH||"",HOME:process.env.HOME||"",TMPDIR:process.env.TMPDIR||"/tmp"}});
   let stdout="",stderr="",bytes=0,timedOut=false,closed=false;
   const collect=(stream,target)=>stream.on("data",chunk=>{if(bytes>=limit)return;const remaining=limit-bytes;const kept=chunk.subarray(0,remaining);let decoded=kept.toString("utf8");while(decoded&&Buffer.byteLength(decoded)>kept.length)decoded=decoded.slice(0,-1);target(decoded);bytes+=kept.length;});
   collect(child.stdout,t=>stdout+=t);collect(child.stderr,t=>stderr+=t);
   const timer=setTimeout(()=>{timedOut=true;child.kill("SIGTERM");setTimeout(()=>{if(!closed)child.kill("SIGKILL");},1000);},timeout);
   child.on("error",err=>{clearTimeout(timer);reject(err);});
   child.on("close",(exitCode,signal)=>{closed=true;clearTimeout(timer);resolve({exitCode:timedOut?124:(exitCode??1),signal, timedOut,stdout,stderr});});
  });
 }
 return Object.freeze({run,root});
}
