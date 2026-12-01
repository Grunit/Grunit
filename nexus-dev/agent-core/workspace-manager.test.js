import test from "node:test";
import assert from "node:assert/strict";
import { createWorkspaceManager, validateWorkspacePath } from "./workspace-manager.js";
test("rejects traversal, absolute and malformed paths", () => {
 for(const p of ["../secret","/etc/passwd","C:\\temp","a//b","./file"]) assert.equal(validateWorkspacePath(p).ok,false);
});
test("accepts workspace relative paths",()=>assert.deepEqual(validateWorkspacePath("src/app.js"),{ok:true,path:"src/app.js"}));
test("adapter is host-injected and approval gates writes",async()=>{
 const files={"workspace/src/a.js":"old"};const calls=[];
 const adapter={list:async()=>["src/a.js","../bad"],read:async p=>files[p],write:async(p,v)=>{files[p]=v;calls.push("write")},remove:async p=>{delete files[p]}};
 const w=createWorkspaceManager(adapter);
 assert.deepEqual(await w.list(),["src/a.js"]);
 assert.equal(await w.read("workspace/src/a.js"),undefined); // relative paths required
 assert.equal(await w.read("src/a.js"),undefined); // adapter namespace expected by host
 await assert.rejects(w.write("src/a.js","new"),/approval_required/);
 await w.write("src/a.js","new",true);assert.deepEqual(calls,["write"]);
 await assert.rejects(w.remove("../escape",true),/unsafe_path/);
});
test("requires list/read adapter and bounded listing",()=>assert.throws(()=>createWorkspaceManager({}),TypeError));
