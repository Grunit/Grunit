(function(root){
"use strict";
const MAX_FILES=300,MAX_FILE_BYTES=512*1024,MAX_TOTAL_BYTES=5*1024*1024;
const TEXT_EXT=new Set(["js","jsx","ts","tsx","java","kt","kts","gradle","json","xml","html","css","scss","py","md","yml","yaml","toml","properties","sh","sql","go","rs","swift","dart","vue","svelte"]);
function analyzeProject(files){
 if(!Array.isArray(files)||files.length===0)throw new TypeError("Select at least one project file");
 if(files.length>MAX_FILES)throw new RangeError("Project contains too many files");
 let total=0,scanned=0;const extensions={},paths=[],findings=[],stack=new Set();
 const add=(severity,code,message,path)=>findings.push({severity,code,message,path:path||""});
 for(const file of files){
  const path=String(file.path||file.name||"").replace(/\\\\/g,"/").replace(/^\\.\\//,"");
  if(!path||path.startsWith("/")||path.split("/").includes("..")){add("warning","UNSAFE_PATH","Пропущен путь с недопустимыми сегментами",path);continue;}
  const content=String(file.content||"");const bytes=Number(file.size)||new TextEncoder().encode(content).length;
  if(bytes>MAX_FILE_BYTES){add("info","FILE_TOO_LARGE","Файл пропущен: превышен лимит 512 КБ",path);continue;}
  total+=bytes;if(total>MAX_TOTAL_BYTES)throw new RangeError("Project exceeds 5 MB analysis limit");
  const ext=(path.split(".").pop()||"").toLowerCase();if(!TEXT_EXT.has(ext))continue;
  scanned++;extensions[ext]=(extensions[ext]||0)+1;paths.push(path);
  const lower=path.toLowerCase(),text=content;
  if(lower.endsWith("package.json")){try{const p=JSON.parse(text);const deps={...(p.dependencies||{}),...(p.devDependencies||{})};if(deps.react)stack.add("React");if(deps.expo)stack.add("Expo");if(deps.vue)stack.add("Vue");if(deps.next)stack.add("Next.js");if(deps.vite)stack.add("Vite");}catch(_){add("warning","INVALID_JSON","Не удалось разобрать package.json",path);}}
  if(lower.endsWith("androidmanifest.xml"))stack.add("Android");
  if(lower.endsWith("build.gradle")||lower.endsWith("build.gradle.kts"))stack.add("Gradle");
  if(lower.endsWith("package.swift"))stack.add("Swift");
  if(lower.endsWith("pubspec.yaml"))stack.add("Flutter/Dart");
  if(lower.endsWith("requirements.txt")||lower.endsWith("pyproject.toml"))stack.add("Python");
  if(lower.endsWith("cargo.toml"))stack.add("Rust");
  if(lower.endsWith("go.mod"))stack.add("Go");
  text.split(/\\r?\\n/).forEach((line,index)=>{
   if(/\\b(TODO|FIXME|HACK)\\b/i.test(line))add("info","TODO_MARKER","Найден маркер TODO/FIXME/HACK · строка "+(index+1),path);
   if(/\\beval\\s*\\(/.test(line))add("warning","DYNAMIC_EVAL","Вызов eval требует ручной проверки · строка "+(index+1),path);
   if(/\\binnerHTML\\s*=/.test(line))add("info","HTML_INJECTION_SURFACE","Присваивание innerHTML требует проверки источника данных · строка "+(index+1),path);
   if(/-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/.test(line))add("critical","PRIVATE_KEY","Похоже на приватный ключ в исходниках",path);
   if(/(?:api[_-]?key|secret|password)\\s*[:=]\\s*["'][^"']{12,}["']/i.test(line))add("warning","POSSIBLE_SECRET","Возможный секрет или ключ в исходниках · строка "+(index+1),path);
  });
  if(/(^|\\/)src\\/test\\//i.test(path)||/\\.test\\.[jt]sx?$/.test(path)||/Test\\.java$/.test(path))stack.add("Tests");
 }
 if(stack.has("Android")&&!paths.some(p=>/(^|\\/)app\\/build\\.gradle(\\.kts)?$/i.test(p))&&!paths.some(p=>/(^|\\/)build\\.gradle(\\.kts)?$/i.test(p)))add("info","ANDROID_BUILD_FILE_MISSING","Android manifest найден, но Gradle build file не попал в импорт");
 const counts={critical:0,warning:0,info:0};findings.forEach(f=>counts[f.severity]=(counts[f.severity]||0)+1);
 return {name:"Imported project",analyzedAt:new Date().toISOString(),files:scanned,totalBytes:total,extensions,stack:Array.from(stack).sort(),findings:findings.slice(0,500),counts,limits:{maxFiles:MAX_FILES,maxFileBytes:MAX_FILE_BYTES,maxTotalBytes:MAX_TOTAL_BYTES},executionEnabled:false};
}
const api={analyzeProject,limits:{MAX_FILES,MAX_FILE_BYTES,MAX_TOTAL_BYTES}};
if(typeof module!=="undefined"&&module.exports)module.exports=api;if(root)root.NexusProjectInspector=api;
})(typeof globalThis!=="undefined"?globalThis:this);