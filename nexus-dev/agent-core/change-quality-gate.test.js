import test from "node:test";
import assert from "node:assert/strict";
import {assessChangeQuality} from "./change-quality-gate.js";
const create=(path="src/app.js",content="export const value=42;")=>({type:"create",path,content});
test("accepts ordinary source changes for human approval",()=>{
 const report=assessChangeQuality([create()]);
 assert.equal(report.status,"clear");assert.equal(report.requiresApproval,true);
});
test("blocks traversal and protected credential paths",()=>{
 assert.equal(assessChangeQuality([create("../outside.js")]).status,"blocked");
 assert.equal(assessChangeQuality([create(".env","API_KEY=abc")]).status,"blocked");
});
test("blocks hard-coded credentials and disabled TLS",()=>{
 assert.equal(assessChangeQuality([create("src/config.js",'const password = "supersecretpassword";')]).status,"blocked");
 assert.equal(assessChangeQuality([create("src/http.js","const options={rejectUnauthorized:false};")]).status,"blocked");
});
test("flags risky code patterns for review",()=>{
 const report=assessChangeQuality([create("src/run.js","const result=eval(input);")]);
 assert.equal(report.status,"blocked");
 assert.ok(report.issues.some(x=>x.id==="dynamic-code"));
});
test("reports deletion, debugger and placeholders without blocking",()=>{
 const report=assessChangeQuality([{type:"delete",path:"src/old.js"},{...create("src/new.js","debugger; // TODO") }]);
 assert.equal(report.status,"review");assert.ok(report.summary.medium>0);assert.ok(report.summary.low>0);
});
test("rejects duplicate targets and oversized operation batches",()=>{
 assert.equal(assessChangeQuality([create(),create()]).status,"blocked");
 assert.equal(assessChangeQuality(Array.from({length:26},(_,i)=>create("src/"+i+".js"))).status,"blocked");
});
