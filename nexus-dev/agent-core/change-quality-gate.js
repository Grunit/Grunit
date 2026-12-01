const MAX_OPS=25,MAX_FILE=20000,MAX_TOTAL=100000;
const SECRET_RULES=[
 {id:"private-key",severity:"critical",re:/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/i,why:"Private key material"},
 {id:"credential-assignment",severity:"critical",re:/\b(?:api[_-]?key|client[_-]?secret|access[_-]?token|password)\s*[:=]\s*["'][^"']{8,}["']/i,why:"Possible hard-coded credential"},
 {id:"token-literal",severity:"high",re:/\b(?:gh[pousr]_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9_-]{20,})\b/,why:"Possible embedded access token"}
];
const DANGEROUS_RULES=[
 {id:"dynamic-code",severity:"high",re:/\b(?:eval\s*\(|new\s+Function\s*\()/,why:"Dynamic code execution"},
 {id:"shell-execution",severity:"high",re:/\b(?:execSync|execFileSync|spawnSync|child_process\.exec)\s*\(/,why:"Synchronous or shell-capable process execution"},
 {id:"unsafe-html",severity:"medium",re:/\bdangerouslySetInnerHTML\b/,why:"Raw HTML injection sink"},
 {id:"disabled-tls",severity:"critical",re:/\brejectUnauthorized\s*:\s*false\b/,why:"TLS certificate verification disabled"},
 {id:"debugger",severity:"low",re:/\bdebugger\s*;/,why:"Debugger statement left in source"}
];
function issue(id,severity,path,message){return {id,severity,path,message};}
function safePath(path){
 if(typeof path!=="string"||!path||path.length>500||path.startsWith("/")||path.includes("\\")||path.split("/").some(p=>!p||p==="."||p===".."))return false;
 if(/^[a-z]:/i.test(path)||path.includes("\0"))return false;
 return true;
}
function isProtected(path){
 return /(^|\/)(?:\.git|\.ssh|\.aws|\.gnupg)(\/|$)/i.test(path)||
  /(^|\/)(?:\.env(?:\..*)?|id_rsa|id_ed25519|credentials(?:\.json)?|secrets?\.json)$/i.test(path);
}
export function assessChangeQuality(operations){
 const issues=[];
 if(!Array.isArray(operations)||operations.length===0||operations.length>MAX_OPS){
  return {status:"blocked",score:100,issues:[issue("operation-count","critical","", "Invalid or excessive operation count")],requiresApproval:true,summary:{critical:1,high:0,medium:0,low:0}};
 }
 let total=0;
 const seen=new Set();
 for(const op of operations){
  const path=String(op?.path||"");
  if(!safePath(path)){issues.push(issue("unsafe-path","critical",path,"Path is absolute, traversing, or malformed"));continue;}
  if(seen.has(path))issues.push(issue("duplicate-path","high",path,"Multiple operations target the same path"));
  seen.add(path);
  if(isProtected(path))issues.push(issue("protected-file","critical",path,"Credential or internal metadata path is protected"));
  if(!["create","update","delete"].includes(op?.type))issues.push(issue("invalid-operation","critical",path,"Unsupported operation type"));
  if(op?.type==="delete")issues.push(issue("file-deletion","medium",path,"File deletion requires careful review"));
  if(op?.type==="update"&&typeof op.expectedContent!=="string")issues.push(issue("missing-precondition","high",path,"Update lacks expected original content"));
  if(op?.type!=="delete"){
   if(typeof op.content!=="string"){issues.push(issue("invalid-content","critical",path,"File content must be text"));continue;}
   if(op.content.length>MAX_FILE){issues.push(issue("file-too-large","high",path,"Proposed file exceeds size limit"));continue;}
   total+=op.content.length;
   if(op.content.includes("\0"))issues.push(issue("binary-content","high",path,"Binary or NUL-containing content is not accepted"));
   if(!op.content.trim())issues.push(issue("empty-file","low",path,"Proposed file is empty"));
   for(const rule of SECRET_RULES)if(rule.re.test(op.content))issues.push(issue(rule.id,rule.severity,path,rule.why));
   for(const rule of DANGEROUS_RULES)if(rule.re.test(op.content))issues.push(issue(rule.id,rule.severity,path,rule.why));
   if(/\b(?:TODO|FIXME|IMPLEMENT ME|throw new Error\(["']not implemented)/i.test(op.content))issues.push(issue("placeholder-code","low",path,"Possible unfinished implementation"));
  }
 }
 if(total>MAX_TOTAL)issues.push(issue("total-size","high","","Combined proposed content exceeds size limit"));
 const counts={critical:0,high:0,medium:0,low:0};
 for(const item of issues)counts[item.severity]=(counts[item.severity]||0)+1;
 const score=Math.min(100,counts.critical*40+counts.high*20+counts.medium*8+counts.low*2);
 const blocked=counts.critical>0||counts.high>0;
 return {status:blocked?"blocked":issues.length?"review":"clear",score,issues,requiresApproval:true,summary:counts,limits:{maxOperations:MAX_OPS,maxFileCharacters:MAX_FILE,maxTotalCharacters:MAX_TOTAL}};
}
export {MAX_OPS,MAX_FILE,MAX_TOTAL};
