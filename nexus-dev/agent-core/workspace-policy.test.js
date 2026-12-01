const test=require("node:test"),assert=require("node:assert/strict"),p=require("./workspace-policy");
test("rejects traversal",()=>assert.throws(()=>p.normalizeRelative("../secret")));
test("rejects absolute-like and empty segments",()=>{assert.throws(()=>p.normalizeRelative("/root"));assert.throws(()=>p.normalizeRelative("a//b"));});
test("allowlist matches root and nested paths",()=>{assert.equal(p.isAllowed("src/app.js",["src"]),true);assert.equal(p.isAllowed("src2/app.js",["src"]),false);});
