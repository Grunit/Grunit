import test from "node:test";
import assert from "node:assert/strict";
import {inspectWorkspaceIntelligence,MAX_SOURCE_FILES,MAX_FILE_CHARS,MAX_TOTAL_CHARS} from "./workspace-intelligence.js";

test("reads bounded source files and returns dependency-aware planning context",async()=>{
 const files={"package.json":'{"dependencies":{"vite":"1"}}',"vite.config.js":"export default {};", "src/main.js":"import {run} from './core'; run();","src/core.js":"export function run() {}","src/core.test.js":"import {run} from './core';"};
 const reads=[];
 const result=await inspectWorkspaceIntelligence({list:async()=>Object.keys(files),read:async p=>{reads.push(p);return files[p];}},{changedPaths:["src/core.js"]});
 assert.equal(result.projectIntelligence.project.type,"Web/Vite");
 assert.equal(result.projectIntelligence.codeAnalysis.edges.length,2);
 assert.ok(result.planningGuidance.startWith.some(x=>x.path==="src/main.js"));
 assert.ok(result.projectIntelligence.dependencyImpact.suggestedTests.includes("src/core.test.js"));
 assert.equal(result.executionEnabled,false);
 assert.ok(result.contextCharacters<=24000);
 assert.ok(reads.length<=MAX_SOURCE_FILES);
});
test("ignores oversized and unreadable source files without aborting scan",async()=>{
 const result=await inspectWorkspaceIntelligence({list:async()=>["src/a.js","src/b.js"],read:async p=>{if(p.endsWith("a.js"))throw new Error("unavailable");return "x".repeat(MAX_FILE_CHARS+1);}});
 assert.equal(result.sourceScan.readFiles,0);
 assert.equal(result.sourceScan.readFailures.length,1);
 assert.equal(result.projectIntelligence.codeAnalysis.filesAnalyzed,0);
});
test("enforces listing limit before reading",async()=>{
 let reads=0;
 await assert.rejects(inspectWorkspaceIntelligence({list:async()=>Array(2001).fill("a.js"),read:async()=>{reads++;return "";}}),/listing limit/);
 assert.equal(reads,0);
});
test("enforces total source budget and records bounded scan",async()=>{
 const listing=Array.from({length:30},(_,i)=>"src/f"+i+".js");
 const result=await inspectWorkspaceIntelligence({list:async()=>listing,read:async()=> "x".repeat(25000)});
 assert.ok(result.sourceScan.characters<=MAX_TOTAL_CHARS);
 assert.ok(result.sourceScan.readFiles<=MAX_SOURCE_FILES);
});

test("filters unsafe and generated paths before reading",async()=>{
 const reads=[];
 const result=await inspectWorkspaceIntelligence({list:async()=>["../outside.js","C:/secret.js","src\\\\hidden.js","node_modules/pkg/index.js","src/safe.js","src/safe.js"],read:async p=>{reads.push(p);return "export default 1;";}});
 assert.deepEqual(reads,["src/safe.js"]);
 assert.deepEqual(result.files.map(x=>x.path),["src/safe.js"]);
});
