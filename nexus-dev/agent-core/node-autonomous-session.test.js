import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {createNodeAutonomousSession} from "./node-autonomous-session.js";
const validPlan={summary:"Test plan",steps:[{id:"s1",title:"Create feature"}]};
const validProjectPlan={
 summary:"Create an Android task planner",
 project:{platform:"android",projectName:"Planner",screenId:"workspace",screenTitle:"Task Planner",screenDescription:"Plan and track tasks",includeDatabase:true,includeApi:true,tableName:"tasks",resourceName:"tasks"},
 steps:[
  {id:"inspect",title:"Inspect requirements"},
  {id:"design",title:"Design task data model",dependsOn:["inspect"]},
  {id:"generate",title:"Generate application layers",dependsOn:["design"]}
 ]
};
function makeSession({approval=async()=>true,repairPlanner}={}){
 return createNodeAutonomousSession(process.cwd(),{
  runtime:{generate:async()=>JSON.stringify(validPlan),networkEnabled:false},
  approval,
  stepExecutor:async()=>({status:"ok"}),
  repairPlanner,
  commandLimits:{timeoutMs:5000,outputBytes:1000,maxArgs:10}
 });
}
test("session requires an offline runtime and supplies a safe default executor",()=>{
 assert.throws(()=>createNodeAutonomousSession(".",{}),/local runtime/);
 const session=createNodeAutonomousSession(".",{runtime:{generate:async()=>"",networkEnabled:false},approval:async()=>true});
 assert.equal(typeof session.executeStep,"function");
});
test("session exposes planning, execution, verification and repair",()=>{
 const session=makeSession();
 for(const key of ["run","plan","planProject","createProjectFromTask","runAndVerify","verify","repair"])assert.equal(typeof session[key],"function");
});
test("runAndVerify refuses verification when execution is incomplete",async()=>{
 const session=createNodeAutonomousSession(process.cwd(),{
  runtime:{generate:async()=>JSON.stringify(validPlan),networkEnabled:false},
  approval:async()=>true,
  stepExecutor:async()=>{throw new Error("step failed")}
 });
 const result=await session.runAndVerify("implement", "node-test");
 assert.equal(result.completed,false);
 assert.equal(result.verification,null);
});
test("runAndVerify uses the approval-gated predefined verifier",async()=>{
 let approved=0;
 const session=makeSession({approval:async()=>{approved++;return false;}});
 const result=await session.runAndVerify("implement", "node-test");
 assert.equal(result.completed,false);
 assert.equal(result.verification.status,"denied");
 assert.equal(approved,1);
});

test("run retrieves verified lessons as bounded untrusted context",async()=>{
 let plannedContext;
 const library={search:async(q,opts)=>[{summary:"Known fix",pattern:"Use the supported build task",verified:true,trustBoundary:"Historical data"}]};
 const session=createNodeAutonomousSession(process.cwd(),{
  runtime:{generate:async request=>{plannedContext=request.prompt;return JSON.stringify(validPlan);},networkEnabled:false},
  approval:async()=>true,solutionLibrary:library,projectId:"demo",
  stepExecutor:async()=>({status:"ok"})
 });
 const result=await session.run("fix build");
 assert.equal(result.verifiedSolutions.length,1);
 assert.match(plannedContext,/Known fix/);
});
test("failed or denied verification never stores a lesson",async()=>{
 let writes=0;
 const library={search:async()=>[],record:async()=>{writes++;}};
 const session=createNodeAgentHostlessDeniedSession(library);
 const result=await session.runAndVerify("implement","node-test",{},{
  summary:"Reusable fix",pattern:"Safe repair pattern",evidence:["test log"]
 });
 assert.equal(result.verification.status,"denied");
 assert.equal(writes,0);
});
function createNodeAgentHostlessDeniedSession(solutionLibrary){
 return createNodeAutonomousSession(process.cwd(),{
  runtime:{generate:async()=>JSON.stringify(validPlan),networkEnabled:false},
  approval:async()=>false,solutionLibrary,
  stepExecutor:async()=>({status:"ok"})
 });
}

test("failed steps are recorded in the optional recurring error index",async()=>{
 const errors=[];
 const session=createNodeAutonomousSession(process.cwd(),{
  runtime:{generate:async()=>JSON.stringify(validPlan),networkEnabled:false},
  approval:async()=>true,stepExecutor:async()=>{throw new Error("Gradle build failed: missing dependency");},
  errorIndex:{record:async(error,meta)=>{const item={error,...meta};errors.push(item);return item;}},
  projectId:"android-app"
 });
 const result=await session.run("build android");
 assert.equal(result.completed,false);
 assert.equal(result.diagnostics.length,1);
 assert.equal(errors[0].projectId,"android-app");
});

test("quality-gate block fails the autonomous step instead of counting it complete",async()=>{
 const session=createNodeAutonomousSession(process.cwd(),{
  runtime:{generate:async()=>JSON.stringify(validPlan),networkEnabled:false},
  approval:async()=>true,
  stepExecutor:async()=>({status:"blocked",reason:"quality_gate_blocked"})
 });
 const result=await session.run("add risky code");
 assert.equal(result.completed,false);
 assert.equal(result.execution.status,"failed");
 assert.match(result.execution.errors[0].error,/quality gate blocked/);
});

test("repair uses the local model by default and supplies bounded failure feedback",async()=>{
 let executions=0,modelCalls=0,repairPrompt="";
 const session=createNodeAutonomousSession(process.cwd(),{
  runtime:{networkEnabled:false,generate:async request=>{modelCalls++;repairPrompt=request.prompt;return JSON.stringify(validPlan);}},
  approval:async()=>true,
  stepExecutor:async()=>{executions++;if(executions===1)throw new Error("test compile failure");return {status:"ok"};}
 });
 const result=await session.repair("fix compilation",validPlan,{diagnostics:{findings:[{code:"TEST_FAILURE",severity:"high",message:"compile issue"}]}});
 assert.equal(result.status,"completed");
 assert.equal(executions,2);
 assert.equal(modelCalls,1);
 assert.match(repairPrompt,/FAILURE FEEDBACK/);
 assert.match(repairPrompt,/test compile failure/);
});
test("custom repair planner receives diagnostic feedback and remains offline",async()=>{
 let received;
 const session=createNodeAutonomousSession(process.cwd(),{
  runtime:{networkEnabled:false,generate:async()=>JSON.stringify(validPlan)},
  approval:async()=>true,
  stepExecutor:async()=>{throw new Error("missing import");},
  repairPlanner:async args=>{received=args;return validPlan;}
 });
 const result=await session.repair("fix import",validPlan,{});
 assert.equal(result.status,"failed");
 assert.equal(received.networkAllowed,false);
 assert.match(JSON.stringify(received.feedback.repairFeedback),/missing import/);
});

test("repairAndVerify does not learn when host verification is denied",async()=>{
 let approvals=0,writes=0;
 const session=createNodeAutonomousSession(process.cwd(),{
  runtime:{networkEnabled:false,generate:async()=>JSON.stringify(validPlan)},
  approval:async()=>{approvals++;return false;},
  stepExecutor:async()=>({status:"ok"}),
  solutionLibrary:{search:async()=>[],record:async()=>{writes++;}}
 });
 const result=await session.repairAndVerify("repair project",validPlan,"node-test",{},{
  summary:"A reusable fix",pattern:"A safe pattern",evidence:["test evidence"]
 });
 assert.equal(result.verified,false);
 assert.equal(result.verification.status,"denied");
 assert.equal(approvals,1);
 assert.equal(writes,0);
});

test("template creation requires explicit approval",async()=>{
 let request;
 const session=createNodeAutonomousSession(process.cwd(),{
  runtime:{generate:async()=>"",networkEnabled:false},
  approval:async value=>{request=value;return false;}
 });
 const result=await session.createFromTemplate({templateId:"web-vanilla",projectName:"Denied Demo"});
 assert.equal(result.status,"denied");
 assert.equal(result.networkAllowed,false);
 assert.equal(request.kind,"project_template");
});
test("approved template creation writes only validated create operations",async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),"nexus-template-"));
 try{
  const session=createNodeAutonomousSession(root,{
   runtime:{generate:async()=>"",networkEnabled:false},
   approval:async()=>true
  });
  const result=await session.createFromTemplate({templateId:"web-vanilla",projectName:"Generated Demo"});
  assert.equal(result.status,"applied");
  assert.equal(result.networkAllowed,false);
  const html=await fs.readFile(path.join(root,"index.html"),"utf8");
  assert.match(html,/Generated Demo/);
  assert.equal((await fs.readdir(root)).filter(name=>name!==".nexus").length,4);
  assert.ok((await fs.stat(path.join(root,".nexus","recovery-journal.json"))).isFile());
 }finally{await fs.rm(root,{recursive:true,force:true});}
});

test("UI screen generation is approval-gated and does not write on denial",async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),"nexus-ui-denied-"));
 try{
  let request;
  const session=createNodeAutonomousSession(root,{
   runtime:{generate:async()=>"",networkEnabled:false},
   approval:async value=>{request=value;return false;}
  });
  const result=await session.createUiScreen({platform:"web",screenId:"profile",title:"Profile"});
  assert.equal(result.status,"denied");
  assert.equal(result.networkAllowed,false);
  assert.equal(request.kind,"ui_screen");
  assert.deepEqual(await fs.readdir(root),[]);
 }finally{await fs.rm(root,{recursive:true,force:true});}
});
test("approved UI screen generation applies validated create-only files",async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),"nexus-ui-approved-"));
 try{
  const session=createNodeAutonomousSession(root,{
   runtime:{generate:async()=>"",networkEnabled:false},
   approval:async()=>true
  });
  const result=await session.createUiScreen({platform:"web",screenId:"profile",title:"Profile"});
  assert.equal(result.status,"applied");
  assert.equal(result.quality.status,"clear");
  const html=await fs.readFile(path.join(root,"screens","profile.html"),"utf8");
  assert.match(html,/Profile/);
  assert.equal((await fs.readdir(path.join(root,"screens"))).length,3);
 }finally{await fs.rm(root,{recursive:true,force:true});}
});

test("database schema generation is approval-gated and writes parameterized repository",async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),"nexus-db-approved-"));
 try{
  const session=createNodeAutonomousSession(root,{
   runtime:{generate:async()=>"{}",networkEnabled:false},
   approval:async request=>request.kind==="database_schema"
  });
  const result=await session.createDatabaseSchema({tableName:"tasks",fields:[{name:"id",type:"INTEGER",primaryKey:true},{name:"title",type:"TEXT"}]});
  assert.equal(result.status,"applied");
  assert.equal(result.networkAllowed,false);
  assert.equal(result.quality.status,"clear");
  const sql=await fs.readFile(path.join(root,"database","schema.sql"),"utf8");
  const repository=await fs.readFile(path.join(root,"database","tasks-repository.js"),"utf8");
  assert.match(sql,/CREATE TABLE IF NOT EXISTS/);
  assert.ok(repository.includes("VALUES (?, ?)"));
 }finally{await fs.rm(root,{recursive:true,force:true});}
});
test("database schema generation does not write without approval",async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),"nexus-db-denied-"));
 try{
  const session=createNodeAutonomousSession(root,{runtime:{generate:async()=>"{}",networkEnabled:false},approval:async()=>false});
  const result=await session.createDatabaseSchema({tableName:"tasks",fields:[{name:"id",type:"INTEGER",primaryKey:true}]});
  assert.equal(result.status,"denied");
  assert.deepEqual(await fs.readdir(root),[]);
 }finally{await fs.rm(root,{recursive:true,force:true});}
});

test("API layer creation is approval-gated and writes contract plus service",async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),"nexus-api-approved-"));
 try{
  let request;
  const session=createNodeAutonomousSession(root,{
   runtime:{generate:async()=>"{}",networkEnabled:false},
   approval:async value=>{request=value;return true;}
  });
  const result=await session.createApiLayer({resourceName:"tasks",fields:[{name:"title",type:"string",required:true}]});
  assert.equal(result.status,"applied");
  assert.equal(result.networkAllowed,false);
  assert.equal(request.kind,"api_layer");
  const contract=JSON.parse(await fs.readFile(path.join(root,"api","tasks-contract.json"),"utf8"));
  const service=await fs.readFile(path.join(root,"api","tasks-service.js"),"utf8");
  assert.equal(contract.resource,"tasks");
  assert.match(service,/transport.request/);
  assert.doesNotMatch(service,/\bfetch\s*\(/);
 }finally{await fs.rm(root,{recursive:true,force:true});}
});
test("API layer creation does not write when approval is denied",async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),"nexus-api-denied-"));
 try{
  const session=createNodeAutonomousSession(root,{
   runtime:{generate:async()=>"{}",networkEnabled:false},
   approval:async()=>false
  });
  const result=await session.createApiLayer({resourceName:"tasks",fields:[{name:"id",type:"integer"}]});
  assert.equal(result.status,"denied");
  assert.equal(result.networkAllowed,false);
  assert.deepEqual(await fs.readdir(root),[]);
 }finally{await fs.rm(root,{recursive:true,force:true});}
});

test("unified project creation applies all layers after one explicit approval",async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),"nexus-project-factory-"));
 try{
  let approvals=0,request;
  const session=createNodeAutonomousSession(root,{
   runtime:{generate:async()=>"{}",networkEnabled:false},
   approval:async value=>{approvals++;request=value;return true;}
  });
  const result=await session.createProject({projectName:"Unified Workspace"});
  assert.equal(result.status,"applied");
  assert.equal(result.networkAllowed,false);
  assert.equal(approvals,1);
  assert.equal(request.kind,"complete_project");
  assert.deepEqual(result.components,{starter:true,screen:true,database:true,api:true});
  for(const relative of ["index.html","screens/dashboard.html","database/schema.sql","api/tasks-service.js"]){
   await fs.access(path.join(root,relative));
  }
  assert.equal(result.manifest.length,11);
 }finally{await fs.rm(root,{recursive:true,force:true});}
});
test("unified project creation writes nothing when the single approval is denied",async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),"nexus-project-denied-"));
 try{
  let approvals=0;
  const session=createNodeAutonomousSession(root,{
   runtime:{generate:async()=>"{}",networkEnabled:false},
   approval:async()=>{approvals++;return false;}
  });
  const result=await session.createProject({projectName:"Denied Workspace"});
  assert.equal(result.status,"denied");
  assert.equal(approvals,1);
  assert.deepEqual(await fs.readdir(root),[]);
 }finally{await fs.rm(root,{recursive:true,force:true});}
});
test("unified project creation can omit API and database layers",async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),"nexus-project-minimal-"));
 try{
  const session=createNodeAutonomousSession(root,{
   runtime:{generate:async()=>"{}",networkEnabled:false},approval:async()=>true
  });
  const result=await session.createProject({projectName:"Minimal Workspace",includeDatabase:false,includeApi:false});
  assert.equal(result.status,"applied");
  assert.deepEqual(result.components,{starter:true,screen:true,database:false,api:false});
  assert.equal(result.manifest.length,7);
  await assert.rejects(fs.access(path.join(root,"database")));
  await assert.rejects(fs.access(path.join(root,"api")));
 }finally{await fs.rm(root,{recursive:true,force:true});}
});

test("natural-language project creation analyzes request and uses one approval",async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),"nexus-project-from-task-"));
 try{
  let approvals=0,request;
  const session=createNodeAutonomousSession(root,{
   runtime:{generate:async()=>JSON.stringify(validProjectPlan),networkEnabled:false},
   approval:async value=>{approvals++;request=value;return true;}
  });
  const result=await session.createProjectFromTask("Создай Android приложение для планирования задач с базой данных и API",{projectName:"Planner"});
  assert.equal(result.status,"applied");
  assert.equal(result.planning.project.templateId,"android-kotlin-basic");
  assert.equal(result.planning.project.screenTitle,"Task Planner");
  assert.equal(result.planning.steps.length,3);
  assert.equal(result.planning.source,"local-model");
  assert.equal(request.kind,"complete_project");
  assert.equal(approvals,1);
  assert.ok(result.manifest.some(item=>item.path.endsWith("MainActivity.kt")));
  assert.equal(result.networkAllowed,false);
 }finally{await fs.rm(root,{recursive:true,force:true});}
});
test("natural-language project creation rejects ambiguous unsafe project names before approval",async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),"nexus-project-from-task-invalid-"));
 try{
  let approvals=0;
  const session=createNodeAutonomousSession(root,{
   runtime:{generate:async()=>JSON.stringify(validProjectPlan),networkEnabled:false},
   approval:async()=>{approvals++;return true;}
  });
  await assert.rejects(session.createProjectFromTask("Создай приложение",{projectName:"../escape"}));
  assert.equal(approvals,0);
  assert.deepEqual(await fs.readdir(root),[]);
 }finally{await fs.rm(root,{recursive:true,force:true});}
});

test("full project orchestration inspects, plans, creates, and verifies through approval gates",async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),"nexus-orchestrate-"));
 try{
  await fs.writeFile(path.join(root,"package.json"),JSON.stringify({name:"workflow-fixture",version:"1.0.0",scripts:{test:"node --test smoke.test.js"}}));
  await fs.writeFile(path.join(root,"smoke.test.js"),"import test from \"node:test\"; import assert from \"node:assert/strict\"; test(\"smoke\",()=>assert.equal(1,1));\n");
  let approvals=0;
  const session=createNodeAutonomousSession(root,{
   runtime:{generate:async()=>JSON.stringify(validProjectPlan),networkEnabled:false},
   approval:async()=>{approvals++;return true;},
   commandLimits:{timeoutMs:5000,outputBytes:1000,maxArgs:10}
  });
  const result=await session.orchestrateProject("Create an Android task planner",{profile:"node-test"});
  assert.equal(result.status,"completed");
  assert.equal(result.completed,true);
  assert.equal(result.projectContext.inventory.fileCount,2);
  assert.equal(result.planning.source,"local-model");
  assert.equal(result.creation.status,"applied");
  assert.equal(result.verification.passed,true);
  assert.equal(approvals,2);
  assert.deepEqual(result.stages.map(x=>x.name),["inspect","plan","create","verify"]);
  assert.equal(result.networkAllowed,false);
 }finally{await fs.rm(root,{recursive:true,force:true});}
});
test("project orchestration stops when creation approval is denied",async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),"nexus-orchestrate-denied-"));
 try{
  let approvals=0;
  const session=createNodeAutonomousSession(root,{
   runtime:{generate:async()=>JSON.stringify(validProjectPlan),networkEnabled:false},
   approval:async()=>{approvals++;return false;},
   commandLimits:{timeoutMs:5000,outputBytes:1000,maxArgs:10}
  });
  const result=await session.orchestrateProject("Create an Android task planner",{profile:"node-test"});
  assert.equal(result.status,"denied");
  assert.equal(result.verification,null);
  assert.equal(approvals,1);
  assert.deepEqual(await fs.readdir(root),[]);
 }finally{await fs.rm(root,{recursive:true,force:true});}
});

test("workflow checkpoints can be reviewed and explicitly resumed after planning",async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),"nexus-resume-"));
 const data=new Map(),workflowStorage={getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v)};
 try{
  await fs.writeFile(path.join(root,"package.json"),JSON.stringify({name:"resume-fixture",version:"1.0.0",scripts:{test:"node --test smoke.test.js"}}));
  await fs.writeFile(path.join(root,"smoke.test.js"),"import test from \"node:test\"; import assert from \"node:assert/strict\"; test(\"smoke\",()=>assert.equal(1,1));\n");
  let approvals=0;
  const session=createNodeAutonomousSession(root,{runtime:{generate:async()=>JSON.stringify(validProjectPlan),networkEnabled:false},approval:async()=>{approvals++;return true;},workflowStorage,commandLimits:{timeoutMs:5000,outputBytes:1000,maxArgs:10}});
  const original=await session.orchestrateProject("Create an Android task planner",{profile:"node-test",workflowId:"resume-test"});
  assert.equal(original.status,"completed");
  assert.equal(session.listWorkflowCheckpoints()[0].phase,"completed");
  await assert.rejects(session.resumeProjectWorkflow("resume-test"),/Explicit resume approval/);
 }finally{await fs.rm(root,{recursive:true,force:true});}
});
