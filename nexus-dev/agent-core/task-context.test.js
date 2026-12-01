const assert=require("assert");const context=require("./task-context");
const router={plan:t=>({task:t,skills:["project-analysis","testing-and-repair"],steps:["inspect"],requiresApproval:["network"]})};
const loader={loadMany:async ids=>ids.map(id=>({id,text:"guide:"+id}))};
const memory={search:async(q,o)=>[{title:"Verified",lesson:"Use bounded changes",tags:["safe"],verified:true},{title:"Unverified",lesson:"ignore",tags:[],verified:false}]};
(async()=>{const result=await context.build("repair project",{router,loader,memory});assert.equal(result.task,"repair project");assert.equal(result.skills.length,2);assert.equal(result.verifiedLessons.length,2);assert.equal(result.offline,true);assert.equal(result.networkAllowed,false);console.log("task-context tests passed");})().catch(e=>{console.error(e);process.exitCode=1;});
