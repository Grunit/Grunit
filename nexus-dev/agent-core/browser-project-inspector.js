(function(root){
"use strict";
const MAX_FILES=300,MAX_FILE_BYTES=512*1024,MAX_TOTAL_BYTES=5*1024*1024,MAX_EDGES=3000;
const TEXT_EXT=new Set(["js","jsx","ts","tsx","java","kt","kts","gradle","json","xml","html","css","scss","py","md","yml","yaml","toml","properties","sh","sql","go","rs","swift","dart","vue","svelte","txt"]);
const JS_EXT=[".js",".jsx",".ts",".tsx",".mjs",".cjs"],PY_EXT=[".py"];
function normalizePath(value){return String(value||"").replace(/\\/g,"/").replace(/^\.\//,"");}
function resolveImport(from,spec,known){
 if(!spec||(!spec.startsWith(".")&&!spec.startsWith("/")))return null;
 const parts=from.split("/");parts.pop();
 for(const segment of spec.split("/")){if(!segment||segment===".")continue;if(segment===".."){if(!parts.length)return null;parts.pop();}else parts.push(segment);}
 const base=parts.join("/"),candidates=[base,...JS_EXT.map(x=>base+x),...PY_EXT.map(x=>base+x),...JS_EXT.map(x=>base+"/index"+x),base+"/__init__.py"];
 return candidates.find(x=>known.has(x))||null;
}
function importsFor(path,content){
 const found=new Set(),ext=path.split(".").pop().toLowerCase();
 if(["js","jsx","ts","tsx","vue","svelte"].includes(ext)){
  const re=/(?:\bimport\s+(?:[^'";]*?\s+from\s+)?|\bexport\s+[^'";]*?\s+from\s+|\brequire\s*\(|\bimport\s*\()\s*['"]([^'"]+)['"]/g;
  let m;while((m=re.exec(content)))found.add(m[1]);
 }else if(ext==="py"){
  const re=/^\s*(?:from\s+(\.{1,}[\w.]*)\s+import|import\s+([\w.]+))/gm;let m;
  while((m=re.exec(content))){const spec=m[1]||m[2];if(spec.startsWith(".")){const dots=(spec.match(/^\.+/)||[""])[0].length;const tail=spec.slice(dots).replace(/\./g,"/");found.add(".".repeat(Math.max(1,dots-1))+(tail?"/"+tail:""));}}
 }
 return [...found];
}
function graphAnalysis(records){
 const byPath=new Map(records.map(f=>[f.path,f.content])),known=new Set(byPath.keys()),edges=[],missing=[];
 for(const [path,content] of byPath){for(const spec of importsFor(path,content)){const target=resolveImport(path,spec,known);if(target){if(edges.length<MAX_EDGES)edges.push({from:path,to:target});}else if(spec.startsWith(".")){missing.push({path,spec});}}}
 const reverse=new Map([...known].map(p=>[p,[]])),out=new Map([...known].map(p=>[p,[]]));
 for(const e of edges){out.get(e.from).push(e.to);reverse.get(e.to).push(e.from);}
 const cycles=[],state=new Map(),stack=[];
 function visit(node){if(cycles.length>=40)return;state.set(node,1);stack.push(node);for(const next of out.get(node)||[]){if(state.get(next)===1){const start=stack.indexOf(next);cycles.push(stack.slice(start).concat(next));}else if(!state.has(next))visit(next);}stack.pop();state.set(node,2);}
 for(const p of known)if(!state.has(p))visit(p);
 const hubs=[...known].map(path=>({path,imports:out.get(path).length,importedBy:reverse.get(path).length})).sort((a,b)=>b.importedBy-a.importedBy).slice(0,10);
 const tests=[...known].filter(p=>/(?:\.test|\.spec)\.[jt]sx?$|Test\.java$|_test\.py$/i.test(p));
 const testTargets=new Set();
 for(const p of tests){for(const e of edges){if(e.from===p)testTargets.add(e.to);}}
 const testCoverage=[...known].filter(p=>!tests.includes(p)).map(path=>({path,coveredBy:tests.filter(t=>testTargets.has(path)&&edges.some(e=>e.from===t&&e.to===path))})).filter(x=>x.coveredBy.length);
 const findings=[];
 for(const cycle of cycles)findings.push({severity:"warning",code:"DEPENDENCY_CYCLE",message:"Циклическая зависимость: "+cycle.join(" → "),path:cycle[0]});
 for(const item of missing.slice(0,30))findings.push({severity:"info",code:"UNRESOLVED_LOCAL_IMPORT",message:"Не найден локальный импорт: "+item.spec,path:item.path});
 const priority=[...known].map(path=>({path,score:(hubs.find(x=>x.path===path)?.importedBy||0)*10+(tests.includes(path)?-5:0),importedBy:reverse.get(path).length,imports:out.get(path).length,isTest:tests.includes(path)})).sort((a,b)=>b.score-a.score).slice(0,10);
 return {edges,cycles,hubs,tests,coveredFiles:testCoverage.length,missingLocalImports:missing.slice(0,100),priority,findings,metrics:{nodes:known.size,edges:edges.length,cycles:cycles.length,testFiles:tests.length,filesCoveredByTests:testCoverage.length},limitations:["Разбираются статические относительные импорты JavaScript/TypeScript и Python.","Динамические импорты, aliases, package exports и runtime-зависимости могут быть пропущены.","Результат справочный: код не запускается и не изменяется."]};
}
function analyzeProject(files){
 if(!Array.isArray(files)||files.length===0)throw new TypeError("Select at least one project file");
 if(files.length>MAX_FILES)throw new RangeError("Project contains too many files");
 let total=0,scanned=0;const extensions={},paths=[],records=[],findings=[],stack=new Set();
 const add=(severity,code,message,path)=>findings.push({severity,code,message,path:path||""});
 for(const file of files){
  const path=normalizePath(file.path||file.name);
  if(!path||path.startsWith("/")||/^[a-z]:/i.test(path)||path.split("/").some(x=>x===".."||x==="")){add("warning","UNSAFE_PATH","Пропущен путь с недопустимыми сегментами",path);continue;}
  const content=String(file.content||"");const bytes=Number(file.size)||new TextEncoder().encode(content).length;
  if(bytes>MAX_FILE_BYTES){add("info","FILE_TOO_LARGE","Файл пропущен: превышен лимит 512 КБ",path);continue;}
  total+=bytes;if(total>MAX_TOTAL_BYTES)throw new RangeError("Project exceeds 5 MB analysis limit");
  const ext=(path.split(".").pop()||"").toLowerCase();if(!TEXT_EXT.has(ext))continue;
  scanned++;extensions[ext]=(extensions[ext]||0)+1;paths.push(path);records.push({path,content});
  const lower=path.toLowerCase(),text=content;
  if(lower.endsWith("package.json")){try{const p=JSON.parse(text);const deps={...(p.dependencies||{}),...(p.devDependencies||{})};if(deps.react)stack.add("React");if(deps.expo)stack.add("Expo");if(deps.vue)stack.add("Vue");if(deps.next)stack.add("Next.js");if(deps.vite)stack.add("Vite");}catch(_){add("warning","INVALID_JSON","Не удалось разобрать package.json",path);}}
  if(lower.endsWith("androidmanifest.xml"))stack.add("Android");
  if(lower.endsWith("build.gradle")||lower.endsWith("build.gradle.kts"))stack.add("Gradle");
  if(lower.endsWith("package.swift"))stack.add("Swift");
  if(lower.endsWith("pubspec.yaml"))stack.add("Flutter/Dart");
  if(lower.endsWith("requirements.txt")||lower.endsWith("pyproject.toml"))stack.add("Python");
  if(lower.endsWith("cargo.toml"))stack.add("Rust");
  if(lower.endsWith("go.mod"))stack.add("Go");
  text.split(/\r?\n/).forEach((line,index)=>{
   if(/\b(TODO|FIXME|HACK)\b/i.test(line))add("info","TODO_MARKER","Найден маркер TODO/FIXME/HACK · строка "+(index+1),path);
   if(/\beval\s*\(/.test(line))add("warning","DYNAMIC_EVAL","Вызов eval требует ручной проверки · строка "+(index+1),path);
   if(/\binnerHTML\s*=/.test(line))add("info","HTML_INJECTION_SURFACE","Присваивание innerHTML требует проверки источника данных · строка "+(index+1),path);
   if(/-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/.test(line))add("critical","PRIVATE_KEY","Похоже на приватный ключ в исходниках",path);
   if(/(?:api[_-]?key|secret|password)\s*[:=]\s*["'][^"']{12,}["']/i.test(line))add("warning","POSSIBLE_SECRET","Возможный секрет или ключ в исходниках · строка "+(index+1),path);
  });
  if(/(^|\/)src\/test\//i.test(path)||/\.test\.[jt]sx?$/.test(path)||/Test\.java$/.test(path))stack.add("Tests");
 }
 if(stack.has("Android")&&!paths.some(p=>/(^|\/)app\/build\.gradle(\.kts)?$/i.test(p))&&!paths.some(p=>/(^|\/)build\.gradle(\.kts)?$/i.test(p)))add("info","ANDROID_BUILD_FILE_MISSING","Android manifest найден, но Gradle build file не попал в импорт");
 const architecture=graphAnalysis(records);findings.push(...architecture.findings);
 const counts={critical:0,warning:0,info:0};findings.forEach(f=>counts[f.severity]=(counts[f.severity]||0)+1);
 return {name:"Imported project",analyzedAt:new Date().toISOString(),files:scanned,totalBytes:total,extensions,stack:Array.from(stack).sort(),findings:findings.slice(0,500),counts,architecture,limits:{maxFiles:MAX_FILES,maxFileBytes:MAX_FILE_BYTES,maxTotalBytes:MAX_TOTAL_BYTES},executionEnabled:false};
}
const api={analyzeProject,limits:{MAX_FILES,MAX_FILE_BYTES,MAX_TOTAL_BYTES}};
if(typeof module!=="undefined"&&module.exports)module.exports=api;if(root)root.NexusProjectInspector=api;
})(typeof globalThis!=="undefined"?globalThis:this);
