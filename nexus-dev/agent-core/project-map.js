/** Offline project inventory analyzer. Input is a host-supplied file listing; no filesystem access. */
const MAX_FILES=5000, MAX_PATH=300, MAX_BYTES=100000000;
const EXTENSIONS={".js":"JavaScript",".mjs":"JavaScript",".ts":"TypeScript",".tsx":"TypeScript/React",".jsx":"JavaScript/React",".py":"Python",".kt":"Kotlin",".java":"Java",".swift":"Swift",".dart":"Dart",".html":"HTML",".css":"CSS",".json":"JSON",".md":"Markdown",".xml":"XML",".gradle":"Gradle",".sql":"SQL"};
const ENTRY_NAMES=new Set(["package.json","index.html","main.js","main.ts","app.js","app.ts","main.py","MainActivity.kt","App.kt","App.java","build.gradle","build.gradle.kts","pubspec.yaml"]);
const SKIP=new Set(["node_modules",".git",".gradle","build","dist","vendor"]);
function normalize(p){if(typeof p!=="string"||!p.trim()||p.length>MAX_PATH)throw new TypeError("Invalid file path");const s=p.replace(/\\/g,"/");if(s.startsWith("/")||/^[a-z]:/i.test(s)||s.split("/").some(x=>x===".."||x===""))throw new Error("Unsafe path");return s;}
export function analyzeProjectListing(listing,{maxFiles=MAX_FILES}={}){
 if(!Number.isInteger(maxFiles)||maxFiles<1||maxFiles>MAX_FILES)throw new RangeError("Invalid maxFiles limit");
 if(!Array.isArray(listing)||listing.length>maxFiles)throw new RangeError("File listing limit exceeded");
 const files=[], counts={}, entries=[], warnings=[];
 let total=0;
 for(const row of listing){
  if(!row||typeof row!=="object")continue;
  let path;try{path=normalize(row.path);}catch{warnings.push("Rejected invalid path entry");continue;}
  if(path.split("/").some(seg=>SKIP.has(seg)))continue;
  const ext=path.includes(".")?"."+path.split(".").pop().toLowerCase():"";
  const bytes=Number.isFinite(row.bytes)&&row.bytes>=0?Math.min(row.bytes,MAX_BYTES):0;
  total=Math.min(MAX_BYTES,total+bytes);
  if(EXTENSIONS[ext])counts[EXTENSIONS[ext]]=(counts[EXTENSIONS[ext]]||0)+1;
  if(ENTRY_NAMES.has(path.split("/").pop()))entries.push(path);
  files.push({path,extension:ext,bytes});
 }
 const sorted=files.slice().sort((a,b)=>a.path.localeCompare(b.path));
 const kinds=Object.keys(counts).sort((a,b)=>counts[b]-counts[a]);
 if(files.length===0)warnings.push("No valid project files found");
 if(files.some(f=>f.path.endsWith("package.json"))&&!files.some(f=>f.path.endsWith("package-lock.json")||f.path.endsWith("pnpm-lock.yaml")||f.path.endsWith("yarn.lock")))warnings.push("JavaScript dependency lockfile not detected");
 if(files.some(f=>f.path.endsWith(".kt")||f.path.endsWith(".java"))&&!files.some(f=>f.path.endsWith("gradlew")))warnings.push("Android/Java project: Gradle wrapper not detected");
 return {fileCount:files.length,totalBytes:total,languageSummary:counts,dominantLanguages:kinds.slice(0,3),entryPoints:entries.slice(0,100),warnings,files:sorted.slice(0,MAX_FILES)};
}
export {MAX_FILES,MAX_PATH,MAX_BYTES,EXTENSIONS};
