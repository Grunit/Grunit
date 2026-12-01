/** Offline model runtime setup helper: configuration only, no model download or execution. */
const MAX_CONTEXT=65536, MAX_OUTPUT=8192;
export function validateLocalRuntimeConfig(config={}) {
 const runtime=String(config.runtime||"");
 if(!["llama.cpp","ollama-local"].includes(runtime)) throw new Error("Unsupported local runtime");
 const modelPath=String(config.modelPath||"");
 if(!modelPath || modelPath.length>1024 || modelPath.includes("..")) throw new Error("Invalid model path");
 const contextSize=Number(config.contextSize||4096), outputTokens=Number(config.outputTokens||1024);
 if(!Number.isInteger(contextSize)||contextSize<512||contextSize>MAX_CONTEXT) throw new Error("Context size out of range");
 if(!Number.isInteger(outputTokens)||outputTokens<64||outputTokens>MAX_OUTPUT) throw new Error("Output size out of range");
 if(outputTokens>=contextSize) throw new Error("Output must be smaller than context");
 return Object.freeze({runtime,modelPath,contextSize,outputTokens,offline:true});
}
