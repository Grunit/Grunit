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
test("raw command host cannot bypass the approval gate",async()=>{
 let approvals=0;
 const host=createNodeAgentHost(process.cwd(),{approval:async()=>{approvals++;return false;}});
 await assert.rejects(
  host.commandHost.run({executable:"node",args:["-e","process.stdout.write('bypass')"]}),
  /Command not approved/
 );
 assert.equal(approvals,0);
});
test("project verifier is exposed and rejects unknown profiles",async()=>{
 const host=createNodeAgentHost(process.cwd(),{approval:async()=>false});
 assert.equal(typeof host.verifyProject,"function");
 await assert.rejects(host.verifyProject("arbitrary-shell"),/Unknown verification profile/);
});
test("project verification uses the same explicit approval gate",async()=>{
 let approvals=0;
 const host=createNodeAgentHost(process.cwd(),{approval:async()=>{approvals++;return false;}});
 const result=await host.verifyProject("node-test");
 assert.equal(result.status,"denied");
 assert.equal(approvals,1);
});
test("a successful one-use approval ticket cannot authorize a second raw spawn",async()=>{
 let approvals=0;
 const host=createNodeAgentHost(process.cwd(),{
  approval:async command=>{approvals++;assert.equal(command.executable,"node");assert.deepEqual(command.args,["-e","process.stdout.write('once')"]);return true;},
  commandLimits:{timeoutMs:5000,outputBytes:1000,maxArgs:10}
 });
 const result=await host.runCommand({executable:"node",args:["-e","process.stdout.write('once')"],timeoutMs:5000});
 assert.equal(result.status,"passed");
 await assert.rejects(
  host.commandHost.run({executable:"node",args:["-e","process.stdout.write('once')"],timeoutMs:5000}),
  /Command not approved/
 );
 assert.equal(approvals,1);
});
test("each repeated command requires a fresh approval decision",async()=>{
 let approvals=0;
 const host=createNodeAgentHost(process.cwd(),{
  approval:async()=>{approvals++;return true;},
  commandLimits:{timeoutMs:5000,outputBytes:1000,maxArgs:10}
 });
 for(let i=0;i<2;i++){
  const result=await host.runCommand({executable:"node",args:["-e","process.stdout.write('repeat')"],timeoutMs:5000});
  assert.equal(result.status,"passed");
 }
 assert.equal(approvals,2);
});
