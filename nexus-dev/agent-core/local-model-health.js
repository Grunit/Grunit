const REQUIRED=["generate","modelInfo"];
export function inspectLocalModelRuntime(runtime){
 const issues=[];
 if(!runtime||typeof runtime!=="object")return {status:"unavailable",offline:false,issues:["Runtime adapter missing"],model:null,capabilities:[]};
 if(runtime.networkEnabled!==false)issues.push("Runtime must explicitly declare networkEnabled=false");
 if(typeof runtime.generate!=="function")issues.push("generate(request) is missing");
 const info=typeof runtime.modelInfo==="function"?runtime.modelInfo():runtime.modelInfo;
 if(!info||typeof info!=="object")issues.push("Model metadata unavailable");
 else{
  if(!String(info.name||"").trim())issues.push("Model name missing");
  if(!String(info.path||"").trim())issues.push("Local model path missing");
  if(!Number.isFinite(info.contextTokens)||info.contextTokens<512)issues.push("Context token capacity not confirmed");
 }
 const model=info&&typeof info==="object"?{name:String(info.name||"unknown").slice(0,120),path:String(info.path||"").slice(0,500),contextTokens:Number(info.contextTokens)||0,quantization:String(info.quantization||"unknown").slice(0,80)}:null;
 return {status:issues.length?"not_ready":"ready",offline:runtime.networkEnabled===false,issues,model,capabilities:typeof runtime.generate==="function"?["local-inference"]:[]};
}
export {REQUIRED};
