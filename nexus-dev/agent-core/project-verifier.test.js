import test from "node:test";
import assert from "node:assert/strict";
import {createProjectVerifier,listVerificationProfiles} from "./project-verifier.js";
test("exposes only predefined verification profiles",()=>assert.deepEqual(listVerificationProfiles(),["node-test","web-build","android-debug","android-test"]));
test("routes fixed profile through approval-gated command runner",async()=>{
 let spec;const verify=createProjectVerifier(async s=>(spec=s,{status:"passed",exitCode:0,stdout:"ok"}));
 const r=await verify("android-debug");assert.deepEqual(spec,{executable:"./gradlew",args:["assembleDebug"]});assert.equal(r.passed,true);
});
test("rejects unknown profile",async()=>{const verify=createProjectVerifier(async()=>({status:"passed"}));await assert.rejects(verify("custom-shell"),/Unknown verification/);});
test("preserves denied status",async()=>{const verify=createProjectVerifier(async()=>({status:"denied"}));const r=await verify("node-test");assert.equal(r.passed,false);assert.equal(r.status,"denied");});
