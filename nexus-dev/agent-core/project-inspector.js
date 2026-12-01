/** Offline project type and entry-point hints. Pure filesystem adapter is injected. */
(function(root){
"use strict";
function inspect(files){
 const names=Array.from(files||[]).map(x=>String(x).replace(/\\/g,"/"));
 const has=(name)=>names.some(p=>p===name||p.endsWith("/"+name));
 const types=[];
 if(has("AndroidManifest.xml")||has("build.gradle")||has("build.gradle.kts")) types.push("android");
 if(has("package.json")) types.push("javascript");
 if(has("index.html")) types.push("web");
 if(has("pubspec.yaml")) types.push("flutter");
 if(has("Cargo.toml")) types.push("rust");
 if(has("pyproject.toml")||has("requirements.txt")) types.push("python");
 if(has("pom.xml")) types.push("java-maven");
 const entryHints=[];
 if(has("AndroidManifest.xml")) entryHints.push("Inspect Android manifest and launcher activity");
 if(has("package.json")) entryHints.push("Read package scripts before running commands");
 if(has("index.html")) entryHints.push("Inspect web entry point and referenced assets");
 if(has("README.md")) entryHints.push("Read project README and setup notes");
 if(has("gradlew")) entryHints.push("Use the checked-in Gradle wrapper; verify JDK and caches for offline mode");
 if(has("test")||names.some(n=>n.includes(".test.")||n.includes(".spec."))) entryHints.push("Locate existing tests and run focused checks");
 return {types:types.length?types:["unknown"],entryHints,files:names.length,offlineFirst:true};
}
const api={inspect};
if(typeof module!=="undefined"&&module.exports) module.exports=api;
if(root)root.NexusProjectInspector=api;
})(typeof globalThis!=="undefined"?globalThis:this);
