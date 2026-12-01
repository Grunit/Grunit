import test from "node:test";
import assert from "node:assert/strict";
import {analyzeLanguageDiagnostics} from "./language-diagnostics.js";
test("detects JVM package path mismatch",()=>{
 const r=analyzeLanguageDiagnostics([{path:"app/src/main/java/com/example/MainActivity.kt",content:"package org.wrong\nclass MainActivity"}]);
 assert.equal(r.findings[0].code,"JVM_PACKAGE_PATH_MISMATCH");
});
test("detects missing Gradle version catalog aliases",()=>{
 const r=analyzeLanguageDiagnostics([
  {path:"gradle/libs.versions.toml",content:"[libraries]\nandroidx-core = { module = \"androidx.core:core-ktx\", version = \"1.0\" }\n[plugins]\nandroid-app = { id = \"com.android.application\", version = \"8.0\" }"},
  {path:"app/build.gradle.kts",content:"dependencies { implementation(libs.androidx.core); implementation(libs.missing.lib) }; plugins { alias(libs.plugins.android.app) }"}
 ]);
 assert.ok(r.findings.some(x=>x.code==="GRADLE_CATALOG_ALIAS_MISSING"&&x.evidence==="library:missing.lib"));
});
test("resolves Python relative imports from supplied files",()=>{
 const r=analyzeLanguageDiagnostics([
  {path:"pkg/main.py",content:"from .utils import helper\nfrom .missing import thing"},
  {path:"pkg/utils.py",content:"def helper(): pass"}
 ]);
 assert.equal(r.findings.length,1);assert.equal(r.findings[0].code,"PYTHON_RELATIVE_IMPORT_MISSING");
});
test("does not report absolute or external imports",()=>{
 const r=analyzeLanguageDiagnostics([{path:"main.py",content:"import os\nfrom requests import get\nfrom app.utils import helper"}]);
 assert.equal(r.findings.length,0);
});
