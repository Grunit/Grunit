/** Task orchestration scaffold. Tool execution is intentionally delegated and permission-gated. */
(function(root){ "use strict";
const MAX_TASK=2000,MAX_STEPS=100,MAX_STEP_TEXT=3000,MAX_LOG=100,MAX_NOTE=1000;
function clean(value,max){return String(value??"").replace(/[\\u0000-\\u001F]/g," ").slice(0,max);}
function addLog(t,phase,note){t.log.push({time:Date.now(),phase,note:clean(note,MAX_NOTE)});if(t.log.length>MAX_LOG)t.log.splice(0,t.log.length-MAX_LOG);}
const PHASES=["queued","planning","awaiting-approval","executing","testing","repairing","completed","failed","cancelled"];
const ALLOWED={queued:["planning","cancelled","failed"],planning:["awaiting-approval","failed","cancelled"],"awaiting-approval":["planning","executing","failed","cancelled"],executing:["testing","repairing","failed","cancelled"],testing:["completed","repairing","failed","cancelled"],repairing:["planning","executing","testing","failed","cancelled"],failed:["planning","cancelled"],completed:[],cancelled:[]};
function create(task,opts){const text=String(task||"").trim();if(!text)throw new Error("Task description required");return {id:"nx-"+Date.now().toString(36),task:clean(text,MAX_TASK),phase:"queued",plan:[],steps:[],iteration:0,maxIterations:Math.max(1,Math.min(10,Number(opts&&opts.maxIterations)||3)),permissions:{write:Boolean(opts&&opts.allowWrite),execute:Boolean(opts&&opts.allowExecute),network:Boolean(opts&&opts.allowNetwork)},log:[],createdAt:Date.now()};}
function transition(t,next,note){if(!PHASES.includes(next))throw new Error("Unknown phase");if(!ALLOWED[t.phase]?.includes(next))throw new Error("Invalid transition: "+t.phase+" -> "+next);t.phase=next;if(note)addLog(t,next,note);return t;}
function setPlan(t,steps){if(!Array.isArray(steps))throw new Error("Plan must be an array");t.plan=steps.slice(0,MAX_STEPS).map((s,i)=>({id:"step-"+(i+1),description:clean(s,MAX_STEP_TEXT),status:"pending"}));return t;}
const STEP_ALLOWED={pending:["approved","blocked"],approved:["running","blocked"],running:["done","blocked"],blocked:["pending"],done:[]};\nfunction markStep(t,id,status){if(!Object.hasOwn(STEP_ALLOWED,status))throw new Error("Invalid step status");const s=t.plan.find(x=>x.id===id);if(!s)throw new Error("Step not found");if(!STEP_ALLOWED[s.status]?.includes(status))throw new Error("Invalid step transition: "+s.status+" -> "+status);s.status=status;return s;}
function requestPermission(t,cap){if(!["write","execute","network"].includes(cap))throw new Error("Unknown capability");return Boolean(t.permissions[cap]);}
function nextIteration(t){if(t.iteration>=t.maxIterations)return false;t.iteration++;return true;}
function cancel(t,reason){if(["completed","cancelled"].includes(t.phase))throw new Error("Terminal task cannot be cancelled");t.phase="cancelled";addLog(t,"cancelled",reason||"Cancelled by user");return t;}
const api={PHASES,ALLOWED,STEP_ALLOWED,MAX_TASK,MAX_STEPS,MAX_STEP_TEXT,MAX_LOG,MAX_NOTE,create,transition,setPlan,markStep,requestPermission,nextIteration,cancel};if(typeof module!=="undefined"&&module.exports)module.exports=api;if(root)root.NexusOrchestrator=api;
})(typeof globalThis!=="undefined"?globalThis:this);
