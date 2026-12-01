// Run locally with: node --test local-memory.test.js
const test=require("node:test");
const assert=require("node:assert/strict");
const memory=require("./local-memory.js");
function storageMock(){const data=new Map();return {getItem:k=>data.has(k)?data.get(k):null,setItem:(k,v)=>data.set(k,v)};}
test("memory stores and searches lessons",()=>{
 const m=memory.createMemory(storageMock());
 const lesson={topic:"Gradle offline build",symptom:"Dependency missing",cause:"Not cached",fix:"Install dependency before offline mode",prevention:"Warm dependency cache",confidence:"high"};
 const saved=m.addLesson(lesson);
 assert.equal(m.load().length,1);
 assert.equal(m.search("gradle").length,1);
 assert.equal(m.search("nothing").length,0);
 assert.equal(m.remove(saved.id),true);
 assert.equal(m.load().length,0);
});
test("rejects incomplete lessons",()=>{
 const m=memory.createMemory(storageMock());
 assert.throws(()=>m.addLesson({topic:"bad"}),/Lesson missing field/);
});
