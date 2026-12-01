import test from "node:test";import assert from "node:assert/strict";import{analyzeRepairRootCause,compareRepairHypotheses}from"./repair-intelligence.js";
test("recognizes root cause signals",()=>{const r=analyzeRepairRootCause({log:"Unresolved reference: foo",changedFiles:["src/Main.kt"]});assert.equal(r.primaryCause,"missing-symbol");assert.ok(r.rankedCauses.length>0);});
test("ranks file locations and filters traversal paths",()=>{const r=analyzeRepairRootCause({log:"src/Main.kt:42: unresolved reference",changedFiles:["src/Main.kt","src/Other.kt","../evil"]});assert.equal(r.candidates[0].file,"src/Main.kt");assert.ok(!r.candidates.some(x=>x.file.includes("evil")));});
test("unknown logs remain cautious",()=>{const r=analyzeRepairRootCause({log:"odd failure"});assert.equal(r.primaryCause,"unknown");assert.equal(r.safeToAutoRepair,false);});
test("hypotheses are ordered and require review",()=>{const h=compareRepairHypotheses({log:"Type mismatch; unresolved reference"});assert.equal(h[0].rank,1);assert.ok(h.every(x=>x.requiresHumanReview));});
});
