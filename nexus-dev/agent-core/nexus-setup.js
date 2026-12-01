import {spawn} from "node:child_process";
import {stat} from "node:fs/promises";
import path from "node:path";

const DEFAULT_TIMEOUT=5000;
const PROBES=[
  {id:"llamaCpp", executable:"llama-cli", args:["--version"], required:false, label:"llama.cpp CLI"},
  {id:"java", executable:"java", args:["-version"], required:false, label:"Java (Android builds)"},
  {id:"gradle", executable:"gradle", args:["--version"], required:false, label:"Gradle (optional if wrapper exists)"},
];

export function parseSetupArgs(args=[]) {
  const flags=new Set(args);
  return Object.freeze({json:flags.has("--json"), help:flags.has("--help")||flags.has("-h")});
}

export function runProbe(executable,args=[],{timeoutMs=DEFAULT_TIMEOUT}={}) {
  return new Promise(resolve=>{
    let settled=false;
    const finish=result=>{if(settled)return;settled=true;resolve(result);};
    let child;
    try { child=spawn(executable,args,{shell:false,windowsHide:true,stdio:["ignore","pipe","pipe"],env:{PATH:process.env.PATH||"",HOME:process.env.HOME||""}}); }
    catch(error){finish({ok:false,error:error.message});return;}
    let output="";
    const collect=stream=>stream.on("data",chunk=>{if(output.length<2000)output+=chunk.toString("utf8").slice(0,2000-output.length);});
    collect(child.stdout);collect(child.stderr);
    const timer=setTimeout(()=>{child.kill("SIGTERM");finish({ok:false,error:"timeout",output});},Math.max(100,Math.min(timeoutMs,15000)));
    child.on("error",error=>{clearTimeout(timer);finish({ok:false,error:error.code||error.message,output});});
    child.on("close",(code)=>{clearTimeout(timer);finish({ok:code===0,exitCode:code,output:output.trim()});});
  });
}

export async function inspectEnvironment({nodeVersion=process.versions.node,probe=runProbe,statPath=stat,modelPath=""}={}) {
  const checks=[];
  const major=Number(String(nodeVersion).split(".")[0]);
  checks.push({id:"node",label:"Node.js",ok:Number.isInteger(major)&&major>=20,detail:String(nodeVersion),required:true});
  for(const item of PROBES){
    const result=await probe(item.executable,item.args);
    checks.push({id:item.id,label:item.label,ok:!!result.ok,detail:result.output||result.error||"not found",required:item.id==="llamaCpp"});
  }
  if(modelPath){
    try{
      const info=await statPath(path.resolve(modelPath));
      checks.push({id:"model",label:"Local model file",ok:info.isFile()&&info.size>0,detail:info.isFile()?String(info.size)+" bytes":"not a regular file",required:true});
    }catch{checks.push({id:"model",label:"Local model file",ok:false,detail:"file not found or inaccessible",required:true});}
  }else checks.push({id:"model",label:"Local model file",ok:false,detail:"model path not configured",required:true});
  const requiredOk=checks.filter(x=>x.required).every(x=>x.ok);
  return Object.freeze({ready:requiredOk,offlineOnly:true,checks});
}

export function formatSetupReport(report) {
  const lines=["NEXUS DEV — environment check",`Overall: ${report.ready?"READY FOR LOCAL MODEL CONFIGURATION":"SETUP INCOMPLETE"}`,"Network downloads: disabled"];
  for(const item of report.checks)lines.push(`${item.ok?"[OK]":"[MISSING]"} ${item.label}: ${item.detail}`);
  lines.push("Note: this report checks prerequisites only; it does not install software, download models, or run project builds.");
  return lines.join("\n");
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const options=parseSetupArgs(process.argv.slice(2));
  if(options.help) {
    process.stdout.write("Usage: node nexus-setup.js [--json] [--help]\\n");
  } else {
    const report=await inspectEnvironment({modelPath:process.env.NEXUS_MODEL_PATH||""});
    process.stdout.write(options.json?JSON.stringify(report,null,2)+"\\n":formatSetupReport(report)+"\\n");
    if(!report.ready)process.exitCode=1;
  }
}
