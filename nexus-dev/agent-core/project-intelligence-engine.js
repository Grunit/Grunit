import {analyzeProjectListing} from "./project-map.js";
import {analyzeCodeFiles} from "./code-intelligence.js";
import {analyzeArchitecture} from "./architecture-intelligence.js";
import {analyzeDependencyImpact} from "./dependency-impact-analyzer.js";
const MAX_SOURCE_FILES=300, MAX_SOURCE_CHARS=1200000;
const CONFIG_NAMES=new Set(["package.json","tsconfig.json","vite.config.js","vite.config.ts","webpack.config.js","build.gradle","build.gradle.kts","settings.gradle","settings.gradle.kts","pubspec.yaml","manifest.json"]);
const cleanPath=p=>typeof p==="string"&&p.length<=300&&!p.startsWith("/")&&!/^[a-z]:/i.test(p)&&!p.includes("\\")&&!p.split("/").some(x=>!x||x==="..");
function typeOf(files){const names=files.map(f=>f.path);if(names.some(x=>x.endsWith("pubspec.yaml")))return "Flutter";if(names.some(x=>x.endsWith("build.gradle")||x.endsWith("build.gradle.kts")))return "Android/Gradle";if(names.some(x=>x.endsWith("package.json")))return names.some(x=>x.endsWith("vite.config.js")||x.endsWith("vite.config.ts"))?"Web/Vite":"JavaScript/Node";if(names.some(x=>x.endsWith(".swift")))return "Swift/iOS";if(names.some(x=>x.endsWith(".py")))return "Python";return "Unknown";}
export function analyzeProjectIntelligence({listing=[],sources=[],changedPaths=[]}={}){
 const inventory=analyzeProjectListing(listing), safeFiles=inventory.files.filter(f=>cleanPath(f.path));
 const boundedSources=Array.isArray(sources)?sources.slice(0,MAX_SOURCE_FILES):[];
 let total=0;const accepted=[];
 for(const f of boundedSources){if(!f||!cleanPath(f.path)||typeof f.content!=="string"||f.content.length>50000)continue;total+=f.content.length;if(total>MAX_SOURCE_CHARS)break;if(!safeFiles.some(x=>x.path===f.path))continue;accepted.push({path:f.path,content:f.content});}
 let code={fileCount:0,entrypoints:[],imports:[],edges:[],missingLocalImports:[],extensionCounts:{},totalCharacters:0};
 if(accepted.length){code=analyzeCodeFiles(accepted);}
 const arch=analyzeArchitecture({files:safeFiles,edges:code.edges});
 const impact=analyzeDependencyImpact({files:safeFiles.map(f=>f.path),edges:code.edges,changedPaths});
 const incoming=new Map(safeFiles.map(f=>[f.path,0]));for(const e of code.edges)if(incoming.has(e.to))incoming.set(e.to,incoming.get(e.to)+1);
 const entrySet=new Set([...inventory.entryPoints,...code.entrypoints]);
 const hubPaths=new Set(arch.hubs.filter(x=>x.importedBy>=2).map(x=>x.path));
 const impactedPaths=new Set(impact.affectedFiles);
 const priorities=safeFiles.map(f=>{const entry=entrySet.has(f.path),config=CONFIG_NAMES.has(f.path.split("/").pop()),importedBy=incoming.get(f.path)||0;let score=(entry?45:0)+(config?30:0)+Math.min(importedBy*6,24)+(hubPaths.has(f.path)?12:0)+(impactedPaths.has(f.path)?18:0);return {path:f.path,score,entryPoint:entry,configuration:config,importedBy,dependencyHub:hubPaths.has(f.path),affectedByChanges:impactedPaths.has(f.path)};}).sort((a,b)=>b.score-a.score).slice(0,25);
 const suggestions=[];if(!accepted.length)suggestions.push("Provide bounded source files to enable local-import and dependency analysis.");if(code.missingLocalImports.length)suggestions.push("Review unresolved relative imports; they may indicate missing files or aliases not covered by the analyzer.");if(arch.metrics.cycles)suggestions.push("Review dependency cycles before changing shared modules.");if(changedPaths.length&&impact.suggestedTests.length)suggestions.push("Run the mapped tests for changed files before broader verification.");if(changedPaths.length&&impact.testCoverage==="no-mapped-tests")suggestions.push("No tests were mapped for the changed files; run the broader test suite.");if(priorities.length)suggestions.push("Start with high-priority entry points/configuration files, then inspect their dependency neighborhood.");if(!safeFiles.length)suggestions.push("Supply a workspace-relative project file listing.");
 return {project:{type:typeOf(safeFiles),files:inventory.fileCount,totalBytes:inventory.totalBytes,languages:inventory.languageSummary,entryPoints:[...entrySet].slice(0,100)},inventoryWarnings:inventory.warnings,codeAnalysis:{filesAnalyzed:code.fileCount,edges:code.edges,missingLocalImports:code.missingLocalImports,extensionCounts:code.extensionCounts},architecture:arch,dependencyImpact:impact,priorities,suggestions,advisoryOnly:true,executionEnabled:false,limits:{maxSourceFiles:MAX_SOURCE_FILES,maxSourceCharacters:MAX_SOURCE_CHARS,maxFileCharacters:50000}};
}
export {MAX_SOURCE_FILES,MAX_SOURCE_CHARS};