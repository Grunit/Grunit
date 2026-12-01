import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,writeFile,chmod,rm} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {createLlamaCppRuntime} from "./node-llama-runtime.js";

const baseConfig={modelPath:"./model.gguf",contextSize:4096,outputTokens:512};

async function withFakeCli(script,run){
 const dir=await mkdtemp(path.join(os.tmpdir(),"nexus-llama-test-"));
 const executable=path.join(dir,"llama-cli");
 const oldPath=process.env.PATH;
 try{
  await writeFile(executable,"#!/bin/sh\n"+script,{mode:0o700});
  await chmod(executable,0o700);
  process.env.PATH=dir+path.delimiter+(oldPath||"");
  return await run();
 }finally{
  if(oldPath===undefined)delete process.env.PATH;else process.env.PATH=oldPath;
  await rm(dir,{recursive:true,force:true});
 }
}

test("runtime configuration requires local model path and bounded context",()=>{
 assert.throws(()=>createLlamaCppRuntime({modelPath:"",contextSize:4096,outputTokens:512}),/model path/i);
 assert.throws(()=>createLlamaCppRuntime({modelPath:"../model.gguf",contextSize:4096,outputTokens:512}),/Invalid model path/);
});

test("runtime enforces prompt size before process launch",async()=>{
 const r=createLlamaCppRuntime(baseConfig);
 await assert.rejects(r.generate("x".repeat(48001)),/Prompt length/);
});

test("runtime rejects unsafe timeout and output limits",()=>{
 assert.throws(()=>createLlamaCppRuntime(baseConfig,{timeoutMs:0}),/timeout/i);
 assert.throws(()=>createLlamaCppRuntime(baseConfig,{timeoutMs:300001}),/timeout/i);
 assert.throws(()=>createLlamaCppRuntime(baseConfig,{outputBytes:0}),/output limit/i);
 assert.throws(()=>createLlamaCppRuntime(baseConfig,{outputBytes:1048577}),/output limit/i);
});

test("runtime invokes local CLI and returns bounded stdout",async()=>{
 await withFakeCli("cat >/dev/null\nprintf '%512s' '' | tr ' ' x\n",async()=>{
  const runtime=createLlamaCppRuntime(baseConfig,{outputBytes:256});
  const result=await runtime.generate("hello local model");
  assert.equal(result.text,"x".repeat(256));
  assert.equal(result.offline,true);
  assert.equal(result.networkAllowed,false);
 });
});

test("runtime terminates a model process that exceeds its timeout",async()=>{
 await withFakeCli("cat >/dev/null\nsleep 5\nprintf late\n",async()=>{
  const runtime=createLlamaCppRuntime(baseConfig,{timeoutMs:50});
  await assert.rejects(runtime.generate("slow prompt"),/Local model timeout/);
 });
});

test("runtime reports a missing local executable without hanging",async()=>{
 await withFakeCli("exit 0\n",async()=>{
  const runtime=createLlamaCppRuntime({...baseConfig,executable:"nexus-missing-llama-cli"});
  await assert.rejects(runtime.generate("prompt"),/ENOENT/);
 });
});
