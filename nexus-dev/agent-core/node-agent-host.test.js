import test from "node:test";
import assert from "node:assert/strict";
import {createNodeAgentHost} from "./node-agent-host.js";
test("composed host requires and forwards explicit approval",async()=>{
 const host=createNodeAgentHost(process.cwd(),{approval:async()=>true,commandLimits:{timeoutMs:5000,outputBytes:1000,maxArgs:10}});
 const r=await host.runCommand({executable:"node",args:["-e","process.stdout.write('nexus-host-ok')"],timeoutMs:5000});
 assert.equal(r.status,"passed");assert.equal(r.stdout,"nexus-host-ok");
});
test("command runner reports denied approval without execution",async()=>{
 const host=createNodeAgentHost(process.cwd(),{approval:async()=>false});
 const r=await host.runCommand({executable:"node",args:["-e","process.stdout.write('should-not-run')"]});
 assert.equal(r.status,"denied");
});
