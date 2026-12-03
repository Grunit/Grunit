import {stat,readFile,realpath} from "node:fs/promises";
import path from "node:path";
import {createBuildSession,transitionBuildSession,appendBuildLog} from "./build-session.js";

const TASKS=Object.freeze({debug:":app:assembleDebug"});
const MAX_BUILD_MS=20*60*1000;
const MAX_ARTIFACT_BYTES=1024*1024*1024;

async function requireFile(file,label,root){
 let info;try{info=await stat(file);}catch{throw new Error(label+" is missing");}
 if(!info.isFile()||info.size<=0)throw new Error(label+" is not a non-empty file");
 if(root){const resolved=await realpath(file),base=await realpath(root);if(!resolved.startsWith(base+(base.endsWith("/")?"":"/")))throw new Error(label+" resolves outside the selected workspace");}
 return info;
}
async function verifyApk(file,root){
 const resolved=await realpath(file),base=await realpath(root);
 if(!resolved.startsWith(base+path.sep))throw new Error("APK artifact escaped the selected workspace");
 const info=await requireFile(resolved,"APK artifact");
 if(info.size>MAX_ARTIFACT_BYTES)throw new Error("APK artifact exceeds the 1 GiB verification limit");
 const handle=await import("node:fs/promises").then(m=>m.open(resolved,"r"));
 try{
  const head=Buffer.alloc(4);await handle.read(head,0,4,0);
  if(head.toString("hex")!=="504b0304")throw new Error("Artifact is not a ZIP/APK file");
  const tailLength=Math.min(info.size,65557),tail=Buffer.alloc(tailLength);
  await handle.read(tail,0,tailLength,info.size-tailLength);
  let eocd=-1;for(let i=tail.length-22;i>=Math.max(0,tail.length-65557);i--){if(tail.readUInt32LE(i)===0x06054b50){eocd=i;break;}}
  if(eocd<0)throw new Error("APK ZIP central directory is missing");
  const centralOffset=tail.readUInt32LE(eocd+16),centralSize=tail.readUInt32LE(eocd+12);
  if(centralOffset+centralSize>info.size||centralSize>64*1024*1024)throw new Error("APK central directory bounds are invalid");
  const central=Buffer.alloc(centralSize);await handle.read(central,0,centralSize,centralOffset);
  let offset=0,manifest=false,entries=0;
  while(offset+46<=central.length&&central.readUInt32LE(offset)===0x02014b50){
   const nameLen=central.readUInt16LE(offset+28),extraLen=central.readUInt16LE(offset+30),commentLen=central.readUInt16LE(offset+32);
   const end=offset+46+nameLen+extraLen+commentLen;if(end>central.length)throw new Error("APK central directory entry is truncated");
   const name=central.toString("utf8",offset+46,offset+46+nameLen);
   if(name==="AndroidManifest.xml")manifest=true;
   entries++;offset=end;
  }
  if(offset!==central.length||entries!==tail.readUInt16LE(eocd+10))throw new Error("APK central directory entry count is inconsistent");
  if(!manifest||entries===0)throw new Error("APK does not contain AndroidManifest.xml");
  return {path:resolved,size:info.size,entries,manifestVerified:true};
 }finally{await handle.close();}
}

export async function runGradleBuild(host,workspaceRoot,options={}){
 if(options.approved!==true)throw new Error("Explicit user approval is required before running Gradle");
 if(!host||typeof host.run!=="function"||!host.root)throw new Error("A connected Node command host is required; Android WebView cannot run Gradle");
 const root=await realpath(workspaceRoot),hostRoot=await realpath(host.root);
 if(root!==hostRoot)throw new Error("Command host is not bound to the selected workspace");
 const mode=String(options.mode||"debug");
 if(!Object.prototype.hasOwnProperty.call(TASKS,mode))throw new Error("Unsupported build mode");
 await requireFile(path.join(root,"settings.gradle"),"settings.gradle",root);
 await requireFile(path.join(root,"gradlew"),"Gradle wrapper",root);
 await requireFile(path.join(root,"gradle/wrapper/gradle-wrapper.jar"),"Gradle wrapper JAR",root);
 await requireFile(path.join(root,"gradle/wrapper/gradle-wrapper.properties"),"Gradle wrapper properties",root);
 const sessionId=String(options.sessionId||"").trim();if(!sessionId)throw new Error("Build session id is required");
 let session=transitionBuildSession(createBuildSession({id:sessionId}),"preparing");
 session=transitionBuildSession(session,"running");
 let result;
 try{
  result=await host.run({executable:"./gradlew",args:["--no-daemon","--stacktrace",TASKS[mode]],timeoutMs:Math.min(MAX_BUILD_MS,Math.max(1000,Number(options.timeoutMs)||MAX_BUILD_MS))},{outputBytes:100000});
  session=appendBuildLog(session,String(result.stdout||"")+"\n"+String(result.stderr||""));
  if(result.timedOut||result.exitCode!==0){
   session=transitionBuildSession(session,"failed",{reason:result.timedOut?"Gradle build timed out":"Gradle exited with code "+result.exitCode});
   return {ok:false,session,exitCode:result.exitCode,timedOut:!!result.timedOut,log:session.log,artifact:null};
  }
  session=transitionBuildSession(session,"verifying");
  const artifact=await verifyApk(path.join(root,"app/build/outputs/apk/debug/app-debug.apk"),root);
  session=transitionBuildSession(session,"succeeded",{artifact:artifact.path});
  return {ok:true,session,exitCode:0,log:session.log,artifact};
 }catch(error){
  if(session.state==="running"||session.state==="preparing")session=transitionBuildSession(session,"failed",{reason:String(error.message||error)});
  else if(session.state==="verifying")session=transitionBuildSession(session,"failed",{reason:String(error.message||error)});
  return {ok:false,session,exitCode:result?.exitCode??null,log:session.log,artifact:null,error:String(error.message||error)};
 }
}

export const GRADLE_RUNNER_LIMITS=Object.freeze({maxTimeoutMs:MAX_BUILD_MS,maxArtifactBytes:MAX_ARTIFACT_BYTES,allowedModes:Object.keys(TASKS)});
