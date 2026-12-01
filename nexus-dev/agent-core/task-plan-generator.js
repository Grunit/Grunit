/** Creates a bounded, deterministic task plan from parsed intent. No filesystem actions. */
(function(root){"use strict";
const MAX_STEPS=12;
function makeTaskPlan(intent,options){
 options=options||{};
 if(!intent||typeof intent.request!=="string"||!intent.request.trim())throw new TypeError("Parsed task intent required");
 const type=intent.type||"general",files=Array.isArray(intent.fileHints)?intent.fileHints.slice(0,20):[];
 const steps=[];
 function add(id,title,action,description){steps.push({id,title,action,description,dependsOn:steps.length?[steps[steps.length-1].id]:[]});}
 add("inspect","Inspect project structure","inspect","Identify relevant files, dependencies, build setup and existing patterns.");
 if(type==="bugfix"){
  add("reproduce","Reproduce and isolate the issue","test","Find a reproducible failure and capture the error evidence.");
  add("diagnose","Diagnose root cause","inspect","Trace the failure and identify the smallest safe correction.");
  add("fix","Implement correction","update","Apply a focused fix; preserve unrelated behavior.");
  add("verify","Run targeted tests","test","Run relevant tests and verify the reported failure is resolved.");
 }else if(type==="feature"){
  add("design","Define implementation approach","inspect","Clarify acceptance criteria and identify integration points.");
  add("implement","Implement feature","create","Add or update required files using existing project conventions.");
  add("integrate","Integrate with existing modules","update","Wire the feature into existing app flow and UI.");
  add("verify","Test feature and regressions","test","Check the new behavior and nearby functionality.");
 }else if(type==="refactor"){
  add("baseline","Capture current behavior","test","Record baseline behavior and available tests.");
  add("refactor","Refactor selected code","update","Improve structure while preserving externally visible behavior.");
  add("verify","Run regression tests","test","Compare behavior against baseline and run tests.");
 }else if(type==="explain"){
  add("inspect","Inspect requested code","inspect","Gather relevant source, dependencies and execution path.");
  add("explain","Explain behavior","inspect","Prepare a plain-language explanation with key references.");
 }else if(type==="test"){
  add("inspect","Inspect test setup","inspect","Locate test commands, existing tests and target code.");
  add("test","Run or create focused tests","test","Validate the requested behavior and report gaps.");
 }else{
  add("clarify","Analyze request and scope","inspect","Infer likely goal and identify missing constraints; ask only if blocking.");
  add("plan","Draft implementation plan","inspect","Propose a bounded plan and success criteria.");
 }
 if(files.length)steps[0].description+=" Candidate file hints: "+files.join(", ")+".";
 if(steps.length>MAX_STEPS)throw new Error("Plan step limit exceeded");
 const summary="Task plan for "+type+": "+intent.request.slice(0,240);
 const plan={summary,steps,requiresApproval:steps.some(s=>["create","update","delete"].includes(s.action)),source:"intent-planner"};
 return Object.freeze({...plan,steps:Object.freeze(steps.map(s=>Object.freeze({...s,dependsOn:Object.freeze(s.dependsOn)})))});
}
const api={MAX_STEPS,makeTaskPlan};if(typeof module!=="undefined"&&module.exports)module.exports=api;if(root)root.NexusTaskPlanner=api;
})(typeof globalThis!=="undefined"?globalThis:this);
