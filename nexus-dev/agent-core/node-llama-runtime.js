import {spawn} from "node:child_process";
import path from "node:path";
import {validateLocalRuntimeConfig} from "./local-runtime-setup.js";
/** Local llama.cpp runtime adapter. Invokes an installed llama-cli with stdin prompt; no network. */
export function createLlamaCppRuntime(config,{timeoutMs=180000,outputBytes=16000}={}){
 if(!Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>300000)throw new RangeError("Invalid runtime timeout");
 if(!Number.isInteger(outputBytes)||outputBytes<256||outputBytes>1048576)throw new RangeError("Invalid runtime output limit");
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
   let stdout=[],stderr=[],size=0,finished=false,timedOut=false,timer=null,killTimer=null;
   const collect=(stream,target)=>stream.on("data",chunk=>{const remain=outputBytes-size;if(remain<=0)return;const part=chunk.subarray(0,remain);target.push(part);size+=part.length;});
   collect(child.stdout,stdout);collect(child.stderr,stderr);
   const clearTimers=()=>{if(timer)clearTimeout(timer);if(killTimer)clearTimeout(killTimer);};
   timer=setTimeout(()=>{timedOut=true;child.kill("SIGTERM");killTimer=setTimeout(()=>{if(!finished)child.kill("SIGKILL");},2000);},timeoutMs);
   child.on("error",e=>{clearTimers();if(!finished){finished=true;reject(e);}});
   child.on("close",(exitCode,signal)=>{clearTimers();if(finished)return;finished=true;const out=Buffer.concat(stdout).toString("utf8"),err=Buffer.concat(stderr).toString("utf8");if(timedOut)reject(new Error("Local model timeout"));else if(exitCode!==0)reject(new Error("llama-cli failed: "+err.slice(0,2000)));else resolve({text:out.trim(),offline:true,networkAllowed:false,signal});});
   child.stdin.on("error",e=>{if(e.code!=="EPIPE"&&size<outputBytes){const part=Buffer.from(String(e.message).slice(0,200),"utf8").subarray(0,outputBytes-size);stderr.push(part);size+=part.length;}});
   child.stdin.end(prompt);
  });
 }
 return Object.freeze({generate,offline:true,networkAllowed:false,networkEnabled:false,modelPath:model,contextSize:context,outputTokens:tokens});
}
