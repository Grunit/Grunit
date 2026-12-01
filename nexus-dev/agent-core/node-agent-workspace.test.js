import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs/promises";import os from "node:os";import path from "node:path";import {createNodeAgentWorkspace} from "./node-agent-workspace.js";
test("composed workspace blocks writes until approved and patch uses preconditions",async()=>{const dir=await fs.mkdtemp(path.join(os.tmpdir(),"nexus-agent-"));try{const w=createNodeAgentWorkspace(dir);await assert.rejects(w.write("src/a.js","x"),/approval_required/);await w.write("src/a.js","one",{approved:true});const out=await w.applyOperations([{type:"update",path:"src/a.js",expectedContent:"one",content:"two"}],{approved:true});assert.equal(out.status,"applied");assert.equal(await w.host.read("src/a.js"),"two");const entries=w.journal.list();assert.equal(entries.length,2);assert.equal(entries[0].operation,"create");assert.equal(entries[1].operation,"update");}finally{await fs.rm(dir,{recursive:true,force:true});}});
test("denies unapproved delete",async()=>{const dir=await fs.mkdtemp(path.join(os.tmpdir(),"nexus-agent-"));try{const w=createNodeAgentWorkspace(dir);await w.write("src/x","data",{approved:true});await assert.rejects(w.remove("src/x"),/approval_required/);assert.equal(await w.host.read("src/x"),"data");}finally{await fs.rm(dir,{recursive:true,force:true});}});
test("direct writes and deletes use the durable recovery journal",async()=>{const dir=await fs.mkdtemp(path.join(os.tmpdir(),"nexus-direct-journal-"));try{const w=createNodeAgentWorkspace(dir);await w.write("src/a.js","before",{approved:true});await w.write("src/a.js","after",{approved:true});await w.remove("src/a.js",{approved:true});const entries=w.journal.list();assert.equal(entries.length,3);assert.deepEqual(entries.map(x=>x.operation),["create","update","delete"]);assert.deepEqual(entries.map(x=>x.status),["applied","applied","applied"]);assert.equal(entries[0].original,null);assert.equal(entries[1].original,"before");assert.equal(entries[2].original,"after");assert.equal(await w.host.read("src/a.js"),null);}finally{await fs.rm(dir,{recursive:true,force:true});}});
test("persists recovery journal snapshots in workspace-private metadata",async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),"nexus-journal-"));
 try{
  const w=createNodeAgentWorkspace(dir);
  await w.write("src/a.js","before",{approved:true});
  await w.applyOperations([{type:"update",path:"src/a.js",expectedContent:"before",content:"after"}],{approved:true});
  const journalFile=path.join(dir,".nexus","recovery-journal.json");
  const saved=JSON.parse(await fs.readFile(journalFile,"utf8"));
  assert.equal(saved.length,2);assert.equal(saved[0].original,null);assert.equal(saved[0].status,"applied");assert.equal(saved[1].original,"before");assert.equal(saved[1].status,"applied");
  const reopened=createNodeAgentWorkspace(dir);
  assert.equal(reopened.journal.list().length,2);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
test("rejects a symlinked recovery metadata directory",async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),"nexus-journal-link-"));
 const outside=await fs.mkdtemp(path.join(os.tmpdir(),"nexus-journal-outside-"));
 try{
  await fs.symlink(outside,path.join(dir,".nexus"),"dir");
  const w=createNodeAgentWorkspace(dir);
  assert.throws(()=>w.journal.list(),/recovery_storage_directory_unsafe/);
 }finally{await fs.rm(dir,{recursive:true,force:true});await fs.rm(outside,{recursive:true,force:true});}
});
test("rejects a symlinked journal file without reading its target",async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),"nexus-journal-file-link-"));
 const outside=await fs.mkdtemp(path.join(os.tmpdir(),"nexus-journal-target-"));
 try{
  await fs.mkdir(path.join(dir,".nexus"));
  const target=path.join(outside,"secret.json");
  await fs.writeFile(target,'[{"private":"must-not-be-read"}]');
  await fs.symlink(target,path.join(dir,".nexus","recovery-journal.json"));
  const w=createNodeAgentWorkspace(dir);
  assert.throws(()=>w.journal.list(),/recovery_storage_file_unsafe/);
 }finally{await fs.rm(dir,{recursive:true,force:true});await fs.rm(outside,{recursive:true,force:true});}
});
test("uses exclusive unique temporary files and leaves a stale temp symlink untouched",async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),"nexus-journal-temp-link-"));
 const outside=await fs.mkdtemp(path.join(os.tmpdir(),"nexus-journal-temp-target-"));
 try{
  const w=createNodeAgentWorkspace(dir);
  w.journal.list();
  const target=path.join(outside,"sentinel");
  await fs.writeFile(target,"unchanged");
  const stale=path.join(dir,".nexus","recovery-journal.json.tmp");
  await fs.symlink(target,stale);
  await w.write("src/a.js","safe",{approved:true});
  assert.equal(await fs.readFile(target,"utf8"),"unchanged");
  assert.equal((await fs.lstat(stale)).isSymbolicLink(),true);
 }finally{await fs.rm(dir,{recursive:true,force:true});await fs.rm(outside,{recursive:true,force:true});}
});
