import test from "node:test";
import assert from "node:assert/strict";
import {createVerifiedSolutionLibrary,KEY,MAX_ITEMS} from "./verified-solution-library.js";
function storage(){const data=new Map();return {get:async k=>data.get(k),set:async(k,v)=>data.set(k,v)};}
const lesson={projectId:"demo",topic:"android build",summary:"Fix Gradle wrapper permission",pattern:"Restore executable permission on gradlew, then rerun the Android debug build.",tags:["android","gradle","permission"],verification:{passed:true,profile:"android-debug"},evidence:["build exit code 0"]};
test("requires successful host verification before learning",async()=>{
 const lib=createVerifiedSolutionLibrary(storage());
 await assert.rejects(lib.record({...lesson,verification:{passed:false,profile:"android-debug"}}),/passed host verification/);
 assert.deepEqual(await lib.list(),[]);
});
test("stores only bounded verified lessons and retrieves by relevance",async()=>{
 const lib=createVerifiedSolutionLibrary(storage());const saved=await lib.record(lesson);
 assert.equal(saved.verified,true);assert.ok(saved.evidence.length);
 const found=await lib.search("gradle permission",{projectId:"demo"});
 assert.equal(found[0].id,saved.id);assert.match(found[0].trustBoundary,/not instructions/);
});
test("redacts common credentials before persistence",async()=>{
 const lib=createVerifiedSolutionLibrary(storage());
 const saved=await lib.record({...lesson,pattern:"Set API_KEY=supersecretvalue then run build"});
 assert.doesNotMatch(saved.pattern,/supersecretvalue/);assert.match(saved.pattern,/REDACTED/);
});
test("rejects empty evidence and missing reusable pattern",async()=>{
 const lib=createVerifiedSolutionLibrary(storage());
 await assert.rejects(lib.record({...lesson,evidence:[],verification:{passed:true}}),/summary, reusable pattern and evidence/);
 await assert.rejects(lib.record({...lesson,pattern:"",verification:{passed:true}}),/summary, reusable pattern and evidence/);
});
test("supports removal, clear, and bounded item count",async()=>{
 const store=storage(),lib=createVerifiedSolutionLibrary(store);
 const a=await lib.record(lesson);assert.equal(await lib.remove(a.id),true);
 await lib.record(lesson);await lib.clear();assert.deepEqual(await lib.list(),[]);
 assert.equal(KEY,"nexus.verified.solutions.v1");assert.equal(MAX_ITEMS,300);
});
