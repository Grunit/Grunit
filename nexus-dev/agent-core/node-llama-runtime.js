import {spawn} from "node:child_process";
import path from "node:path";
import {validateLocalRuntimeConfig} from "./local-runtime-setup.js";
/** Local llama.cpp runtime adapter. Invokes an installed llama-cli with stdin prompt; no network. */
export function createLlamaCppRuntime(config,{timeoutMs=180000,outputBytes=16000}={}){
 const validated=validateLocalRuntimeConfig({...config,runtime:"llama.cpp"});
 const model=path.resolve(validated.modelPath);
 if(config.workspaceRoot){const root=path.resolve(config.workspaceRoot);if(model!==root&&!model.startsWith(root+path.sep))throw new Error("Model path must be inside configured workspace");}
 const executable=String(config.executable||"llama-cli");
 if(!/^[A-Za-z0-9._-]+$/.test(executable))throw new Error("Invalid runtime executable");
 const context=validated.contextSize,tokens=validated.outputTokens;
 async function generate(request){
  const prompt=typeof request==="string"?request:String(request?.prompt||"");
  if(!prompt||prompt.length>48000)throw new RangeError("Prompt length invalid");
  const args=["-m",model,"-c",String(context),"-n",String(tokens),"--temp","0.2","--no-display-prompt"];
  return await new Promise((resolve,reject)=>{
   const child=spawn(executable,args,{shell:false,windowsHide:true,stdio:["pipe","pipe","pipe"],env:{PATH:process.env.PATH||"",HOME:process.env.HOME||"",TMPDIR:process.env.TMPDIR||"/tmp"}});
   let stdout="",stderr="",size=0,finished=false,timedOut=false;
   const collect=(stream,target)=>stream.on("data",chunk=>{if(size>=outputBytes)return;const s=chunk.toString("utf8"),remain=outputBytes-size,part=s.slice(0,remain);target(part);size+=Buffer.byteLength(part);});
   collect(child.stdout,s=>stdout+=s);collect(child.stderr,s=>stderr+=s);
   const timer=setTimeout(()=>{timedOut=true;child.kill("SIGTERM");},Math.min(timeoutMs,300000));
   child.on("error",e=>{clearTimeout(timer);if(!finished){finished=true;reject(e);}});
   child.on("close",(exitCode,signal)=>{clearTimeout(timer);if(finished)return;finished=true;if(timedOut)reject(new Error("Local model timeout"));else if(exitCode!==0)reject(new Error("llama-cli failed: "+stderr.slice(0,2000)));else resolve({text:stdout.trim(),offline:true,networkAllowed:false,signal});});
   child.stdin.on("error",e=>{if(e.code!=="EPIPE")stderr+=String(e.message).slice(0,200);});
   child.stdin.end(prompt);
  });
 }
 return Object.freeze({generate,offline:true,networkAllowed:false,networkEnabled:false,modelPath:model,contextSize:context,outputTokens:tokens});
}
