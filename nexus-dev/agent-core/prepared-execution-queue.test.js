const assert=require("node:assert/strict");
const {prepareExecutionQueue}=require("./prepared-execution-queue.js");
const plan={steps:[{id:"inspect",action:"inspect",dependsOn:[]},{id:"edit",action:"update",dependsOn:["inspect"]},{id:"test",action:"test",dependsOn:["edit"]}]};
let r=prepareExecutionQueue(plan);assert.equal(r.status,"awaiting_approval");assert.equal(r.queue[1].state,"queued");
r=prepareExecutionQueue(plan,{approved:true});assert.equal(r.status,"ready");assert.equal(r.queue.length,3);
assert.equal(prepareExecutionQueue({steps:[]}).reason,"invalid_plan");
assert.equal(prepareExecutionQueue({steps:[{id:"x",action:"test",dependsOn:["missing"]}]}).reason,"invalid_dependency_reference");
assert.equal(prepareExecutionQueue({steps:[{id:"a",action:"inspect",dependsOn:["b"]},{id:"b",action:"test",dependsOn:[]}]}).reason,"dependency_order");
console.log("prepared execution queue tests passed");
