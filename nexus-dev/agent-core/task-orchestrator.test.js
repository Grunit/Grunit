const test=require("node:test"),assert=require("node:assert/strict"),o=require("./task-orchestrator");
test("creates task and bounded iterations",()=>{const t=o.create("build web app",{maxIterations:99});assert.equal(t.maxIterations,10);assert.equal(o.nextIteration(t),true);assert.equal(t.iteration,1);});
test("permissions default denied and explicit",()=>{const t=o.create("change files");assert.equal(o.requestPermission(t,"write"),false);const u=o.create("execute",{allowExecute:true});assert.equal(o.requestPermission(u,"execute"),true);});
test("plan transitions and step statuses",()=>{const t=o.create("task");o.setPlan(t,["inspect","edit","test"]);o.markStep(t,"step-1","done");assert.equal(t.plan[0].status,"done");o.transition(t,"planning","plan made");assert.equal(t.phase,"planning");});
test("cancel is terminal",()=>{const t=o.create("cancel me");o.cancel(t);assert.throws(()=>o.transition(t,"planning"));});
