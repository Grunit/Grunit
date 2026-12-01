import test from "node:test";
import assert from "node:assert/strict";
import {analyzeAndroidProject} from "./android-project-analyzer.js";
test("returns not_android for unrelated projects",()=>{
 const r=analyzeAndroidProject({listing:[{path:"src/index.js"}],sources:[{path:"src/index.js",content:"console.log(1)"}]});
 assert.equal(r.detected,false);assert.equal(r.status,"not_android");
});
test("detects Android module layout, SDK and namespace facts",()=>{
 const r=analyzeAndroidProject({listing:["gradlew","gradle/wrapper/gradle-wrapper.properties","app/build.gradle.kts","app/src/main/AndroidManifest.xml","app/src/main/kotlin/Main.kt"].map(path=>({path})),sources:[
 {path:"app/build.gradle.kts",content:'plugins { id("com.android.application") }\nandroid { namespace = "com.demo.app"; compileSdk = 35; defaultConfig { applicationId = "com.demo.app"; minSdk = 23; targetSdk = 35 } }'},
 {path:"app/src/main/AndroidManifest.xml",content:"<manifest/>"},
 {path:"gradle/wrapper/gradle-wrapper.properties",content:"distributionUrl=gradle.zip"},
 {path:"app/src/main/kotlin/Main.kt",content:"package com.demo.app"}
 ]});
 assert.equal(r.detected,true);assert.equal(r.facts.modules[0].namespace,"com.demo.app");assert.equal(r.facts.modules[0].targetSdk,35);
 assert.equal(r.findings.filter(x=>x.severity!=="low").length,0);
});
test("detects missing wrapper, manifest, namespace and inconsistent SDK values",()=>{
 const r=analyzeAndroidProject({listing:[{path:"app/build.gradle"}],sources:[{path:"app/build.gradle",content:"apply plugin: 'com.android.application'\nandroid { minSdkVersion 35; targetSdkVersion 30 }"}]});
 for(const code of ["ANDROID_GRADLE_WRAPPER_MISSING","ANDROID_MANIFEST_MISSING","ANDROID_NAMESPACE_MISSING","ANDROID_SDK_RANGE_INVALID"])assert.ok(r.findings.some(x=>x.code===code),code);
});
test("detects included modules and JVM target mismatch",()=>{
 const r=analyzeAndroidProject({listing:[{path:"settings.gradle"},{path:"app/build.gradle"},{path:"app/src/main/java/Main.java"}],sources:[
 {path:"settings.gradle",content:'include(":app", ":feature")'},
 {path:"app/build.gradle",content:"apply plugin: 'com.android.application'\nandroid { namespace 'x' }\nsourceCompatibility JavaVersion.VERSION_11\ntargetCompatibility JavaVersion.VERSION_11\nkotlinOptions { jvmTarget = '17' }"},
 {path:"app/src/main/java/Main.java",content:"class Main {}"}
 ]});
 assert.ok(r.findings.some(x=>x.code==="ANDROID_INCLUDED_MODULE_UNRESOLVED"));
 assert.ok(r.findings.some(x=>x.code==="ANDROID_JVM_TARGET_MISMATCH"));
});
test("enforces source and listing bounds",()=>{
 assert.throws(()=>analyzeAndroidProject({sources:Array(501).fill({path:"x.kt",content:""})}),/source limit/);
 assert.throws(()=>analyzeAndroidProject({listing:new Array(5001).fill({path:"x"})}),/listing limit/);
});

test("detects Android projects from inventory when build source is not loaded",()=>{
 const r=analyzeAndroidProject({listing:[{path:"app/build.gradle"},{path:"gradlew"}],sources:[]});
 assert.equal(r.detected,true);
 assert.ok(r.findings.some(x=>x.code==="ANDROID_BUILD_SOURCE_UNAVAILABLE"));
});

test("warns when wrapper script exists without wrapper properties",()=>{
 const r=analyzeAndroidProject({listing:[{path:"gradlew"},{path:"app/build.gradle"}],sources:[{path:"app/build.gradle",content:"apply plugin: 'com.android.application'"}]});
 assert.ok(r.findings.some(x=>x.code==="ANDROID_WRAPPER_PROPERTIES_MISSING"));
});
