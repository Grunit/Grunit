const assert=require("assert");const p=require("./planner-output");
const x=p.parse(JSON.stringify({summary:"Build app",steps:[{type:"inspect",title:"Inspect project"},{type:"write",title:"Modify code",approved:true}]}));
assert.equal(x.steps[1].approved,false);assert.equal(x.steps[1].approvalRequired,true);assert.equal(x.needsApproval,true);
assert.throws(()=>p.parse("not json"));assert.throws(()=>p.parse(JSON.stringify({steps:[{type:"shell",title:"run"}]})));assert.throws(()=>p.parse(JSON.stringify({steps:Array(13).fill({type:"inspect",title:"step"})})));
console.log("planner-output tests passed");
