const MAX_FINDINGS=100,MAX_SOURCE=50000;
function attr(tag,name){const re=new RegExp("\\b"+name+"\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s>]+))","i");const m=tag.match(re);return m?(m[1]??m[2]??m[3]??""):null;}
function add(out,code,severity,path,message,evidence){if(out.length<MAX_FINDINGS)out.push({code,severity,path,message,evidence:String(evidence||"").slice(0,120)});}
function labelIds(source){const ids=new Set();for(const m of source.matchAll(/<label\\b([^>]*)>/gi)){const id=attr(m[1],"for");if(id)ids.add(id);}return ids;}
function analyzeMarkup(file,out){
 const source=file.content.slice(0,MAX_SOURCE),labels=labelIds(source);
 for(const m of source.matchAll(/<img\\b[^>]*>/gi)){
  if(attr(m[0],"alt")===null)add(out,"UI_IMAGE_ALT_MISSING","medium",file.path,"Image element has no alt attribute",m[0]);
 }
 for(const m of source.matchAll(/<(input|select|textarea)\\b[^>]*>/gi)){
  const tag=m[0],id=attr(tag,"id"),hasLabel=attr(tag,"aria-label")!==null||attr(tag,"aria-labelledby")!==null||(id&&labels.has(id));
  if(!hasLabel)add(out,"UI_FORM_CONTROL_UNLABELED","medium",file.path,"Form control has no detectable accessible label",tag);
 }
 for(const m of source.matchAll(/<(div|span)\\b[^>]*\\bonClick\\s*=|<(div|span)\\b[^>]*\\bonclick\\s*=/gi)){
  const tagStart=m.index,close=source.indexOf(">",tagStart);if(close<0)continue;
  const tag=source.slice(tagStart,close+1);
  if(attr(tag,"role")===null||attr(tag,"tabIndex")===null&&attr(tag,"tabindex")===null)
   add(out,"UI_CLICK_TARGET_NOT_KEYBOARD_ACCESSIBLE","medium",file.path,"Clickable div/span should expose a role and keyboard focus target",tag);
 }
 for(const m of source.matchAll(/<button\\b([^>]*)>([\\s\\S]*?)<\\/button\\s*>/gi)){
  const tag="<button"+m[1]+">",body=m[2].replace(/<[^>]+>/g,"").replace(/\{[^}]*\}/g,"").trim();
  if(!body&&!attr(tag,"aria-label")&&!attr(tag,"aria-labelledby")&&!attr(tag,"title"))
   add(out,"UI_BUTTON_NAME_MISSING","medium",file.path,"Button has no detectable accessible name",tag);
 }
}
export function analyzeUiQuality(sources=[]){
 if(!Array.isArray(sources))throw new TypeError("sources must be an array");
 const out=[];
 for(const file of sources){
  if(!file||typeof file.path!=="string"||typeof file.content!=="string"||file.content.length>MAX_SOURCE)continue;
  if(/\\.(?:html|htm|jsx|tsx|vue|svelte)$/i.test(file.path))analyzeMarkup(file,out);
 }
 return {findings:out,counts:{medium:out.filter(x=>x.severity==="medium").length,low:out.filter(x=>x.severity==="low").length},limitations:["Markup checks use bounded regular-expression heuristics, not a full HTML/JSX parser or accessibility tree.","Component-generated names, labels, and attributes may not be visible in source and can produce false positives.","Run platform accessibility scanners and manual keyboard/screen-reader checks before release."]};
}
export {MAX_FINDINGS,MAX_SOURCE};
