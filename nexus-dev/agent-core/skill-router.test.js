const test=require("node:test"),assert=require("node:assert/strict"),r=require("./skill-router");
test("routes Android bug to android and test skill",()=>{const a=r.route("Fix Android APK black screen and run tests");assert.ok(a.includes("android-debugging"));assert.ok(a.includes("testing-and-repair"));});
test("routes game design and UI",()=>{const a=r.route("create puzzle game boss levels interface");assert.ok(a.includes("game-development"));assert.ok(a.includes("ui-design"));});
test("unknown task falls back to analysis and testing",()=>assert.deepEqual(r.route("do something"),["project-analysis","testing-and-repair"]));
test("plan contains approval boundaries",()=>{const p=r.plan("web app");assert.ok(p.steps.includes("run tests/build/lint if available"));assert.ok(p.requiresApproval.includes("network access"));});
