const MAX_NODES=300,MAX_EDGES=1200,MAX_FINDINGS=40,MAX_PATH=400;
function clean(v,n=MAX_PATH){return String(v??"").replace(/[\u0000-\u001F]/g," ").slice(0,n).trim();}
function safe(v){const s=clean(v);return !!s&&!s.startsWith("/")&&!s.includes("\\")&&!s.split("/").some(x=>!x||x==="..")&&! /^[a-z]:/i.test(s);}
function bounded(v,min,max){return Math.max(min,Math.min(max,Number.isFinite(Number(v))?Number(v):min));}
/** Bounded dependency graph analysis. Findings are advisory; inputs must be workspace-relative. */
export function analyzeArchitecture({files=[],edges=[],maxNodes=MAX_NODES,maxEdges=MAX_EDGES}={}){
 const nodes=(Array.isArray(files)?files:[]).slice(0,Math.min(MAX_NODES,bounded(maxNodes,1,MAX_NODES))).filter(x=>x&&safe(x.path)).map(x=>clean(x.path));
 const nodeSet=new Set(nodes),links=(Array.isArray(edges)?edges:[]).slice(0,Math.min(MAX_EDGES,bounded(maxEdges,0,MAX_EDGES))).filter(e=>e&&nodeSet.has(clean(e.from))&&nodeSet.has(clean(e.to))).map(e=>({from:clean(e.from),to:clean(e.to)}));
 const outgoing=new Map(nodes.map(n=>[n,[]])),incoming=new Map(nodes.map(n=>[n,[]]));for(const e of links){outgoing.get(e.from).push(e.to);incoming.get(e.to).push(e.from);}
 const findings=[],visited=new Set(),stack=new Set(),cycles=[];
 function dfs(n,path){if(stack.has(n)){const at=path.indexOf(n);cycles.push(path.slice(at).concat(n));return;}if(visited.has(n))return;visited.add(n);stack.add(n);for(const t of outgoing.get(n)||[])dfs(t,path.concat(t));stack.delete(n);}
 for(const n of nodes)dfs(n,[n]);
 const isolated=nodes.filter(n=>(outgoing.get(n)||[]).length===0&&(incoming.get(n)||[]).length===0);
 const hubs=nodes.map(n=>({path:n,imports:(outgoing.get(n)||[]).length,importedBy:(incoming.get(n)||[]).length})).sort((a,b)=>b.importedBy-a.importedBy).slice(0,10);
 for(const c of cycles.slice(0,MAX_FINDINGS))findings.push({severity:"medium",category:"dependency-cycle",paths:c,message:"Dependency cycle detected (graph input)."});
 for(const n of isolated.slice(0,MAX_FINDINGS-findings.length))findings.push({severity:"low",category:"isolated-module",path:n,message:"No graph edges found; may be standalone or graph incomplete."});
 const layers=new Map();for(const n of nodes){const parts=n.split("/");const layer=parts.length>1?parts[0]:"root";layers.set(layer,(layers.get(layer)||0)+1);}
 return {metrics:{nodes:nodes.length,edges:links.length,cycles:cycles.length,isolated:isolated.length,layers:Object.fromEntries([...layers].slice(0,30))},findings:findings.slice(0,MAX_FINDINGS),hubs,cycles:cycles.slice(0,10),advisoryOnly:true,limits:{maxNodes:MAX_NODES,maxEdges:MAX_EDGES},limitations:["Graph depends on supplied import/dependency edges; missing edges can hide cycles.","No code is modified and no build/test is executed."]};
}
export {MAX_NODES,MAX_EDGES,MAX_FINDINGS};
