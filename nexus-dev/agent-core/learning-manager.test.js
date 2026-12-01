import test from "node:test";
import assert from "node:assert/strict";
import {LearningManager,MemoryStore} from "./learning-manager.js";
test("rejects unverified lesson",async()=>{const l=new LearningManager(new MemoryStore());await assert.rejects(()=>l.record({topic:"x",lesson:"y"}));});
test("stores and searches verified lesson",async()=>{const l=new LearningManager(new MemoryStore());await l.record({topic:"Android",lesson:"Check Logcat after crash",verified:true,tags:["debug"]});assert.equal((await l.find("logcat")).length,1);});
