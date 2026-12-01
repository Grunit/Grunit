import test from "node:test";
import assert from "node:assert/strict";
import {analyzeProjectListing} from "./project-map.js";
test("summarizes language files and entrypoints",()=>{const r=analyzeProjectListing([{path:"src/main.js",bytes:100},{path:"index.html",bytes:50},{path:"package.json",bytes:20}]);assert.equal(r.fileCount,3);assert.equal(r.languageSummary.JavaScript,2);assert.ok(r.entryPoints.includes("index.html"));});
test("ignores dependency/build trees and warns about lockfile",()=>{const r=analyzeProjectListing([{path:"node_modules/pkg/index.js",bytes:100},{path:"src/app.js",bytes:10},{path:"package.json",bytes:10}]);assert.equal(r.fileCount,2);assert.ok(r.warnings.some(x=>x.includes("lockfile")));});
test("rejects traversal and absolute paths",()=>{const r=analyzeProjectListing([{path:"../secret",bytes:3},{path:"/root/file",bytes:2},{path:"safe.js"}]);assert.equal(r.fileCount,1);assert.equal(r.warnings.length,2);});
test("bounds listing size",()=>{assert.throws(()=>analyzeProjectListing(new Array(5001).fill({path:"a"})),/limit/);});
