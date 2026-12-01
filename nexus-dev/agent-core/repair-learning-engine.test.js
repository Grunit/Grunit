import test from "node:test";
import assert from "node:assert/strict";
import {createRepairLearningEngine,KEY,MAX_ITEMS} from "./repair-learning-engine.js";
function storage(){const data=new Map();return {get:k=>data.get(k),set:(k,v)=>data.set(k,v)};}
test("tracks repair outcomes and ranks verified successful strategy higher",async()=>{
 const e=createRepairLearningEngine(storage());
 await e.observe({signature:"Missing dependency package",strategy:"install declared dependency",outcome:"success",verified:true,projectId:"web",evidence:"npm test passed"});
 await e.observe({signature:"Missing dependency package",strategy:"guess version",outcome:"failure",projectId:"web"});
 const ranked=await e.rank("missing dependency",{projectId:"web"});
 assert.equal(ranked[0].strategy,"install declared dependency");
 assert.ok(ranked[0].verifiedSuccesses===1);
 assert.match(ranked[0].trustBoundary,/approval/);
});
test("separates project outcomes and bounds ranked output",async()=>{
 const e=createRepairLearningEngine(storage());
 for(let i=0;i<15;i++)await e.observe({signature:"build error "+i,strategy:"attempt "+i,outcome:"success",verified:true,projectId:"a"});
 const results=await e.rank("build error",{projectId:"a",limit:3});
 assert.equal(results.length,3);
 assert.equal((await e.stats({projectId:"a"})).verifiedSuccesses,15);
 assert.equal((await e.stats({projectId:"b"})).records,0);
});
test("redacts credentials and rejects malformed records",async()=>{
 const e=createRepairLearningEngine(storage());
 const record=await e.observe({signature:"token=supersecret",strategy:"safe retry",outcome:"success",verified:true});
 assert.doesNotMatch(record.signature,/supersecret/);
 await assert.rejects(()=>e.observe({signature:"x",outcome:"maybe"}),TypeError);
});
test("caps stored history and supports clear",async()=>{
 const s=storage(),e=createRepairLearningEngine(s);
 for(let i=0;i<MAX_ITEMS+5;i++)await e.observe({signature:"err"+i,strategy:"s",outcome:"failure"});
 assert.equal((await e.stats()).records,MAX_ITEMS);
 await e.clear();assert.equal((await e.stats()).records,0);
});

test("deduplicates identical outcomes and exports bounded safe summary",async()=>{const e=createRepairLearningEngine(storage());const a=await e.observe({signature:"repeat",strategy:"fix",outcome:"success",verified:true,evidence:"tests passed"});const b=await e.observe({signature:"repeat",strategy:"fix",outcome:"success",verified:true,evidence:"tests passed"});assert.equal(b.deduplicated,true);assert.equal((await e.stats()).records,1);const report=await e.exportSummary();assert.equal(report.records.length,1);assert.equal(report.advisoryOnly,true);assert.doesNotMatch(JSON.stringify(report),/password=|api_key=/i);});
