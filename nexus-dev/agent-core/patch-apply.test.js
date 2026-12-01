import test from "node:test";import assert from "node:assert/strict";
import { applyFileOperations as applyFileOperationsCore } from "./patch-apply.js";
import { createRecoveryJournal } from "./recovery-journal.js";
function testJournal(){const storage={data:null,getItem(){return this.data;},setItem(key,value){this.data=value;}};return createRecoveryJournal(storage);}
function applyFileOperations(adapter,operations,approved=false,opts={}) {
 return applyFileOperationsCore(adapter,operations,approved,{journal:opts.journal||testJournal(),...opts});
}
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

test("preflights all operations so a later validation failure prevents earlier writes",async()=>{
 const files={"existing.txt":"old"};let writes=0;
 const a={read:async p=>files[p]??null,write:async(p,c)=>{writes++;files[p]=c},remove:async p=>delete files[p]};
 await assert.rejects(applyFileOperations(a,[{type:"create",path:"new.txt",content:"first"},{type:"update",path:"existing.txt",expectedContent:"wrong",content:"later"}],true),/stale_content_conflict/);
 assert.equal(files["new.txt"],undefined);assert.equal(writes,0);
});
test("rejects duplicate paths during preflight",async()=>{
 const files={};const a={read:async p=>files[p]??null,write:async(p,c)=>files[p]=c,remove:async p=>delete files[p]};
 await assert.rejects(applyFileOperations(a,[{type:"create",path:"x.txt",content:"1"},{type:"create",path:"x.txt",content:"2"}],true),/duplicate_operation_path/);
 assert.equal(files["x.txt"],undefined);
});

test("rolls back earlier changes when a later adapter write fails",async()=>{
 const files={"old.txt":"original"};let failOnce=true;
 const a={read:async p=>files[p]??null,write:async(p,c)=>{if(p==="new.txt"&&failOnce){failOnce=false;throw new Error("disk_failure");}files[p]=c;},remove:async p=>delete files[p]};
 await assert.rejects(applyFileOperations(a,[{type:"update",path:"old.txt",expectedContent:"original",content:"changed"},{type:"create",path:"new.txt",content:"new"}],true),err=>err.message==="patch_failed_rolled_back");
 assert.equal(files["old.txt"],"original");assert.equal(files["new.txt"],undefined);
});
test("reports rollback failure separately from mutation failure",async()=>{
 const files={"a.txt":"old-a","b.txt":"old-b"};let writeCount=0;
 const a={read:async p=>files[p]??null,write:async(p,c)=>{writeCount++;if(writeCount===2)throw new Error("mutation_failure");if(writeCount===3)throw new Error("rollback_failure");files[p]=c;},remove:async p=>delete files[p]};
 await assert.rejects(applyFileOperations(a,[{type:"update",path:"a.txt",expectedContent:"old-a",content:"new-a"},{type:"update",path:"b.txt",expectedContent:"old-b",content:"new-b"}],true),err=>err.message==="patch_failed_rollback_incomplete"&&err.rollbackErrors.length===1);
});

test("requires rollback capabilities before creating files",async()=>{
 const files={};const adapter={read:async p=>files[p]??null,write:async(p,c)=>files[p]=c};
 await assert.rejects(applyFileOperations(adapter,[{type:"create",path:"new.txt",content:"x"}],true),/rollback_remove_not_supported/);
 assert.equal(files["new.txt"],undefined);
});

test("rechecks target content before mutation and preserves concurrent drift",async()=>{
 const files={"a.txt":"old"};let reads=0,writes=0;
 const adapter={read:async p=>{reads++;if(reads===1)return "old";files[p]="concurrent-change";return files[p];},write:async(p,c)=>{writes++;files[p]=c;},remove:async p=>delete files[p]};
 await assert.rejects(applyFileOperations(adapter,[{type:"update",path:"a.txt",expectedContent:"old",content:"new"}],true),/concurrent_content_conflict/);
 assert.equal(writes,0);assert.equal(files["a.txt"],"concurrent-change");
});

test("journals snapshots before writes and marks successful operations applied",async()=>{
 const files={};const storage={data:null,getItem(){return this.data;},setItem(k,v){this.data=v;}};
 const {createRecoveryJournal}=await import("./recovery-journal.js");const journal=createRecoveryJournal(storage);
 const adapter={read:async p=>files[p]??null,write:async(p,c)=>files[p]=c,remove:async p=>delete files[p]};
 await applyFileOperations(adapter,[{type:"create",path:"new.txt",content:"new"}],true,{journal,taskId:"task-1"});
 const rows=journal.list();assert.equal(rows.length,1);assert.equal(rows[0].status,"applied");assert.equal(rows[0].original,null);assert.equal(rows[0].proposed,"new");assert.equal(rows[0].taskId,"task-1");
});
test("journals attempted operation and marks it rolled back after write failure",async()=>{
 const files={"a.txt":"old"};const storage={data:null,getItem(){return this.data;},setItem(k,v){this.data=v;}};
 const {createRecoveryJournal}=await import("./recovery-journal.js");const journal=createRecoveryJournal(storage);
 const adapter={read:async p=>files[p]??null,write:async(p,c)=>{if(c==="new")throw new Error("write failure");files[p]=c;},remove:async p=>delete files[p]};
 await assert.rejects(applyFileOperations(adapter,[{type:"update",path:"a.txt",expectedContent:"old",content:"new"}],true,{journal}),/patch_failed_rolled_back/);
 assert.equal(journal.list()[0].status,"rolled_back");assert.equal(files["a.txt"],"old");
});

test("fails closed when no durable recovery journal is supplied",async()=>{
 const files={};const adapter={read:async p=>files[p]??null,write:async(p,c)=>files[p]=c,remove:async p=>delete files[p]};
 await assert.rejects(applyFileOperationsCore(adapter,[{type:"create",path:"new.txt",content:"x"}],true),/durable_recovery_journal_required/);
 assert.equal(files["new.txt"],undefined);
});
test("does not mutate when journal cannot persist pre-change snapshot",async()=>{
 const files={};let writes=0;const adapter={read:async p=>files[p]??null,write:async(p,c)=>{writes++;files[p]=c;},remove:async p=>delete files[p]};
 const journal={append(){throw new Error("journal_storage_full");},markApplied(){},markRolledBack(){},markRollbackFailed(){}};
 await assert.rejects(applyFileOperationsCore(adapter,[{type:"create",path:"new.txt",content:"x"}],true,{journal}),/journal_storage_full/);
 assert.equal(writes,0);assert.equal(files["new.txt"],undefined);
});


test("rollback does not delete a concurrent file created after a failed create",async()=>{
 const files={};const storage={data:null,getItem(){return this.data;},setItem(k,v){this.data=v;}};
 const {createRecoveryJournal}=await import("./recovery-journal.js");const journal=createRecoveryJournal(storage);
 const adapter={read:async p=>files[p]??null,write:async(p,c)=>{if(c==="ours"){files[p]="concurrent";throw new Error("disk failure");}files[p]=c;},remove:async p=>delete files[p]};
 await assert.rejects(applyFileOperations(adapter,[{type:"create",path:"new.txt",content:"ours"}],true,{journal}),err=>err.message==="patch_failed_rollback_incomplete");
 assert.equal(files["new.txt"],"concurrent");
});

test("rollback refuses to overwrite concurrent content drift after update failure",async()=>{
 const files={"a.txt":"old"};let fail=true;
 const storage={data:null,getItem(){return this.data;},setItem(k,v){this.data=v;}};
 const {createRecoveryJournal}=await import("./recovery-journal.js");const journal=createRecoveryJournal(storage);
 const adapter={read:async p=>files[p]??null,write:async(p,c)=>{if(c==="new"&&fail){fail=false;files[p]="concurrent";throw new Error("write failure");}files[p]=c;},remove:async p=>delete files[p]};
 await assert.rejects(applyFileOperations(adapter,[{type:"update",path:"a.txt",expectedContent:"old",content:"new"}],true,{journal}),err=>err.message==="patch_failed_rollback_incomplete");
 assert.equal(files["a.txt"],"concurrent");
});
