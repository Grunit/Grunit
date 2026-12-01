import test from "node:test";
import assert from "node:assert/strict";
import {createErrorPatternIndex,normalizeErrorSignature,KEY,MAX_ITEMS} from "./error-pattern-index.js";
function storage(){const map=new Map();return {get:async k=>map.get(k),set:async(k,v)=>map.set(k,v)};}
test("normalizes dynamic paths, line numbers and hashes",()=>{
 const a=normalizeErrorSignature("ENOENT: missing /home/dev/app/src/a.js:12:3 deadbeefcafefeed");
 const b=normalizeErrorSignature("ENOENT: missing /work/project/src/a.js:99:1 0123456789abcdef");
 assert.equal(a,b);
});
test("counts repeated errors within a project",async()=>{
 const index=createErrorPatternIndex(storage());
 await index.record("EACCES: permission denied /tmp/build/file.js:3",{projectId:"app",task:"build"});
 await index.record("EACCES: permission denied /tmp/build/file.js:8",{projectId:"app",task:"retry"});
 assert.equal((await index.repeated({projectId:"app"})).length,1);
 assert.equal((await index.repeated({projectId:"app"}))[0].count,2);
 assert.equal((await index.repeated({projectId:"other"})).length,0);
});
test("does not report one-off errors as repeated",async()=>{
 const index=createErrorPatternIndex(storage());await index.record("Module not found");
 assert.deepEqual(await index.repeated(),[]);
});
test("redacts common tokens and exposes bounded storage constants",async()=>{
 const index=createErrorPatternIndex(storage());
 const item=await index.record("Auth failed token=superSecretValue");
 assert.doesNotMatch(item.message,/superSecretValue/);
 assert.equal(KEY,"nexus.error.patterns.v1");assert.equal(MAX_ITEMS,200);
});
