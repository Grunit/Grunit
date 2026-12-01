import test from "node:test";import assert from "node:assert/strict";
import { applyFileOperations } from "./patch-apply.js";
test("approval required and creates a new file",async()=>{
 const files={};const a={read:async p=>files[p]??null,write:async(p,c)=>files[p]=c,remove:async p=>delete files[p]};
 await assert.rejects(applyFileOperations(a,[{type:"create",path:"new.js",content:"x"}]),/approval_required/);
 const out=await applyFileOperations(a,[{type:"create",path:"new.js",content:"x"}],true);
 assert.equal(files["new.js"],"x");assert.equal(out.results[0].status,"applied");
});
test("update/delete require exact current content to prevent stale edits",async()=>{
 const files={"a.txt":"old"};const a={read:async p=>files[p]??null,write:async(p,c)=>files[p]=c,remove:async p=>delete files[p]};
 await assert.rejects(applyFileOperations(a,[{type:"update",path:"a.txt",expectedContent:"stale",content:"new"}],true),/stale_content_conflict/);
 await applyFileOperations(a,[{type:"update",path:"a.txt",expectedContent:"old",content:"new"}],true);
 assert.equal(files["a.txt"],"new");
 await applyFileOperations(a,[{type:"delete",path:"a.txt",expectedContent:"new"}],true);assert.equal(files["a.txt"],undefined);
});
test("rejects unsafe path and oversized operation list",async()=>{
 const a={read:async()=>null,write:async()=>{}};
 await assert.rejects(applyFileOperations(a,[{type:"create",path:"../x",content:""}],true),/unsafe_path/);
 await assert.rejects(applyFileOperations(a,new Array(26).fill({type:"create",path:"a",content:""}),true),RangeError);
});
