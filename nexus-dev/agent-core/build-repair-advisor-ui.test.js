const test=require("node:test");
const assert=require("node:assert/strict");
const {analyze}=require("../android/app/src/main/assets/build-repair-advisor-ui.js");

test("browser advisor recognizes sdk errors",()=>{const r=analyze("SDK location not found");assert.equal(r.kind,"sdk-not-found");assert.equal(r.requiresApproval,true);});
test("browser advisor recognizes compiler and resource errors",()=>{assert.equal(analyze("cannot find symbol").kind,"compile-symbol");assert.equal(analyze("Android resource linking failed").kind,"resource-link");});
test("browser advisor recognizes detailed javac symbol messages",()=>{assert.equal(analyze("symbol: class MissingType").kind,"compile-symbol");});\ntest("browser advisor strips ANSI color sequences before matching",()=>{assert.equal(analyze("\u001b[31mSDK location not found\u001b[0m").kind,"sdk-not-found");});\ntest("browser advisor never suggests retry for duplicate classes",()=>{assert.equal(analyze("Duplicate class a.b.C found in modules").retryAllowed,false);});
test("unknown failures stay manual and never mutate files",()=>{const r=analyze("daemon disappeared");assert.equal(r.kind,"unknown");assert.equal(r.changesFiles,false);assert.equal(r.retryAllowed,false);});
test("bounds log processing to last 100k characters",()=>{const r=analyze("x".repeat(110000)+"\nSDK location not found");assert.equal(r.kind,"sdk-not-found");});
