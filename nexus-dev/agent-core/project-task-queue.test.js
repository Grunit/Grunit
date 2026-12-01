import { createTaskQueue } from "./project-task-queue.js";
import test from "node:test"; import assert from "node:assert/strict";
test("queue adds, updates, removes tasks",()=>{const m=new Map();const q=createTaskQueue({storage:{get:k=>m.get(k),set:(k,v)=>m.set(k,v)}});const t=q.add({title:"Fix build"});assert.equal(t.status,"queued");assert.equal(q.update(t.id,"done").status,"done");assert.equal(q.remove(t.id),true);assert.equal(q.list().length,0);});
test("rejects invalid status",()=>{const m=new Map();const q=createTaskQueue({storage:{get:k=>m.get(k),set:(k,v)=>m.set(k,v)}});const t=q.add({title:"Task"});assert.throws(()=>q.update(t.id,"magic"));});
