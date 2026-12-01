const MAX_CATALOG=500,MAX_SELECTED=100,MAX_PATH=500;
const cleanPath=v=>typeof v==="string"&&v.length>0&&v.length<=MAX_PATH&&!v.startsWith("/")&&!/^[a-z]:/i.test(v)&&!v.split("/").includes("..")&&!v.includes("\\");
const uniq=a=>[...new Set(a)];
const stem=p=>p.split("/").pop().replace(/\.(?:mjs|cjs|js|ts|tsx|jsx)$/i,"").replace(/\.(?:test|spec)$/i,"").toLowerCase();
function normalizeEntry(item){if(typeof item==="string")return cleanPath(item)?{id:item,path:item,targets:[],tags:[]}:null;if(!item||typeof item!=="object")return null;const id=String(item.id||item.path||"").slice(0,MAX_PATH);const path=cleanPath(item.path)?item.path:id;return id&&cleanPath(path)?{id,path,targets:Array.isArray(item.targets)?item.targets.filter(cleanPath).slice(0,50):[],tags:Array.isArray(item.tags)?item.tags.map(String).slice(0,20):[]}:null;}
function scoreEntry(entry,changed,affected,suggested){let score=0,reasons=[];if(suggested.has(entry.path)||suggested.has(entry.id)){score+=100;reasons.push("dependency-impact suggested test");}for(const target of entry.targets){if(changed.has(target)){score+=90;reasons.push("explicit target matches changed file");}else if(affected.has(target)){score+=70;reasons.push("explicit target matches affected file");}}const testStem=stem(entry.path);for(const p of [...changed,...affected])if(stem(p)===testStem){score+=35;reasons.push("filename matches affected module");break;}return {score,reasons:uniq(reasons)};}
/** Deterministic advisory test selector. It never executes tests. */
export function selectAdaptiveTests({changedFiles=[],affectedFiles=[],suggestedTests=[],testCatalog=[],regressionRisk={}}={}){
 for(const [name,arr,max] of [["changedFiles",changedFiles,100],["affectedFiles",affectedFiles,500],["suggestedTests",suggestedTests,100],["testCatalog",testCatalog,MAX_CATALOG]])if(!Array.isArray(arr)||arr.length>max)throw new RangeError(name+" limit exceeded");
 const changed=uniq(changedFiles.filter(cleanPath)),affected=uniq(affectedFiles.filter(cleanPath)),suggested=new Set(suggestedTests.filter(cleanPath));
 const catalog=uniq(testCatalog.map(normalizeEntry).filter(Boolean).map(e=>JSON.stringify(e))).map(s=>JSON.parse(s));
 const level=regressionRisk.riskLevel||"unknown",strategy=regressionRisk.testingStrategy||"affected-tests",full=strategy==="full-suite"||level==="critical"||level==="high";
 const ranked=catalog.map(entry=>({...entry,...scoreEntry(entry,new Set(changed),new Set(affected),suggested)})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id));
 const chosen=full?catalog:ranked.slice(0,MAX_SELECTED),selected=uniq(chosen.map(x=>x.id)).slice(0,MAX_SELECTED);
 const reasons=full?["Regression risk or strategy requires full-suite verification."]:selected.length?["Tests ranked by dependency-impact suggestions and affected-file matches."]:["No test candidates matched; use smoke checks and broader discovery."];
 return {mode:full?"full-suite":selected.length?"targeted":"smoke-fallback",selectedTests:selected,rankedCandidates:ranked.slice(0,MAX_SELECTED).map(x=>({id:x.id,score:x.score,reasons:x.reasons})),reasons,warnings:[...(catalog.length>MAX_SELECTED?["Selection capped at 100 tests."]:[]),...(full&&catalog.length===0?["Full-suite strategy requested but test catalog is empty."]:[]),"Selection is advisory; tests must be executed separately by an approved verifier."]};
}
export {MAX_CATALOG,MAX_SELECTED};
