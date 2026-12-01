/** Validates structured local-model proposals. Model output never grants approval. */
(function(root){ "use strict";
const TYPES=new Set(["inspect","read","analyze","write","test","build","review","delete","install","network","publish","credentials"]);
const SENSITIVE=new Set(["write","delete","install","network","publish","credentials"]);
function parse(text,opts){opts=opts||{};const max=Number.isInteger(opts.maxSteps)?Math.max(1,Math.min(24,opts.maxSteps)):12;let obj;try{obj=JSON.parse(String(text||""));}catch(e){throw new Error("Planner output is not valid JSON");}
if(!obj||!Array.isArray(obj.steps))throw new Error("Planner JSON must contain steps array");if(obj.steps.length>max)throw new Error("Planner step limit exceeded");const steps=obj.steps.map((s,i)=>{if(!s||typeof s!=="object")throw new Error("Invalid step at "+i);const type=String(s.type||"");if(!TYPES.has(type))throw new Error("Unsupported step type: "+type);const title=String(s.title||"").trim();if(!title)throw new Error("Step title required");return {type,title,input:s.input===undefined?null:s.input,approvalRequired:SENSITIVE.has(type),approved:false};});return {summary:String(obj.summary||"").slice(0,1000),steps,needsApproval:steps.some(s=>s.approvalRequired)};}
const api={TYPES,parse};if(typeof module!=="undefined"&&module.exports)module.exports=api;if(root)root.NexusPlannerOutput=api;
})(typeof globalThis!=="undefined"?globalThis:this);
