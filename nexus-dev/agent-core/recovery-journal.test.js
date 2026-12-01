import test from "node:test";
import assert from "node:assert/strict";
import {createRecoveryJournal,KEY} from "./recovery-journal.js";
function store(){const data={};return {data,getItem:k=>data[k]??null,setItem:(k,v)=>data[k]=v};}
test("journal persists bounded entries and state transitions",()=>{
 const s=store(),j=createRecoveryJournal(s);
 const e=j.append({taskId:"task-1",path:"src/a.js",operation:"update",original:"old",proposed:"new"});
 assert.equal(e.status,"prepared");assert.equal(j.pending().length,1);
 j.markApplied(e.id);assert.equal(j.pending().length,0);
 j.markRolledBack(e.id);assert.equal(j.get(e.id).status,"rolled_back");
 assert.ok(s.data[KEY]);
});
test("journal rejects invalid and oversized records",()=>{
 const j=createRecoveryJournal(store());
 assert.throws(()=>j.append({path:"",operation:"create"}),/Invalid recovery path/);
 assert.throws(()=>j.append({path:"x",operation:"rename"}),/Invalid recovery operation/);
 assert.throws(()=>j.append({path:"x",operation:"create",proposed:"x".repeat(20001)}),/too large/);
});
test("import/export validate and merge by id",()=>{
 const j=createRecoveryJournal(store());
 const row=j.append({id:"entry-1",path:"file",operation:"create",proposed:"code"});
 const exported=j.exportJSON();const second=createRecoveryJournal(store());
 assert.equal(second.importJSON(exported),1);assert.equal(second.get(row.id).path,"file");
 assert.throws(()=>second.importJSON("not json"),/Invalid recovery JSON/);
});
test("rollback failure remains pending for operator recovery",()=>{
 const j=createRecoveryJournal(store()),e=j.append({path:"f",operation:"delete",original:"content"});
 j.markRollbackFailed(e.id);assert.equal(j.pending()[0].status,"rollback_failed");
 j.clearResolved();assert.equal(j.get(e.id).status,"rollback_failed");
});
