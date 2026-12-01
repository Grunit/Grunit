import test from "node:test";
import assert from "node:assert/strict";
import {createRecoveryJournal,KEY,MAX_ENTRIES} from "./recovery-journal.js";
function store(){const data={};return {data,getItem:k=>data[k]??null,setItem:(k,v)=>data[k]=v};}
test("journal persists bounded entries and state transitions",()=>{
 const s=store(),j=createRecoveryJournal(s);
 const e=j.append({taskId:"task-1",path:"src/a.js",operation:"update",original:"old",proposed:"new"});
 assert.equal(e.status,"prepared");assert.equal(j.pending().length,1);
 j.markApplied(e.id);assert.equal(j.pending().length,0);
 j.markRolledBack(e.id);assert.equal(j.get(e.id).status,"rolled_back");
 assert.ok(s.data[KEY]);
});
test("journal rejects invalid operations, paths and oversized snapshots",()=>{
 const j=createRecoveryJournal(store());
 assert.throws(()=>j.append({path:"",operation:"create"}),/Invalid recovery path/);
 assert.throws(()=>j.append({path:"../outside",operation:"create",proposed:"x"}),/Invalid recovery path/);
 assert.throws(()=>j.append({path:"x",operation:"rename"}),/Invalid recovery operation/);
 assert.throws(()=>j.append({path:"x",operation:"create",proposed:"x".repeat(20001)}),/too large/);
});
test("import/export validate and merge by id",()=>{
 const j=createRecoveryJournal(store());
 const row=j.append({id:"entry-1",path:"file",operation:"create",proposed:"code"});
 const exported=j.exportJSON(),second=createRecoveryJournal(store());
 assert.equal(second.importJSON(exported),1);assert.equal(second.get(row.id).path,"file");
 assert.throws(()=>second.importJSON("not json"),/Invalid recovery JSON/);
});
test("rollback failure remains pending and clearResolved never removes it",()=>{
 const j=createRecoveryJournal(store()),e=j.append({path:"f",operation:"delete",original:"content"});
 j.markRollbackFailed(e.id);assert.equal(j.pending()[0].status,"rollback_failed");
 assert.equal(j.clearResolved(),0);assert.equal(j.get(e.id).status,"rollback_failed");
});
test("corrupt journal fails closed without overwriting source data",()=>{
 const s=store();s.data[KEY]="{broken";const j=createRecoveryJournal(s);
 assert.throws(()=>j.list(),/corrupted/);assert.equal(s.data[KEY],"{broken");
});
test("invalid records are rejected instead of silently filtered",()=>{
 const s=store();s.data[KEY]=JSON.stringify([{seq:1,id:"x",path:"../escape",operation:"create",original:null,proposed:"x",status:"prepared",taskId:"",createdAt:null}]);
 assert.throws(()=>createRecoveryJournal(s).pending(),/invalid record/);
});
test("duplicate ids and non-monotonic sequence are rejected",()=>{
 const s=store(),j=createRecoveryJournal(s);j.append({path:"a",operation:"create",proposed:"x"});
 const rows=JSON.parse(s.data[KEY]);rows.push({...rows[0],seq:2});s.data[KEY]=JSON.stringify(rows);
 assert.throws(()=>j.list(),/sequence or id conflict/);
});
test("full journal never discards unresolved recovery snapshots",()=>{
 const s=store(),j=createRecoveryJournal(s);
 for(let i=0;i<MAX_ENTRIES;i++)j.append({path:"f"+i,operation:"create",proposed:"x"});
 assert.throws(()=>j.append({path:"overflow",operation:"create",proposed:"x"}),/unresolved-entry limit/);
 assert.equal(j.pending().length,MAX_ENTRIES);assert.equal(j.get("recovery-1").path,"f0");
});
test("full journal prunes only resolved entries before adding new snapshots",()=>{
 const s=store(),j=createRecoveryJournal(s);
 for(let i=0;i<MAX_ENTRIES;i++){const e=j.append({path:"f"+i,operation:"create",proposed:"x"});j.markApplied(e.id);}
 const next=j.append({path:"fresh",operation:"create",proposed:"y"});
 assert.equal(j.list().length,MAX_ENTRIES);assert.equal(j.get("recovery-1"),null);assert.equal(j.get(next.id).path,"fresh");
});
test("import rejects malformed semantic snapshots and conflicting sequence",()=>{
 const j=createRecoveryJournal(store());
 const invalid=[{seq:1,id:"bad",path:"f",operation:"create",original:"not-null",proposed:"x",status:"prepared",taskId:"",createdAt:null}];
 assert.throws(()=>j.importJSON(JSON.stringify(invalid)),/invalid record/);
});
