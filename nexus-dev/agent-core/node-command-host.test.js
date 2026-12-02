import test from "node:test";
import assert from "node:assert/strict";
import {createNodeCommandHost} from "./node-command-host.js";
import path from "node:path";
test("command host runs an allowlisted program without a shell in fixed cwd",async()=>{
 const host=createNodeCommandHost(process.cwd(),{timeoutMs:5000,outputBytes:1000});
 const r=await host.run({executable:"node",args:["-e","process.stdout.write(process.cwd())"],timeoutMs:5000},{outputBytes:1000});
 assert.equal(r.exitCode,0);assert.equal(r.stdout,path.resolve(process.cwd()));
});
test("command host denies non-allowlisted executables",async()=>{
 const host=createNodeCommandHost(process.cwd());
 await assert.rejects(host.run({executable:"bash",args:["-c","echo unsafe"]}),/Executable denied/);
});
test("command host rejects dangerous shell-like arguments",async()=>{
 const host=createNodeCommandHost(process.cwd());
 await assert.rejects(host.run({executable:"npm",args:["run","test; rm -rf /"]}),/Dangerous command/);
});

test("command host caps captured output by bytes for multibyte UTF-8",async()=>{
 const host=createNodeCommandHost(process.cwd(),{timeoutMs:5000,outputBytes:5});
 const r=await host.run({executable:"node",args:["-e","process.stdout.write('€€€')"]},{outputBytes:5});
 assert.equal(r.exitCode,0);
 assert.ok(Buffer.byteLength(r.stdout)<=5);
});
