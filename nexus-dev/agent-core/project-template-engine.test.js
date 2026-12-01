import test from "node:test";
import assert from "node:assert/strict";
import {createProjectTemplate,listProjectTemplates} from "./project-template-engine.js";
test("lists Android and offline web templates",()=>{
 const items=listProjectTemplates();assert.ok(items.some(x=>x.id==="android-kotlin-basic"));assert.ok(items.some(x=>x.id==="web-vanilla"));
});
test("creates a safe Android Kotlin project proposal",()=>{
 const p=createProjectTemplate({templateId:"android-kotlin-basic",projectName:"My Demo",packageId:"com.example.demo"});
 assert.equal(p.requiresApproval,true);assert.equal(p.networkAllowed,false);
 assert.ok(p.files.some(x=>x.path==="app/src/main/java/com/example/demo/MainActivity.kt"));
 assert.ok(p.files.some(x=>x.path==="app/src/main/AndroidManifest.xml"));
 assert.ok(p.files.every(x=>x.operation==="create"&&x.expectedContent===null));
 assert.match(p.files.find(x=>x.path==="app/build.gradle.kts").content,/jvmTarget = "17"/);
});
test("creates dependency-free accessible web starter",()=>{
 const p=createProjectTemplate({templateId:"web-vanilla",projectName:"Demo <App>"});
 assert.ok(p.files.some(x=>x.path==="index.html"&&x.content.includes("Demo &lt;App&gt;")));
 assert.ok(p.files.some(x=>x.path==="app.js"));
 assert.match(p.files.find(x=>x.path==="index.html").content,/aria-live="polite"/);
});
test("rejects unsafe project names, package IDs and unknown templates",()=>{
 assert.throws(()=>createProjectTemplate({templateId:"web-vanilla",projectName:"../bad"}),/Invalid project name/);
 assert.throws(()=>createProjectTemplate({templateId:"android-kotlin-basic",projectName:"Demo",packageId:"com.123.bad"}),/Invalid Java package/);
 assert.throws(()=>createProjectTemplate({templateId:"other",projectName:"Demo"}),/Unknown project template/);
});
