import test from "node:test";
import assert from "node:assert/strict";
import {analyzeSourceDiagnostics} from "./source-diagnostics.js";
test("reports unresolved relative imports without treating packages as missing",()=>{
 const r=analyzeSourceDiagnostics({sources:[{path:"src/app.js",content:"import React from 'react'; import x from './absent';"}]});
 assert.equal(r.findings.length,1);assert.equal(r.findings[0].code,"UNRESOLVED_RELATIVE_IMPORT");
});
test("detects Android exported requirement for target SDK 31+",()=>{
 const r=analyzeSourceDiagnostics({sources:[
  {path:"app/src/main/AndroidManifest.xml",content:'<manifest><application><activity android:name=".MainActivity"><intent-filter><action android:name="android.intent.action.MAIN"/></intent-filter></activity></application></manifest>'},
  {path:"app/build.gradle",content:"android { defaultConfig { targetSdk 35 } }"}
 ]});
 assert.ok(r.findings.some(x=>x.code==="ANDROID_EXPORTED_REQUIRED"&&x.severity==="high"));
});
test("checks included Gradle modules against supplied build files",()=>{
 const r=analyzeSourceDiagnostics({listing:[{path:"settings.gradle"},{path:"feature/build.gradle"}],sources:[{path:"settings.gradle",content:'include(":app", ":feature")'}]});
 assert.equal(r.findings.length,1);assert.equal(r.findings[0].evidence,":app");
});
test("reports invalid package manifest and enforces input limits",()=>{
 const r=analyzeSourceDiagnostics({sources:[{path:"package.json",content:"{"}]});
 assert.equal(r.findings[0].code,"PACKAGE_JSON_INVALID");
 assert.throws(()=>analyzeSourceDiagnostics({sources:Array(501).fill({path:"x.js",content:""})}),/limit/);
});
test("returns a clean result for an empty project snapshot",()=>{
 const r=analyzeSourceDiagnostics();assert.equal(r.status,"no_findings");assert.equal(r.findingCount,0);
});

test("integrates Kotlin package, Gradle catalog, and Python import diagnostics",()=>{
 const r=analyzeSourceDiagnostics({sources:[
  {path:"app/src/main/kotlin/com/example/Main.kt",content:"package bad.package\nclass Main"},
  {path:"gradle/libs.versions.toml",content:"[libraries]\nandroidx-core = { module = \"androidx.core:core-ktx\" }"},
  {path:"app/build.gradle.kts",content:"dependencies { implementation(libs.missing.core) }"},
  {path:"tools/main.py",content:"from .missing import run"}
 ]});
 assert.ok(r.findings.some(x=>x.code==="JVM_PACKAGE_PATH_MISMATCH"));
 assert.ok(r.findings.some(x=>x.code==="GRADLE_CATALOG_ALIAS_MISSING"));
 assert.ok(r.findings.some(x=>x.code==="PYTHON_RELATIVE_IMPORT_MISSING"));
});

test("integrates UI accessibility findings into project diagnostics",()=>{
 const r=analyzeSourceDiagnostics({sources:[{path:"src/App.jsx",content:'<img src="hero.png"><button><svg /></button>'}]});
 assert.ok(r.findings.some(x=>x.code==="UI_IMAGE_ALT_MISSING"));
 assert.ok(r.findings.some(x=>x.code==="UI_BUTTON_NAME_MISSING"));
});
