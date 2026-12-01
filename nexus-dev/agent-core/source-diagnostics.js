import {analyzeCodeFiles} from "./code-intelligence.js";
import {analyzeLanguageDiagnostics} from "./language-diagnostics.js";
import {analyzeUiQuality} from "./ui-quality-diagnostics.mjs";
const MAX_FILES=500,MAX_TOTAL=2000000,MAX_FILE=50000;
function safePath(value){return typeof value==="string"&&value.length>0&&value.length<=500&&!value.startsWith("/")&&!/^[a-z]:/i.test(value)&&!value.split(/[\\/]/).includes("..");}
function finding(code,severity,path,message,evidence=""){return {code,severity,path,message,evidence:String(evidence).slice(0,120)};}
function parseJson(source){try{return JSON.parse(source);}catch{return null;}}
function analyzeAndroid(sources,paths,out){
 const manifest=sources.find(x=>/(^|\/)src\/main\/AndroidManifest\.xml$/i.test(x.path)||/AndroidManifest\.xml$/i.test(x.path));
 const gradles=sources.filter(x=>/(^|\/)(settings\.gradle|settings\.gradle\.kts)$/.test(x.path));
 const gradlePaths=new Set(paths);
 for(const f of gradles){
  const re=/include\s*\(?\s*["'](:[A-Za-z0-9_:-]+)["']/g;let m;
  while((m=re.exec(f.content))!==null){
   const parts=m[1].slice(1).split(":").filter(Boolean);
   const dir=parts.join("/");
   if(!gradlePaths.has(dir+"/build.gradle")&&!gradlePaths.has(dir+"/build.gradle.kts"))
    out.push(finding("ANDROID_MODULE_BUILD_FILE_MISSING","medium",f.path,"Included Gradle module has no detected build file",m[1]));
  }
 }
 if(manifest){
  const sdk=[...sources].filter(x=>/build\.gradle(?:\.kts)?$/.test(x.path)).map(x=>x.content).join("\n");
  const target=[...sdk.matchAll(/targetSdk(?:Version)?\s*(?:=\s*)?(\d+)/g)].map(x=>Number(x[1])).filter(Number.isFinite);
  if(target.some(n=>n>=31)){
   const activities=[...manifest.content.matchAll(/<(activity|activity-alias)\b([^>]*)>([\s\S]*?)<\/\1>/gi)];
   for(const a of activities)if(/<intent-filter\b/i.test(a[3])&&!/\bandroid:exported\s*=/.test(a[2]))
    out.push(finding("ANDROID_EXPORTED_REQUIRED","high",manifest.path,"Activity with intent-filter is missing an explicit android:exported value for target SDK 31+",a[0].slice(0,220)));
  }
 }
}
export function analyzeSourceDiagnostics({listing=[],sources=[]}={}){
 if(!Array.isArray(sources)||sources.length>MAX_FILES)throw new RangeError("source file limit exceeded");
 if(!Array.isArray(listing)||listing.length>5000)throw new RangeError("listing limit exceeded");
 let total=0;const clean=[];
 for(const row of sources){
  if(!row||!safePath(row.path)||typeof row.content!=="string")continue;
  if(row.content.length>MAX_FILE)continue;
  total+=row.content.length;if(total>MAX_TOTAL)throw new RangeError("source character limit exceeded");
  clean.push({path:row.path.replace(/\\/g,"/"),content:row.content});
 }
 const paths=new Set([...listing.map(x=>x?.path).filter(safePath).map(x=>x.replace(/\\/g,"/")),...clean.map(x=>x.path)]);
 const out=[];
 const language=analyzeLanguageDiagnostics(clean);
 const ui=analyzeUiQuality(clean);
 out.push(...language.findings,...ui.findings);
 const code=analyzeCodeFiles(clean.filter(x=>/\.(?:js|mjs|cjs|ts|tsx|jsx|json)$/i.test(x.path)));
 for(const row of code.missingLocalImports)out.push(finding("UNRESOLVED_RELATIVE_IMPORT","medium",row.from,"Relative import did not resolve against the supplied source snapshot",row.spec));
 for(const file of clean.filter(x=>/package\.json$/i.test(x.path))){
  const pkg=parseJson(file.content);
  if(!pkg){out.push(finding("PACKAGE_JSON_INVALID","high",file.path,"package.json is not valid JSON"));continue;}
  for(const [name,command] of Object.entries(pkg.scripts||{})){
   if(typeof command!=="string"||!command.trim())out.push(finding("EMPTY_PACKAGE_SCRIPT","low",file.path,"Package script has an empty command",name));
  }
  if(pkg.engines?.node&&typeof pkg.engines.node!=="string")out.push(finding("NODE_ENGINE_INVALID","low",file.path,"engines.node should be a version range"));
 }
 analyzeAndroid(clean,paths,out);
 const severityRank={critical:0,high:1,medium:2,low:3};
 out.sort((a,b)=>severityRank[a.severity]-severityRank[b.severity]||a.path.localeCompare(b.path)||a.code.localeCompare(b.code));
 const counts={critical:0,high:0,medium:0,low:0};for(const x of out)counts[x.severity]++;
 return {status:counts.critical||counts.high?"needs_attention":out.length?"review":"no_findings",findingCount:out.length,counts,findings:out.slice(0,120),analyzedFiles:clean.length,limits:{maxFiles:MAX_FILES,maxFileCharacters:MAX_FILE,maxTotalCharacters:MAX_TOTAL},limitations:["Static heuristics only; no compiler, package manager, Gradle, or test process was run.","Import resolution is limited to supplied JS/TS/Python files and common extensions.","JVM package and Gradle catalog checks support conventional layouts and simple TOML aliases only.","Missing imports may be false positives when aliases, generated files, or conditional exports are used.",...language.limitations,...ui.limitations]};
}
export {MAX_FILES,MAX_FILE,MAX_TOTAL};
