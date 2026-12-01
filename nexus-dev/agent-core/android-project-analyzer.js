const MAX_FILES=500,MAX_FILE_CHARS=50000,MAX_TOTAL_CHARS=2000000,MAX_FINDINGS=100;
const BUILD=/\b(?:build\.gradle|build\.gradle\.kts)$/i;
const MANIFEST=/(^|\/)src\/main\/AndroidManifest\.xml$/i;
function normalize(path){return String(path||"").replace(/\\/g,"/").replace(/^\.\//,"");}
function finding(code,severity,path,message,evidence=""){return {code,severity,path,message,evidence:String(evidence).slice(0,180)};}
function parseNumber(source,key){
 const re=new RegExp("\\b"+key+"\\s*(?:=\\s*)?(\\d+)","i"),m=source.match(re);
 return m?Number(m[1]):null;
}
function moduleOf(path){const m=path.match(/^(.*?)(?:\/)?build\.gradle(?:\.kts)?$/i);return m?m[1]:"";}
function hasFile(paths,path){return paths.has(path);}
export function analyzeAndroidProject({listing=[],sources=[]}={}){
 if(!Array.isArray(listing)||listing.length>MAX_FILES*10)throw new RangeError("Android listing limit exceeded");
 if(!Array.isArray(sources)||sources.length>MAX_FILES)throw new RangeError("Android source limit exceeded");
 let total=0;
 const clean=sources.filter(x=>x&&typeof x.path==="string"&&typeof x.content==="string"&&x.content.length<=MAX_FILE_CHARS).map(x=>({path:normalize(x.path),content:x.content}));
 for(const f of clean){total+=f.content.length;if(total>MAX_TOTAL_CHARS)throw new RangeError("Android source character limit exceeded");}
 const paths=new Set([...listing.map(x=>normalize(x?.path)).filter(Boolean),...clean.map(x=>x.path)]);
 const byPath=new Map(clean.map(x=>[x.path,x]));
 const buildFiles=clean.filter(x=>BUILD.test(x.path));
 const isAndroid=buildFiles.length>0||[...paths].some(p=>BUILD.test(p)||/AndroidManifest\.xml$|settings\.gradle(?:\.kts)?$/i.test(p));
 const findings=[],facts={modules:[],wrapperPresent:hasFile(paths,"gradlew")||[...paths].some(p=>p.endsWith("/gradlew")),wrapperPropertiesPresent:[...paths].some(p=>/gradle\/wrapper\/gradle-wrapper\.properties$/i.test(p)),manifestPresent:[...paths].some(p=>MANIFEST.test(p))};
 if(!isAndroid)return {detected:false,status:"not_android",facts,findings:[],counts:{high:0,medium:0,low:0},limitations:["Android project detection relies on conventional Gradle and manifest paths."]};
 if([...paths].some(p=>BUILD.test(p))&&buildFiles.length===0)findings.push(finding("ANDROID_BUILD_SOURCE_UNAVAILABLE","low","","Gradle build files are listed but their contents were not supplied for analysis"));
 if(!facts.wrapperPresent)findings.push(finding("ANDROID_GRADLE_WRAPPER_MISSING","medium","","No Gradle wrapper script was found","gradlew"));
 if(facts.wrapperPresent&&!facts.wrapperPropertiesPresent)findings.push(finding("ANDROID_WRAPPER_PROPERTIES_MISSING","medium","","Gradle wrapper properties file was not found","gradle/wrapper/gradle-wrapper.properties"));
 const settings=clean.filter(x=>/(^|\/)settings\.gradle(?:\.kts)?$/i.test(x.path));
 const modulePaths=buildFiles.map(x=>moduleOf(x.path));
 for(const f of buildFiles){
  const module=moduleOf(f.path)||".",isApp=/\bcom\.android\.application\b|\bid\s*\(?\s*["']com\.android\.application["']/i.test(f.content);
  const namespace=(f.content.match(/\bnamespace\s*(?:=\s*)?["']([^"']+)["']/i)||[])[1]||null;
  const appId=(f.content.match(/\bapplicationId\s*(?:=\s*)?["']([^"']+)["']/i)||[])[1]||null;
  const compileSdk=parseNumber(f.content,"compileSdk(?:Version)?"),minSdk=parseNumber(f.content,"minSdk(?:Version)?"),targetSdk=parseNumber(f.content,"targetSdk(?:Version)?");
  facts.modules.push({path:f.path,name:module||".",applicationModule:isApp,namespace,applicationId:appId,compileSdk,minSdk,targetSdk});
  if(isApp&&!facts.manifestPresent)findings.push(finding("ANDROID_MANIFEST_MISSING","high",module||".","Application module has no conventional src/main/AndroidManifest.xml"));
  if(isApp&&!namespace)findings.push(finding("ANDROID_NAMESPACE_MISSING","medium",f.path,"Android application module has no detectable namespace declaration"));
  if(compileSdk===null)findings.push(finding("ANDROID_COMPILE_SDK_UNDETECTED","low",f.path,"compileSdk could not be read from a simple numeric declaration"));
  if(minSdk!==null&&targetSdk!==null&&minSdk>targetSdk)findings.push(finding("ANDROID_SDK_RANGE_INVALID","high",f.path,"minSdk is greater than targetSdk",minSdk+" > "+targetSdk));
  if(namespace&&appId&&namespace!==appId)findings.push(finding("ANDROID_NAMESPACE_APPLICATION_ID_DIFFER","low",f.path,"namespace differs from applicationId; this is allowed but should be intentional",namespace+" / "+appId));
  const javaTarget=(f.content.match(/\b(?:sourceCompatibility|targetCompatibility)\s*(?:=\s*)?(?:JavaVersion\.VERSION_)?["']?(\d{2})["']?/i)||[])[1]||null;
  const kotlinTarget=(f.content.match(/\bjvmTarget\s*(?:=\s*)?["'](\d{2})["']/i)||[])[1]||null;
  if(javaTarget&&kotlinTarget&&javaTarget!==kotlinTarget)findings.push(finding("ANDROID_JVM_TARGET_MISMATCH","medium",f.path,"Java and Kotlin JVM target declarations differ",javaTarget+" / "+kotlinTarget));
  const hasRepositories=/\b(repositories|google\s*\(\)|mavenCentral\s*\(\))/i.test(f.content);
  if(!hasRepositories&&settings.length===0)findings.push(finding("ANDROID_REPOSITORIES_UNCLEAR","low",f.path,"No repository declarations detected in module build file; repositories may be centralized elsewhere"));
 }
 for(const f of settings){
  const include=/\\binclude\\s*(?:\\(([^)]*)\\)|([^\\n;]+))/g;let m;
  while((m=include.exec(f.content))!==null){
   const refs=m[1]??m[2]??"";
   for(const ref of refs.matchAll(/["'](:[A-Za-z0-9_:-]+)["']/g)){
    const dir=ref[1].slice(1).split(":").filter(Boolean).join("/");
    if(!modulePaths.some(p=>p===dir||p===dir+"/app")&&!hasFile(paths,dir+"/build.gradle")&&!hasFile(paths,dir+"/build.gradle.kts"))
     findings.push(finding("ANDROID_INCLUDED_MODULE_UNRESOLVED","medium",f.path,"Included Gradle module has no detected build file",ref[1]));
   }
  }
 }
 const hasKotlin=[...paths].some(p=>/\.kt$/i.test(p)),hasJava=[...paths].some(p=>/\.java$/i.test(p));
 if(!hasKotlin&&!hasJava)findings.push(finding("ANDROID_SOURCE_SET_EMPTY","low","","No Kotlin or Java source files detected in supplied snapshot"));
 const rank={high:0,medium:1,low:2};findings.sort((a,b)=>rank[a.severity]-rank[b.severity]||a.path.localeCompare(b.path)||a.code.localeCompare(b.code));
 const counts={high:0,medium:0,low:0};for(const f of findings)counts[f.severity]++;
 return {detected:true,status:counts.high?"needs_attention":findings.length?"review":"no_findings",facts,findings:findings.slice(0,MAX_FINDINGS),counts,limitations:["Offline heuristic analysis only; Gradle configuration is executable code and is not fully parsed.","Version catalogs, convention plugins, generated manifests, and provider-backed DSL expressions may be invisible.","No Gradle sync, Kotlin/Java compilation, dependency resolution, or APK build is performed by this analyzer."]};
}
export {MAX_FILES,MAX_FILE_CHARS,MAX_TOTAL_CHARS,MAX_FINDINGS};
