import test from "node:test";
import assert from "node:assert/strict";
import {createNodeAutonomousSession} from "./node-autonomous-session.js";
test("session requires injected runtime and step executor",()=>{
 assert.throws(()=>createNodeAutonomousSession(".",{}),/local runtime/);
 assert.throws(()=>createNodeAutonomousSession(".",{runtime:{generate:async()=>""}}),/stepExecutor/);
});
test("session can be composed with injected approval and executor",()=>{
 const session=createNodeAutonomousSession(".",{runtime:{generate:async()=>""},approval:async()=>true,stepExecutor:async()=>({status:"ok"})});
 assert.equal(typeof session.run,"function");assert.equal(typeof session.plan,"function");assert.equal(typeof session.repair,"function");
});
