import test from "node:test";
import assert from "node:assert/strict";
import {inspectEnvironment,parseSetupArgs,formatSetupReport} from "./nexus-setup.js";

test("parses display flags without side effects",()=>{
 assert.deepEqual(parseSetupArgs(["--json"]),{json:true,help:false});
 assert.equal(parseSetupArgs(["-h"]).help,true);
});
test("reports readiness only when required prerequisites exist",async()=>{
 const report=await inspectEnvironment({nodeVersion:"22.1.0",modelPath:"/model.gguf",probe:async()=>({ok:true,output:"ok"}),statPath:async()=>({isFile:()=>true,size:100})});
 assert.equal(report.ready,true);
 assert.equal(report.offlineOnly,true);
 assert.equal(report.checks.length,5);
});
test("fails closed for missing model and old Node",async()=>{
 const report=await inspectEnvironment({nodeVersion:"18.0.0",probe:async()=>({ok:false,error:"missing"}),statPath:async()=>{throw Error("missing")}});
 assert.equal(report.ready,false);
 assert.ok(report.checks.some(x=>x.id==="model"&&!x.ok));
});
test("formats explicit no-install disclaimer",()=>{
 const output=formatSetupReport({ready:false,checks:[]});
 assert.match(output,/does not install software/);
});
