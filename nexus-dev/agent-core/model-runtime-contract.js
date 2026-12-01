/** Host-injected local model runtime contract. No inference, network, or command execution here. */
(function(root){"use strict";
const LIMITS={task:12000,context:48000,output:12000};
function cleanText(value,max,label){const s=String(value==null?"":value);if(s.length>max)throw new Error(label+" exceeds size limit");return s;}
function validateRuntime(runtime){if(!runtime||typeof runtime.generate!=="function")throw new Error("Runtime must provide generate(request)");if(runtime.networkEnabled!==false)throw new Error("Runtime must explicitly disable network");return runtime;}
function makeRequest(prompt,opts){opts=opts||{};return {prompt:cleanText(prompt,LIMITS.context,"Prompt"),maxTokens:Math.max(1,Math.min(4096,Number(opts.maxTokens)||1024)),temperature:Math.max(0,Math.min(1,Number(opts.temperature)||0.2)),networkAllowed:false,format:opts.format||"text"};}
async function generate(runtime,prompt,opts){validateRuntime(runtime);const request=makeRequest(prompt,opts);const result=await runtime.generate(request);const text=typeof result==="string"?result:result&&result.text;if(typeof text!=="string")throw new Error("Runtime returned no text");cleanText(text,LIMITS.output,"Model output");return text;}
const api={LIMITS,cleanText,validateRuntime,makeRequest,generate};
if(typeof module!=="undefined"&&module.exports)module.exports=api;
export default api;if(typeof module!=="undefined"&&module.exports)module.exports=api;if(root)root.NexusModelRuntimeContract=api;
})(typeof globalThis!=="undefined"?globalThis:this);
