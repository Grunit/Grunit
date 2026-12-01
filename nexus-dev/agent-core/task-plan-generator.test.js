const assert=require("assert");
const planner=require("./task-plan-generator");
const plan=planner.makeTaskPlan({type:"bugfix",request:"Исправь ошибку",fileHints:["MainActivity.kt"]});
assert.equal(plan.steps.length,5);assert.equal(plan.steps[0].action,"inspect");assert.equal(plan.steps[1].id,"reproduce");assert.equal(plan.steps[4].id,"verify");assert.equal(plan.steps[0].dependsOn.length,0);assert.equal(plan.steps[1].dependsOn[0],"inspect");assert.equal(plan.requiresApproval,true);
const explain=planner.makeTaskPlan({type:"explain",request:"Объясни код"});assert.equal(explain.steps.length,2);assert.equal(explain.requiresApproval,false);
assert.throws(()=>planner.makeTaskPlan(null));
console.log("task-plan generator tests passed");
