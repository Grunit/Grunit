import test from "node:test";
import assert from "node:assert/strict";
import {analyzeBuildFailure} from "./build-failure-analyzer.js";
test("identifies Android SDK and manifest failures",()=>{
 const sdk=analyzeBuildFailure("SDK location not found. Define a valid SDK location with an ANDROID_HOME environment variable.");
 assert.equal(sdk.findings[0].code,"ANDROID_SDK_NOT_FOUND");
 const manifest=analyzeBuildFailure("Manifest merger failed : uses-sdk:minSdkVersion 23 cannot be smaller than version 26 declared in library");
 assert.ok(manifest.findings.some(x=>x.code==="ANDROID_MIN_SDK_CONFLICT"));
 assert.ok(manifest.findings.some(x=>x.code==="ANDROID_MANIFEST_MERGE"));
});
test("identifies Gradle dependencies and Kotlin compiler failures",()=>{
 const r=analyzeBuildFailure("Could not resolve all files for configuration ':app:debugRuntimeClasspath'. Unresolved reference: rememberSaveable");
 assert.ok(r.findings.some(x=>x.code==="GRADLE_DEPENDENCY_RESOLUTION"));
 assert.ok(r.findings.some(x=>x.code==="KOTLIN_UNRESOLVED_REFERENCE"));
});
test("identifies JVM and Node/Python dependency problems",()=>{
 assert.equal(analyzeBuildFailure("Unsupported class file major version 65").findings[0].code,"JAVA_VERSION_INCOMPATIBLE");
 assert.equal(analyzeBuildFailure("Error [ERR_MODULE_NOT_FOUND]: Cannot find module 'missing'").findings[0].code,"NODE_MODULE_MISSING");
 assert.equal(analyzeBuildFailure("ModuleNotFoundError: No module named 'requests'").findings[0].code,"PYTHON_MODULE_MISSING");
});
test("redacts secrets and ignores unknown failures",()=>{
 const r=analyzeBuildFailure("Could not resolve package token=ghp_abcdefghijklmnopqrstuvwxyz123456");
 assert.ok(!r.findings[0].evidence.includes("ghp_"));
 assert.equal(analyzeBuildFailure("something unrelated").matched,false);
});
