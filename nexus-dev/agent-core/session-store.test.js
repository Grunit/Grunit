import test from "node:test";
import assert from "node:assert/strict";
import {createSessionStore,KEY} from "./session-store.js";
function memory(){const m=new Map();return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)};}
const snap=(id)=>({id,task:"build",state:"planning",actions:0,retries:0,history:[]});
test("saves, reads and removes snapshots",()=>{const s=createSessionStore(memory());s.save(snap("a"));assert.equal(s.get("a").task,"build");s.remove("a");assert.equal(s.get("a"),null);});
test("import validates and merges snapshots",()=>{const s=createSessionStore(memory());s.importJSON(JSON.stringify([snap("b")]));assert.equal(s.list().length,1);assert.throws(()=>s.importJSON("[{}]"));});
test("rejects malformed snapshot and corrupt storage",()=>{const m=memory();m.setItem(KEY,"broken");const s=createSessionStore(m);assert.deepEqual(s.list(),[]);assert.throws(()=>s.save({}),/Invalid session/);});
