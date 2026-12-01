import test from "node:test";import assert from "node:assert/strict";
import {executeApprovedCommand,validateCommandRequest,getCommandExecutorLimits} from "./command-executor.js";
test("rejects commands outside allowlist and malformed argv",()=>{
 assert.equal(validateCommandRequest({executable:"bash",args:["-c","x"]}).ok,false);
 assert.equal(validateCommandRequest({executable:"node",args:"script.js"}).ok,false);
 assert.equal(validateCommandRequest({executable:"node",args:["a\0b"]}).ok,false);
});
test("approval required and delegates argv without shell string",async()=>{
 let seen;const host={execute:async r=>(seen=r,{exitCode:0,stdout:"ok"})};
 await assert.rejects(executeApprovedCommand(host,{executable:"node",args:["--test"]}),/approval_required/);
 const result=await executeApprovedCommand(host,{executable:"node",args:["--test"],timeoutMs:999999},true,{cwd:"workspace"});
 assert.deepEqual(seen.args,["--test"]);assert.equal(seen.timeoutMs,getCommandExecutorLimits().maxTimeoutMs);
 assert.equal(result.exitCode,0);assert.equal(result.verifiedByHost,true);
});
test("caps outputs and requires valid host exit code",async()=>{
 const host={execute:async()=>({exitCode:1,stderr:"z".repeat(20000)})};
 const result=await executeApprovedCommand(host,{executable:"npm",args:["test"]},true);
 assert.equal(result.stderr.length,getCommandExecutorLimits().maxOutputLength);
 await assert.rejects(executeApprovedCommand({execute:async()=>({})},{executable:"npm",args:[]},true),/integer exitCode/);
});
