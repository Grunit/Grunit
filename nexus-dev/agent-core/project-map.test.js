import test from "node:test";
import assert from "node:assert/strict";
import {analyzeProjectListing} from "./project-map.js";
test("summarizes language files and entrypoints",()=>{const r=analyzeProjectListing([{path:"src/main.js",bytes:100},{path:"index.html",bytes:50},{path:"package.json",bytes:20}]);assert.equal(r.fileCount,3);assert.equal(r.languageSummary.JavaScript,1);assert.equal(r.languageSummary.HTML,1);assert.equal(r.languageSummary.JSON,1);assert.ok(r.entryPoints.includes("index.html"));});
test("ignores dependency/build trees and warns about lockfile",()=>{const r=analyzeProjectListing([{path:"node_modules/pkg/index.js",bytes:100},{path:"src/app.js",bytes:10},{path:"package.json",bytes:10}]);assert.equal(r.fileCount,2);assert.ok(r.warnings.some(x=>x.includes("lockfile")));});
test("rejects traversal and absolute paths",()=>{const r=analyzeProjectListing([{path:"../secret",bytes:3},{path:"/root/file",bytes:2},{path:"safe.js"}]);assert.equal(r.fileCount,1);assert.equal(r.warnings.length,2);});
test("bounds listing size",()=>{assert.throws(()=>analyzeProjectListing(new Array(5001).fill({path:"a"})),/limit/);});
test("rejects drive paths and invalid maxFiles limits",()=>{
 const r=analyzeProjectListing([{path:"C:/secret.txt"},{path:"safe/file.js"}]);
 assert.equal(r.fileCount,1);
 assert.ok(r.warnings.some(x=>x.includes("Rejected")));
 assert.throws(()=>analyzeProjectListing([{path:"a"}],{maxFiles:-1}),/maxFiles/);
 assert.throws(()=>analyzeProjectListing([{path:"a"}],{maxFiles:5001}),/maxFiles/);
});
test("caps byte estimates and ignores invalid byte counts",()=>{
 const r=analyzeProjectListing([{path:"a.js",bytes:200000000},{path:"b.js",bytes:-5},{path:"c.js",bytes:NaN}]);
 assert.equal(r.totalBytes,100000000);
 assert.equal(r.files[1].bytes,0);
});
