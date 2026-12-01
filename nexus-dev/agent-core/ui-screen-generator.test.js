import test from "node:test";
import assert from "node:assert/strict";
import {generateUiScreen} from "./ui-screen-generator.js";
test("generates bounded create-only web screen files",()=>{
 const result=generateUiScreen({screenId:"account-home",title:"Account",description:"Your profile",actionLabel:"Open"});
 assert.equal(result.files.length,3);
 assert.ok(result.files.every(file=>file.type==="create"&&file.expectedContent===null));
 assert.match(result.files[0].content,/Account/);
 assert.match(result.files[2].content,/addEventListener/);
});
test("escapes user strings in web and Android markup",()=>{
 const web=generateUiScreen({screenId:"safe",title:"<script>alert(1)</script>"});
 assert.ok(!web.files[0].content.includes("<script>alert(1)</script>"));
 const android=generateUiScreen({platform:"android",screenId:"safe-screen",title:"A & B"});
 assert.match(android.files[0].content,/A &amp; B/);
});
test("rejects invalid ids, blank labels and unsupported platforms",()=>{
 assert.throws(()=>generateUiScreen({screenId:"../bad",title:"Hi"}));
 assert.throws(()=>generateUiScreen({screenId:"ok",title:" "}));
 assert.throws(()=>generateUiScreen({platform:"ios",screenId:"ok",title:"Hi"}));
});
test("limits user text length and rejects control characters",()=>{
 assert.throws(()=>generateUiScreen({screenId:"ok",title:"x".repeat(101)}));
 assert.throws(()=>generateUiScreen({screenId:"ok",title:"bad\nlabel"}));
});
