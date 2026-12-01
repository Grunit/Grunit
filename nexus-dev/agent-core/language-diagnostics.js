const MAX_FINDINGS=120;
function add(out,code,severity,path,message,evidence=""){if(out.length<MAX_FINDINGS)out.push({code,severity,path,message,evidence:String(evidence).slice(0,120)});}
function packagePathChecks(sources,out){
 for(const f of sources.filter(x=>/\.(?:kt|java)$/i.test(x.path))){
  const match=f.content.match(/^\s*package\s+([A-Za-z_][\w.]*)\s*;?/m);if(!match)continue;
  const marker=f.path.match(/(?:^|\/)(?:java|kotlin)\/(.+)\.(?:kt|java)$/i);if(!marker)continue;
  const expected=marker[1].split("/").slice(0,-1).join(".");
  if(expected&&match[1]!==expected)add(out,"JVM_PACKAGE_PATH_MISMATCH","low",f.path,"Declared package differs from conventional source directory",match[1]+" != "+expected);
 }
}
function catalogChecks(sources,out){
 const catalog=sources.find(x=>/(^|\/)gradle\/libs\.versions\.toml$/i.test(x.path));
 if(!catalog)return;
 const sections={libraries:new Set(),plugins:new Set()};
 let section="";
 for(const line of catalog.content.split(/\r?\n/)){
  const header=line.match(/^\s*\[([^\]]+)\]\s*$/);if(header){section=header[1];continue;}
  if(sections[section]){
   const m=line.match(/^\s*([A-Za-z0-9_.-]+)\s*=/);if(m)sections[section].add(m[1].replace(/[-_.]/g,""));
  }
 }
 for(const f of sources.filter(x=>/\.gradle\.kts?$/.test(x.path))){
  const patterns=[{re:/\blibs\.([A-Za-z0-9_.-]+)/g,set:sections.libraries,kind:"library"},{re:/\balias\s*\(\s*libs\.plugins\.([A-Za-z0-9_.-]+)/g,set:sections.plugins,kind:"plugin"}];
  for(const p of patterns){let m;while((m=p.re.exec(f.content))!==null){
   const key=m[1].replace(/[-_.]/g,"");
   if(!p.set.has(key))add(out,"GRADLE_CATALOG_ALIAS_MISSING","medium",f.path,"Gradle version-catalog alias is not declared",p.kind+":"+m[1]);
  }}
 }
}
function pythonRelativeImports(sources,out){
 const paths=new Set(sources.map(x=>x.path));
 for(const f of sources.filter(x=>/\.py$/i.test(x.path))){
  const dir=f.path.split("/").slice(0,-1).join("/");
  const re=/^\s*from\s+(\.+)([A-Za-z_][\w.]*)?\s+import\s+/gm;let m;
  while((m=re.exec(f.content))!==null){
   const levels=m[1].length,parts=(m[2]||"").split(".").filter(Boolean);
   const base=dir.split("/").filter(Boolean);for(let i=1;i<levels;i++)base.pop();
   const target=[...base,...parts].join("/");
   const candidates=[target+".py",target+"/__init__.py"];
   if(target&&!candidates.some(x=>paths.has(x)))add(out,"PYTHON_RELATIVE_IMPORT_MISSING","medium",f.path,"Relative Python import target is absent from supplied source snapshot",m[0].trim());
  }
 }
}
export function analyzeLanguageDiagnostics(sources=[]){
 if(!Array.isArray(sources))throw new TypeError("sources must be an array");
 const out=[];packagePathChecks(sources,out);catalogChecks(sources,out);pythonRelativeImports(sources,out);
 return {findings:out,counts:{high:out.filter(x=>x.severity==="high").length,medium:out.filter(x=>x.severity==="medium").length,low:out.filter(x=>x.severity==="low").length},limitations:["JVM package-path checks enforce conventional source layouts only.","Gradle version-catalog parsing covers simple TOML aliases, not every TOML feature or generated accessor.","Python import checks cover relative imports only and require a complete source snapshot."]};
}
