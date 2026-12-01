/**
 * Command execution facade. Actual process spawning is delegated to a host adapter.
 * Never uses shell command strings; callers supply argv arrays.
 */
const MAX_ARGS=64, MAX_ARG=2000, MAX_TIMEOUT=120000, MAX_OUTPUT=16000;
const ALLOWED=new Set(["node","npm","python","python3","pytest","gradle","./gradlew","git"]);
export function validateCommandRequest(req, options={}){
 if(!req||typeof req!=="object")return {ok:false,reason:"invalid_request"};
 const executable=String(req.executable||"");
 if(!ALLOWED.has(executable))return {ok:false,reason:"executable_not_allowlisted"};
 if(!Array.isArray(req.args)||req.args.length>MAX_ARGS)return {ok:false,reason:"invalid_arguments"};
 if(req.args.some(a=>typeof a!=="string"||a.length>MAX_ARG||a.includes("\0")))return {ok:false,reason:"invalid_argument"};
 const timeout=Math.min(MAX_TIMEOUT,Math.max(1000,Number(req.timeoutMs)||30000));
 return {ok:true,request:{executable,args:req.args.slice(),timeoutMs:timeout,cwd:String(options.cwd||"workspace")}};
}
export async function executeApprovedCommand(host, request, approved=false, options={}){
 if(!approved)throw new Error("approval_required");
 if(!host||typeof host.execute!=="function")throw new TypeError("host execute adapter required");
 const checked=validateCommandRequest(request,options);if(!checked.ok)throw new Error(checked.reason);
 const raw=await host.execute(checked.request);
 if(!raw||typeof raw!=="object")throw new TypeError("invalid host result");
 const exitCode=Number(raw.exitCode);
 if(!Number.isInteger(exitCode))throw new TypeError("host result requires integer exitCode");
 return {executable:checked.request.executable,args:checked.request.args,exitCode,stdout:String(raw.stdout||"").slice(0,MAX_OUTPUT),stderr:String(raw.stderr||"").slice(0,MAX_OUTPUT),timedOut:!!raw.timedOut,verifiedByHost:true};
}
export function getCommandExecutorLimits(){return {maxArgs:MAX_ARGS,maxArgLength:MAX_ARG,maxTimeoutMs:MAX_TIMEOUT,maxOutputLength:MAX_OUTPUT,allowlistedExecutables:[...ALLOWED]};}
