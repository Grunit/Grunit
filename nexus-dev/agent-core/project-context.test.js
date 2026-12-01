import test from "node:test";
import assert from "node:assert/strict";
import {buildProjectContext,MAX_CONTEXT_CHARS} from "./project-context.js";
test("combines inventory and import graph with trust boundary",()=>{
 const out=buildProjectContext({listing:[{path:"src/a.js",bytes:20},{path:"package.json",bytes:50}],sources:[{path:"src/a.js",content:"import x from './x.js';"}]});
 assert.equal(out.inventory.fileCount,2);assert.equal(out.code.fileCount,1);assert.equal(out.code.missingLocalImports.length,1);
 assert.match(out.trustBoundary,/untrusted/);assert.ok(out.contextCharacters<=MAX_CONTEXT_CHARS);
});
test("drops source payload when context exceeds bound",()=>{
 const out=buildProjectContext({listing:[{path:"src/a.js",bytes:50000}],sources:[{path:"src/a.js",content:"x".repeat(40000)}]});
 assert.equal(out.sourceFiles.length,0);assert.equal(out.truncated,true);assert.ok(out.contextCharacters<=MAX_CONTEXT_CHARS);
});
test("rejects excessive listing or sources",()=>{
 assert.throws(()=>buildProjectContext({listing:new Array(3001).fill({path:"a.js"})}),/listing limit/);
 assert.throws(()=>buildProjectContext({sources:new Array(101).fill({path:"a.js",content:""})}),/source file limit/);
});

test("includes bounded source diagnostics for planner context",()=>{
 const out=buildProjectContext({listing:[{path:"settings.gradle"}],sources:[{path:"src/main.js",content:"import x from './missing';"}]});
 assert.equal(out.diagnostics.status,"review");
 assert.equal(out.diagnostics.findings[0].code,"UNRESOLVED_RELATIVE_IMPORT");
 assert.ok(out.contextCharacters<=MAX_CONTEXT_CHARS);
});

test("includes Android module and SDK analysis in planner context",()=>{
 const out=buildProjectContext({listing:[{path:"gradlew"},{path:"app/build.gradle"},{path:"app/src/main/AndroidManifest.xml"}],sources:[
  {path:"app/build.gradle",content:"apply plugin: 'com.android.application'\\nandroid { namespace 'com.example.app'; compileSdkVersion 35; defaultConfig { minSdkVersion 23; targetSdkVersion 35 } }"},
  {path:"app/src/main/AndroidManifest.xml",content:"<manifest/>"}
 ]});
 assert.equal(out.android.detected,true);
 assert.equal(out.android.facts.modules[0].namespace,"com.example.app");
 assert.ok(out.contextCharacters<=MAX_CONTEXT_CHARS);
});
