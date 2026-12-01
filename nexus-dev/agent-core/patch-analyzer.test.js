import test from "node:test";
import assert from "node:assert/strict";
import {analyzePatch} from "./patch-analyzer.js";
test("summarizes create/update/delete and aggregate totals",()=>{const r=analyzePatch([{type:"create",path:"a.js",content:"one\ntwo"},{type:"update",path:"b.js",expectedContent:"old",content:"new"},{type:"delete",path:"c.js",expectedContent:"x"}]);assert.equal(r.totals.files,3);assert.equal(r.totals.added,2);assert.equal(r.totals.removed,3);assert.equal(r.risk,"high");assert.equal(r.reviewRequired,true);});
test("small patch has low risk",()=>{const r=analyzePatch([{type:"update",path:"a.js",expectedContent:"a\nb",content:"a\nc"}]);assert.equal(r.files[0].risk,"low");});
test("large changes flagged",()=>{const r=analyzePatch([{type:"update",path:"a",expectedContent:Array(100).fill("a").join("\n"),content:Array(100).fill("b").join("\n")}]);assert.equal(r.risk,"high");});
test("operation count is bounded",()=>assert.throws(()=>analyzePatch(Array(26).fill({type:"create",path:"a",content:"x"})),/limit/));
test("handles missing inputs",()=>assert.deepEqual(analyzePatch([]).totals,{added:0,removed:0,files:0}));
