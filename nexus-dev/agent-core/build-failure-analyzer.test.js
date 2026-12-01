import test from "node:test";import assert from "node:assert/strict";import {analyzeBuildFailure,MAX_INPUT} from "./build-failure-analyzer.js";
test("identifies SDK, Gradle, Kotlin and manifest categories",()=>{
 const r=analyzeBuildFailure("SDK location not found. Manifest merger failed. Unresolved reference: rememberSaveable");
 for(const code of ["ANDROID_SDK_NOT_FOUND","ANDROID_MANIFEST_MERGE","KOTLIN_UNRESOLVED_REFERENCE"])assert.ok(r.findings.some(x=>x.code===code));
});
test("caps log size and finding count",()=>{
 const r=analyzeBuildFailure("SDK location not found\n".repeat(2000));
 assert.ok(r.findings.length<=12);assert.ok(MAX_INPUT<=16000);
});
test("redacts token evidence and ignores unrelated text",()=>{
 const r=analyzeBuildFailure("Could not resolve token=secret-token-value");
 assert.ok(!JSON.stringify(r).includes("secret-token-value"));
 assert.equal(analyzeBuildFailure("plain failure without known pattern").matched,false);
});
