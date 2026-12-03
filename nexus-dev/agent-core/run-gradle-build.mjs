#!/usr/bin/env node
import path from "node:path";
import {pathToFileURL} from "node:url";
import {createNodeCommandHost} from "./node-command-host.js";
import {runGradleBuild} from "./node-gradle-build-runner.js";

function parse(argv){
 const out={approved:false,mode:"debug",sessionId:""};
 for(let i=0;i<argv.length;i++){
  const arg=argv[i];
  if(arg==="--approve"){out.approved=true;continue;}
  if(arg==="--workspace"||arg==="--session-id"||arg==="--mode"){
   const value=argv[++i];if(!value)throw new Error("Missing value for "+arg);
   if(arg==="--workspace")out.workspace=value;
   if(arg==="--session-id")out.sessionId=value;
   if(arg==="--mode")out.mode=value;
   continue;
  }
  throw new Error("Unknown argument: "+arg);
 }
 if(!out.workspace)throw new Error("--workspace is required");
 if(!out.sessionId)throw new Error("--session-id is required");
 if(!out.approved)throw new Error("Explicit approval required. Re-run with --approve after reviewing the project.");
 out.workspace=path.resolve(out.workspace);
 return out;
}
export async function main(argv=process.argv.slice(2)){
 const options=parse(argv);
 const host=createNodeCommandHost(options.workspace,{timeoutMs:20*60*1000,outputBytes:100000});
 const result=await runGradleBuild(host,options.workspace,options);
 process.stdout.write(JSON.stringify(result,null,2)+"\n");
 return result.ok?0:1;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
 main().then(code=>{process.exitCode=code;}).catch(error=>{
  process.stderr.write("NEXUS Gradle runner: "+String(error.message||error)+"\n");
  process.exitCode=2;
 });
}
