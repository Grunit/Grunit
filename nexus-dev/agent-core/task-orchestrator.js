/** Task orchestration scaffold. Tool execution is intentionally delegated and permission-gated. */
(function(root){ "use strict";
const PHASES=["queued","planning","awaiting-approval","executing","testing","repairing","completed","failed","cancelled"];
const ALLOWED={queued:["planning","cancelled","failed"],planning:["awaiting-approval","executing","failed","cancelled"],"awaiting-approval":["planning","executing","failed","cancelled"],executing:["testing","repairing","failed","cancelled"],testing:["completed","repairing","failed","cancelled"],repairing:["planning","executing","testing","failed","cancelled"],failed:["planning","cancelled"],completed:[],cancelled:[]};
function create(task,opts){const text=String(task||"").trim();if(!text)throw new Error("Task description required");return {id:"nx-"+Date.now().toString(36),task:text,phase:"queued",plan:[],steps:[],iteration:0,maxIterations:Math.max(1,Math.min(10,Number(opts&&opts.maxIterations)||3)),permissions:{write:Boolean(opts&&opts.allowWrite),execute:Boolean(opts&&opts.allowExecute),network:Boolean(opts&&opts.allowNetwork)},log:[],createdAt:Date.now()};}
function transition(t,next,note){if(!PHASES.includes(next))throw new Error("Unknown phase");if(!ALLOWED[t.phase]?.includes(next))throw new Error("Invalid transition: "+t.phase+" -> "+next);t.phase=next;if(note)t.log.push({time:Date.now(),phase:next,note:String(note)});return t;}
function setPlan(t,steps){if(!Array.isArray(steps))throw new Error("Plan must be an array");t.plan=steps.map((s,i)=>({id:"step-"+(i+1),description:String(s),status:"pending"}));return t;}
function markStep(t,id,status){if(!["pending","approved","running","done","blocked"].includes(status))throw new Error("Invalid step status");const s=t.plan.find(x=>x.id===id);if(!s)throw new Error("Step not found");s.status=status;return s;}
function requestPermission(t,cap){if(!["write","execute","network"].includes(cap))throw new Error("Unknown capability");return Boolean(t.permissions[cap]);}
function nextIteration(t){if(t.iteration>=t.maxIterations)return false;t.iteration++;return true;}
function cancel(t,reason){if(t.phase==="completed")throw new Error("Completed task cannot be cancelled");t.phase="cancelled";t.log.push({time:Date.now(),phase:"cancelled",note:String(reason||"Cancelled by user")});return t;}
const api={PHASES,ALLOWED,create,transition,setPlan,markStep,requestPermission,nextIteration,cancel};if(typeof module!=="undefined"&&module.exports)module.exports=api;if(root)root.NexusOrchestrator=api;
})(typeof globalThis!=="undefined"?globalThis:this);
