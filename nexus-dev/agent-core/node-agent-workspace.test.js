import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs/promises";import os from "node:os";import path from "node:path";import {createNodeAgentWorkspace} from "./node-agent-workspace.js";
test("composed workspace blocks writes until approved and patch uses preconditions",async()=>{const dir=await fs.mkdtemp(path.join(os.tmpdir(),"nexus-agent-"));try{const w=createNodeAgentWorkspace(dir);await assert.rejects(w.write("src/a.js","x"),/approval_required/);await w.write("src/a.js","one",{approved:true});const out=await w.applyOperations([{type:"update",path:"src/a.js",expectedContent:"one",content:"two"}],{approved:true});assert.equal(out.status,"applied");assert.equal(await w.host.read("src/a.js"),"two");}finally{await fs.rm(dir,{recursive:true,force:true});}});
test("denies unapproved delete",async()=>{const dir=await fs.mkdtemp(path.join(os.tmpdir(),"nexus-agent-"));try{const w=createNodeAgentWorkspace(dir);await w.write("src/x","data",{approved:true});await assert.rejects(w.remove("src/x"),/approval_required/);}finally{await fs.rm(dir,{recursive:true,force:true});}});

test("persists recovery journal snapshots in workspace-private metadata",async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),"nexus-journal-"));
 try{
  const w=createNodeAgentWorkspace(dir);
  await w.write("src/a.js","before",{approved:true});
  await w.applyOperations([{type:"update",path:"src/a.js",expectedContent:"before",content:"after"}],{approved:true});
  const journalFile=path.join(dir,".nexus","recovery-journal.json");
  const saved=JSON.parse(await fs.readFile(journalFile,"utf8"));
  assert.equal(saved.length,1);assert.equal(saved[0].original,"before");assert.equal(saved[0].status,"applied");
  const reopened=createNodeAgentWorkspace(dir);
  assert.equal(reopened.journal.list().length,1);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
