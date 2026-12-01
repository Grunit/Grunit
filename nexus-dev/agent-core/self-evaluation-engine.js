const MAX_FILES=200,MAX_FINDINGS=50,MAX_TEXT=1000;
function clean(v,max=MAX_TEXT){return String(v??"").replace(/[\u0000-\u001F]/g," ").replace(/(?:api[_-]?key|token|password|secret)\s*[:=]\s*[^\s,;]+/ig,"[REDACTED]").slice(0,max).trim();}
function safePath(v){const s=clean(v,400);return !!s&&!s.startsWith("/")&&!s.includes("\\")&&!s.split("/").some(p=>p===".."||p==="")&&! /^[a-z]:/i.test(s);}
function cap(v,min,max){return Math.max(min,Math.min(max,Number.isFinite(Number(v))?Number(v):min));}
function score(value){return Math.round(cap(value,0,100));}
/** Deterministic codebase quality evaluator; findings are advisory and never edit files. */
export function evaluateProjectQuality({files=[],tests=[],diagnostics=[],coverage=null,architecture=null,security=null}={}){
 const list=(Array.isArray(files)?files:[]).slice(0,MAX_FILES),testList=(Array.isArray(tests)?tests:[]).slice(0,MAX_FILES),diag=(Array.isArray(diagnostics)?diagnostics:[]).slice(0,MAX_FINDINGS);
 const normalized=list.filter(x=>x&&safePath(x.path)),paths=new Set(normalized.map(x=>clean(x.path,400)));
 const testPaths=testList.filter(x=>x&&safePath(x.path)).map(x=>clean(x.path,400)),testSet=new Set(testPaths);
 const findings=[];
 for(const d of diag){findings.push({severity:["critical","high","medium","low"].includes(d.severity)?d.severity:"medium",category:"diagnostic",path:safePath(d.path)?clean(d.path,400):"",message:clean(d.message,500),source:"provided-diagnostic"});}
 const sourceFiles=normalized.filter(x=>/\\.(js|mjs|cjs|ts|tsx|jsx|java|kt|swift|py|go|rs)$/i.test(x.path));
 const testCandidates=sourceFiles.filter(x=>/test|spec/i.test(x.path)),testCount=testCandidates.length+testPaths.length;
 const untested=sourceFiles.filter(x=>!testSet.has(x.path)&&!testCandidates.some(t=>{const tp=clean(t.path,400),base=tp.replace(/\\.(test|spec)\\.[^.]+$/i,"");return base===x.path||base===x.path.replace(/\\.[^.]+$/,"");}));
 for(const x of untested.slice(0,20))findings.push({severity:"low",category:"test-mapping",path:clean(x.path,400),message:"No directly mapped test file detected (heuristic).",source:"inventory"});
 const duplicateNames=new Map();for(const x of normalized){const base=clean(x.path.split("/").pop(),200);duplicateNames.set(base,(duplicateNames.get(base)||0)+1);}
 for(const [name,n] of duplicateNames)if(n>1)findings.push({severity:"low",category:"duplicate-basename",path:"",message:"Multiple files share basename "+name,source:"inventory"});
 const diagWeight=diag.reduce((n,x)=>n+(x.severity==="critical"?18:x.severity==="high"?12:x.severity==="medium"?6:2),0);
 const coveragePercent=Number(coverage?.percent);
 const testing=score(100-(sourceFiles.length?Math.min(65,untested.length/sourceFiles.length*65):0)-(Number.isFinite(coveragePercent)?Math.min(35,Math.max(0,100-coveragePercent)*.35):0));
 const securityScore=score(100-(diag.filter(x=>x.category==="security"||x.severity==="critical").length*20)-Math.max(0,Number(security?.riskPenalty)||0));
 const architectureScore=score(100-Math.max(0,Number(architecture?.penalty)||0)-Math.min(10,Number(architecture?.bonus)||0));
 const maintainability=score(100-Math.min(60,diagWeight)-Math.min(20,findings.filter(x=>x.category==="duplicate-basename").length*4));
 const overall=score(testing*.25+securityScore*.3+architectureScore*.25+maintainability*.2);
 const bands=x=>x>=90?"excellent":x>=75?"good":x>=60?"needs_attention":"weak";
 return {scores:{overall,testing,security:securityScore,architecture:architectureScore,maintainability},bands:{overall:bands(overall),testing:bands(testing),security:bands(securityScore),architecture:bands(architectureScore),maintainability:bands(maintainability)},metrics:{files:paths.size,sourceFiles:sourceFiles.length,tests:Math.min(MAX_FILES,testCount),untestedFiles:untested.length,diagnostics:diag.length},findings:findings.slice(0,MAX_FINDINGS),recommendations:[...(untested.length?["Add or map tests for uncovered source files."]:[]),...(diag.length?["Resolve current diagnostics in severity order."]:[]),...(securityScore<75?["Review security risks and sensitive-data handling."]:[]),...(architectureScore<75?["Review dependency structure and module boundaries."]:[]),...(maintainability<75?["Reduce complexity and recurring quality issues."]:[])].slice(0,10),advisoryOnly:true,limitations:["Inventory and scores are heuristic; they are not static-analysis or test-coverage proof.","Scores are not a substitute for executing tests or security tools."]};
}
export {MAX_FILES,MAX_FINDINGS};
