import test from "node:test";
import assert from "node:assert/strict";
import {createRecoveryJournal} from "./recovery-journal.js";
import {recoverPendingOperations} from "./recovery-runner.js";
function makeJournal(){
 const store={value:null,getItem(){return this.value;},setItem(k,v){this.value=v;}};
 return createRecoveryJournal(store);
}
function adapter(files){
 return {read:async p=>files[p]??null,write:async(p,c)=>{files[p]=c;},remove:async p=>{delete files[p];}};
}
test("dry run describes recovery without changing files or journal",async()=>{
 const files={"src/a.js":"new"},j=makeJournal(),e=j.append({path:"src/a.js",operation:"update",original:"old",proposed:"new"});
 const out=await recoverPendingOperations(adapter(files),j);
 assert.equal(out.status,"approval_required");assert.equal(out.results[0].status,"would_restore");
 assert.equal(files["src/a.js"],"new");assert.equal(j.get(e.id).status,"prepared");
});
test("approved recovery restores interrupted update and verifies snapshot",async()=>{
 const files={"src/a.js":"new"},j=makeJournal(),e=j.append({path:"src/a.js",operation:"update",original:"old",proposed:"new"});
 const out=await recoverPendingOperations(adapter(files),j,{approved:true});
 assert.equal(out.results[0].status,"restored");assert.equal(files["src/a.js"],"old");assert.equal(j.get(e.id).status,"rolled_back");
});
test("recovery removes an interrupted create",async()=>{
 const files={"new.js":"created"},j=makeJournal(),e=j.append({path:"new.js",operation:"create",original:null,proposed:"created"});
 const out=await recoverPendingOperations(adapter(files),j,{approved:true});
 assert.equal(out.results[0].status,"restored");assert.equal(files["new.js"],undefined);assert.equal(j.get(e.id).status,"rolled_back");
});
test("recovery restores an interrupted delete",async()=>{
 const files={},j=makeJournal(),e=j.append({path:"old.js",operation:"delete",original:"before",proposed:null});
 const out=await recoverPendingOperations(adapter(files),j,{approved:true});
 assert.equal(out.results[0].status,"restored");assert.equal(files["old.js"],"before");assert.equal(j.get(e.id).status,"rolled_back");
});
test("already restored entry is resolved idempotently",async()=>{
 const files={"a":"original"},j=makeJournal(),e=j.append({path:"a",operation:"update",original:"original",proposed:"changed"});
 const out=await recoverPendingOperations(adapter(files),j,{approved:true});
 assert.equal(out.results[0].status,"already_restored");assert.equal(j.get(e.id).status,"rolled_back");
});
test("concurrent content conflict is never overwritten",async()=>{
 const files={"a":"user-edit"},j=makeJournal(),e=j.append({path:"a",operation:"update",original:"old",proposed:"agent-edit"});
 const out=await recoverPendingOperations(adapter(files),j,{approved:true});
 assert.equal(out.results[0].status,"conflict");assert.equal(files.a,"user-edit");assert.equal(j.get(e.id).status,"rollback_failed");
});
test("unsafe journal paths are never accessed",async()=>{
 let reads=0;const a={read:async()=>{reads++;return null;}},j={pending:()=>[{id:"bad",path:"../outside",operation:"create",original:null,proposed:"x",status:"prepared"}],markRolledBack(){throw new Error("must_not_mark");},markRollbackFailed(){throw new Error("must_not_mark");}};
 const out=await recoverPendingOperations(a,j,{approved:true});
 assert.equal(out.results[0].status,"unsafe_path");assert.equal(reads,0);
});
test("provider failure remains pending for a later retry",async()=>{
 const files={"a":"new"},j=makeJournal(),e=j.append({path:"a",operation:"update",original:"old",proposed:"new"});
 const a={read:async p=>files[p]??null,write:async()=>{throw new Error("provider_offline");}};
 const out=await recoverPendingOperations(a,j,{approved:true});
 assert.equal(out.results[0].status,"failed");assert.equal(j.get(e.id).status,"rollback_failed");assert.equal(files.a,"new");
});
