// Run: node --test project-inspector.test.js
const test=require("node:test"),assert=require("node:assert/strict");
const inspector=require("./project-inspector.js");
test("detects multiple project markers and suggests inspection",()=>{
 const r=inspector.inspect(["app/build.gradle","app/src/AndroidManifest.xml","package.json","index.html","README.md"]);
 assert.ok(r.types.includes("android"));
 assert.ok(r.types.includes("javascript"));
 assert.ok(r.types.includes("web"));
 assert.ok(r.entryHints.some(x=>x.includes("README")));
 assert.equal(r.offlineFirst,true);
});
test("unknown folder yields unknown type",()=>{
 const r=inspector.inspect(["notes/todo.md"]);
 assert.deepEqual(r.types,["unknown"]);
 assert.equal(r.files,1);
});
