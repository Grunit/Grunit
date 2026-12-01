const MAX_FILES=500,MAX_PATH=500,MAX_CHANGED=100;
function safePath(value){return typeof value==="string"&&value.length>0&&value.length<=MAX_PATH&&!value.startsWith("/")&&!/^[a-z]:/i.test(value)&&!value.split("/").includes("..")&&!value.includes("\\");}
function unique(values){return [...new Set(values)];}
function testCandidates(source){const dir=source.includes("/")?source.slice(0,source.lastIndexOf("/")+1):"",base=source.slice(source.lastIndexOf("/")+1).replace(/\\.(?:mjs|cjs|js|ts|tsx|jsx)$/i,"");return [dir+base+".test.js",dir+base+".test.ts",dir+base+".spec.js",dir+base+".spec.ts",dir+"__tests__/"+base+".test.js",dir+"__tests__/"+base+".spec.js"];}
/** Analyze reverse dependency impact and propose test targets. Pure advisory; never executes tests. */
export function analyzeDependencyImpact({files=[],edges=[],changedPaths=[]}={}){
 if(!Array.isArray(files)||files.length>MAX_FILES)throw new RangeError("file limit exceeded");
 if(!Array.isArray(edges)||edges.length>MAX_FILES*10)throw new RangeError("edge limit exceeded");
 if(!Array.isArray(changedPaths)||changedPaths.length>MAX_CHANGED)throw new RangeError("changed path limit exceeded");
 const paths=unique(files.filter(safePath));const known=new Set(paths);
 const changes=unique(changedPaths.filter(safePath));
 const invalid=changedPaths.length-changes.length;
 const reverse=new Map(paths.map(p=>[p,[]]));
 let rejectedEdges=0;
 for(const edge of edges){if(!edge||!safePath(edge.from)||!safePath(edge.to)||!known.has(edge.from)||!known.has(edge.to)){rejectedEdges++;continue;}reverse.get(edge.to).push(edge.from);}
 const affected=new Set(changes.filter(p=>known.has(p))),queue=[...affected];
 while(queue.length){const current=queue.shift();for(const parent of reverse.get(current)||[]){if(!affected.has(parent)){affected.add(parent);queue.push(parent);}}}
 const missing=changes.filter(p=>!known.has(p));
 const testFiles=new Set();
 for(const p of affected){if(/(?:\\.test|\\.spec)\\.(?:js|ts|tsx|jsx)$/i.test(p)){testFiles.add(p);continue;}for(const candidate of testCandidates(p))if(known.has(candidate))testFiles.add(candidate);}
 const coverage=affected.size===0?"unknown":testFiles.size===0?"no-mapped-tests":"mapped-tests";
 return {changedFiles:changes,missingChangedFiles:missing,affectedFiles:[...affected].sort(),affectedCount:affected.size,suggestedTests:[...testFiles].sort(),testCoverage:coverage,graph:{fileCount:known.size,edgeCount:edges.length-rejectedEdges,rejectedEdges},warnings:[...(invalid?["Invalid changed paths were ignored."]:[]),...(rejectedEdges?["Invalid or unknown dependency edges were ignored."]:[]),...(changes.some(p=>!known.has(p))?["Some changed paths are not in the supplied project inventory."]:[]),...(coverage==="no-mapped-tests"?["No test file mapped from dependency graph; run broader verification."]:[]),"Impact analysis is advisory; dynamic imports and runtime dependencies may be missed."]};
}
export {MAX_FILES,MAX_PATH,MAX_CHANGED};
