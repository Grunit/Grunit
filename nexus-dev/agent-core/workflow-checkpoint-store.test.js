import test from "node:test";
import assert from "node:assert/strict";
import {createWorkflowCheckpointStore,KEY} from "./workflow-checkpoint-store.js";
function memory(){const data=new Map();return {getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v)};}
const sample={id:"flow-1",task:"Build demo",profile:"node-test",phase:"planned",updatedAt:1,planning:{networkAllowed:false,requiresApproval:true,project:{projectName:"Demo"}}};
test("stores and retrieves bounded offline workflow checkpoints",()=>{
 const storage=memory(),store=createWorkflowCheckpointStore(storage);
 store.save(sample);
 assert.deepEqual(store.get("flow-1"),sample);
 assert.equal(store.list()[0].phase,"planned");
 assert.ok(storage.getItem(KEY));
});
test("updates an existing checkpoint without duplicating it",()=>{
 const store=createWorkflowCheckpointStore(memory());store.save(sample);
 store.save({...sample,phase:"creating",updatedAt:2});store.save({...sample,phase:"created",updatedAt:3});
 assert.equal(store.list().length,1);assert.equal(store.get("flow-1").phase,"created");
});
test("rejects malformed or oversized checkpoints",()=>{
 const store=createWorkflowCheckpointStore(memory());
 assert.throws(()=>store.save({...sample,id:"../escape"}));
 assert.throws(()=>store.save({...sample,task:"x".repeat(8001)}));
});
test("ignores corrupt persisted data",()=>{
 const storage=memory();storage.setItem(KEY,"not-json");
 const store=createWorkflowCheckpointStore(storage);assert.deepEqual(store.list(),[]);
});
test("rejects invalid phase jumps and preserves last checkpoint",()=>{const store=createWorkflowCheckpointStore(memory());store.save(sample);assert.throws(()=>store.save({...sample,phase:"completed",updatedAt:2}),/Invalid workflow checkpoint transition/);assert.equal(store.get("flow-1").phase,"planned");});
test("terminal phases cannot be used for new checkpoints",()=>{const store=createWorkflowCheckpointStore(memory());assert.throws(()=>store.save({...sample,phase:"completed"}),/Invalid initial workflow checkpoint phase/);store.save(sample);store.save({...sample,phase:"creating",updatedAt:2});store.save({...sample,phase:"created",updatedAt:3});store.save({...sample,phase:"completed",updatedAt:4});assert.throws(()=>store.save({...sample,phase:"planned",updatedAt:5}),/Invalid workflow checkpoint transition/);});
test("allows same phase metadata refresh",()=>{const store=createWorkflowCheckpointStore(memory());store.save(sample);store.save({...sample,updatedAt:2});assert.equal(store.get("flow-1").updatedAt,2);});
test("checkpoint task and profile identity cannot be rewritten",()=>{
 const store=createWorkflowCheckpointStore(memory());store.save(sample);
 assert.throws(()=>store.save({...sample,task:"Different task"}),/identity is immutable/);
 assert.throws(()=>store.save({...sample,profile:"different-profile"}),/identity is immutable/);
 assert.equal(store.get("flow-1").task,sample.task);assert.equal(store.get("flow-1").profile,sample.profile);
});
test("rejects invalid timestamps, empty profile, and timestamp regression",()=>{
 const store=createWorkflowCheckpointStore(memory());
 assert.throws(()=>store.save({...sample,updatedAt:NaN}),/Invalid workflow checkpoint/);
 assert.throws(()=>store.save({...sample,updatedAt:-1}),/Invalid workflow checkpoint/);
 assert.throws(()=>store.save({...sample,updatedAt:"1"}),/Invalid workflow checkpoint/);
 assert.throws(()=>store.save({...sample,profile:""}),/Invalid workflow checkpoint/);
 store.save(sample);assert.throws(()=>store.save({...sample,updatedAt:0}),/timestamp cannot regress/);
});


test("resumable returns only nonterminal checkpoints newest first",()=>{
 const store=createWorkflowCheckpointStore(memory());
 store.save({...sample,id:"flow-old",updatedAt:1});
 store.save({...sample,id:"flow-new",updatedAt:3});
 store.save({...sample,id:"flow-terminal",phase:"denied",updatedAt:2});
 assert.deepEqual(store.resumable().map(x=>x.id),["flow-new","flow-old"]);
});
test("resumable includes checkpoints that are currently creating or created",()=>{
 const store=createWorkflowCheckpointStore(memory());store.save(sample);
 store.save({...sample,phase:"creating",updatedAt:2});
 store.save({...sample,phase:"created",updatedAt:3});
 assert.deepEqual(store.resumable().map(x=>x.phase),["created"]);
});
