import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,mkdir,writeFile,rm,symlink} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {runGradleBuild,GRADLE_RUNNER_LIMITS} from "./node-gradle-build-runner.js";

function minimalApk(){
 const name=Buffer.from("AndroidManifest.xml"),data=Buffer.from([1,2,3,4]);
 const local=Buffer.alloc(30+name.length+data.length);
 local.writeUInt32LE(0x04034b50,0);local.writeUInt16LE(20,4);local.writeUInt32LE(0,14);
 local.writeUInt32LE(data.length,18);local.writeUInt32LE(data.length,22);local.writeUInt16LE(name.length,26);
 name.copy(local,30);data.copy(local,30+name.length);
 const central=Buffer.alloc(46+name.length);
 central.writeUInt32LE(0x02014b50,0);central.writeUInt16LE(20,4);central.writeUInt16LE(20,6);
 central.writeUInt32LE(0,16);central.writeUInt32LE(data.length,20);central.writeUInt32LE(data.length,24);
 central.writeUInt16LE(name.length,28);name.copy(central,46);
 const end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(1,8);end.writeUInt16LE(1,10);
 end.writeUInt32LE(central.length,12);end.writeUInt32LE(local.length,16);
 return Buffer.concat([local,central,end]);
}
async function workspace(t){
 const root=await mkdtemp(path.join(os.tmpdir(),"nexus-gradle-"));
 t.after(()=>rm(root,{recursive:true,force:true}));
 await mkdir(path.join(root,"gradle/wrapper"),{recursive:true});
 for(const file of ["settings.gradle","gradlew","gradle/wrapper/gradle-wrapper.jar","gradle/wrapper/gradle-wrapper.properties"])await writeFile(path.join(root,file),"fixture");
 await mkdir(path.join(root,"app/build/outputs/apk/debug"),{recursive:true});
 return root;
}

test("requires explicit approval before invoking the connected host",async t=>{
 const root=await workspace(t);let calls=0;
 await assert.rejects(runGradleBuild({root,run:async()=>{calls++;return {exitCode:0};}},root,{sessionId:"s1"}),/approval/);
 assert.equal(calls,0);
});

test("rejects a host not bound to the selected workspace",async t=>{
 const root=await workspace(t),other=await mkdtemp(path.join(os.tmpdir(),"nexus-other-"));
 t.after(()=>rm(other,{recursive:true,force:true}));
 await assert.rejects(runGradleBuild({root:other,run:async()=>({exitCode:0})},root,{approved:true,sessionId:"s2"}),/not bound/);
});

test("runs only the fixed Gradle wrapper task and verifies a real APK ZIP manifest",async t=>{
 const root=await workspace(t);let command;
 const host={root,run:async request=>{command=request;await writeFile(path.join(root,"app/build/outputs/apk/debug/app-debug.apk"),minimalApk());return {exitCode:0,stdout:"BUILD SUCCESSFUL",stderr:"",timedOut:false};}};
 const result=await runGradleBuild(host,root,{approved:true,sessionId:"s3"});
 assert.equal(command.executable,"./gradlew");
 assert.deepEqual(command.args,["--no-daemon","--stacktrace",":app:assembleDebug"]);
 assert.equal(result.ok,true);assert.equal(result.session.state,"succeeded");
 assert.equal(result.artifact.manifestVerified,true);assert.equal(result.artifact.entries,1);
});

test("never reports success when Gradle fails or APK verification fails",async t=>{
 const root=await workspace(t);
 const failed=await runGradleBuild({root,run:async()=>({exitCode:1,stdout:"BUILD FAILED",stderr:"",timedOut:false})},root,{approved:true,sessionId:"s4"});
 assert.equal(failed.ok,false);assert.equal(failed.session.state,"failed");assert.equal(failed.artifact,null);
 const missing=await runGradleBuild({root,run:async()=>({exitCode:0,stdout:"BUILD SUCCESSFUL",stderr:"",timedOut:false})},root,{approved:true,sessionId:"s5"});
 assert.equal(missing.ok,false);assert.equal(missing.session.state,"failed");assert.equal(missing.artifact,null);
});

test("rejects a Gradle wrapper symlink that escapes the workspace",async t=>{
 const root=await workspace(t),outside=await mkdtemp(path.join(os.tmpdir(),"nexus-wrapper-outside-"));
 t.after(()=>rm(outside,{recursive:true,force:true}));
 await rm(path.join(root,"gradlew"));
 await writeFile(path.join(outside,"gradlew"),"outside");
 await symlink(path.join(outside,"gradlew"),path.join(root,"gradlew"));
 await assert.rejects(runGradleBuild({root,run:async()=>({exitCode:0})},root,{approved:true,sessionId:"s6"}),/resolves outside/);
});

test("rejects a successful Gradle exit when the artifact is not a valid APK ZIP",async t=>{
 const root=await workspace(t);
 const host={root,run:async()=>{await writeFile(path.join(root,"app/build/outputs/apk/debug/app-debug.apk"),"not an apk");return {exitCode:0,stdout:"BUILD SUCCESSFUL",stderr:"",timedOut:false};}};
 const result=await runGradleBuild(host,root,{approved:true,sessionId:"s7"});
 assert.equal(result.ok,false);assert.equal(result.session.state,"failed");assert.equal(result.artifact,null);
 assert.match(result.error,/ZIP\/APK/);
});

test("keeps build timeout and modes bounded",()=>{
 assert.equal(GRADLE_RUNNER_LIMITS.maxTimeoutMs,20*60*1000);
 assert.deepEqual(GRADLE_RUNNER_LIMITS.allowedModes,["debug"]);
});
