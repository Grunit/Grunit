const test=require("node:test"),assert=require("node:assert/strict"),r=require("./skill-router");
test("routes Android bug to android and test skill",()=>{const a=r.route("Fix Android APK black screen and run tests");assert.ok(a.includes("android-debugging"));assert.ok(a.includes("testing-and-repair"));});
test("routes game design",()=>assert.ok(r.route("create puzzle game boss levels").includes("game-development")));
test("unknown task falls back to analysis and testing",()=>assert.deepEqual(r.route("do something"),["project-analysis","testing-and-repair"]));
