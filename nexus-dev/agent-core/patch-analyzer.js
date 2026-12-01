const MAX_OPS=25,MAX_LINES=4000,MAX_TEXT=20000;
function bounded(value){return String(value??"").slice(0,MAX_TEXT);}
function lineCount(value){return String(value??"").split(/\r?\n/).length;}
function summarizeOperation(op){
 const path=bounded(op?.path),type=op?.type,original=type==="create"?"":bounded(op?.expectedContent),next=type==="delete"?"":bounded(op?.content);
 const before=original?original.split(/\r?\n/):[],after=next?next.split(/\r?\n/):[];
 const beforeSet=new Set(before),afterSet=new Set(after);
 let removed=0,added=0;
 for(const line of before)if(!afterSet.has(line))removed++;
 for(const line of after)if(!beforeSet.has(line))added++;
 const total=before.length+after.length;
 const sizeRisk=(added+removed)/Math.max(1,total);
 const risk=type==="delete"?"high":sizeRisk>0.75||added+removed>200?"high":sizeRisk>0.6||added+removed>80?"medium":"low";
 return {path,type,originalLines:before.length,newLines:after.length,addedLines:added,removedLines:removed,changeRatio:Number(sizeRisk.toFixed(3)),risk,contentBounded:original.length+next.length<MAX_TEXT*2};
}
/** Bounded, dependency-free change summary. It does not assert semantic correctness. */
export function analyzePatch(operations){
 if(!Array.isArray(operations)||operations.length>MAX_OPS)throw new RangeError("patch operation limit exceeded");
 const files=operations.map(summarizeOperation);if(files.some(x=>x.originalLines+x.newLines>MAX_LINES))throw new RangeError("patch line limit exceeded");const totals=files.reduce((a,x)=>({added:a.added+x.addedLines,removed:a.removed+x.removedLines,files:a.files+1}),{added:0,removed:0,files:0});
 const highRisk=files.filter(x=>x.risk==="high").length,mediumRisk=files.filter(x=>x.risk==="medium").length;
 return {files,totals,risk:highRisk?"high":mediumRisk?"medium":"low",reviewRequired:highRisk>0||mediumRisk>0||files.some(x=>x.type==="delete"),limits:{maxOperations:MAX_OPS,maxLines:MAX_LINES},limitations:["Line counts are approximate and duplicate lines are not matched by occurrence.","Risk scoring is heuristic; review the actual diff and run tests."]};
}
export {MAX_OPS,MAX_LINES,MAX_TEXT};
