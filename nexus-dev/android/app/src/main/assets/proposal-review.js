(function(root){
"use strict";
const MAX_OPERATIONS=3,MAX_PATH=240,MAX_FILE_CHARS=20000,MAX_TOTAL_CHARS=60000;
const ALLOWED_EXTENSIONS=new Set([".java",".kt",".kts",".js",".mjs",".cjs",".ts",".tsx",".jsx",".html",".css",".scss",".json",".xml",".gradle",".md",".txt",".py",".c",".h",".cc",".cpp",".hpp",".cmake",".yml",".yaml",".toml",".properties",".sh",".sql",".swift",".dart",".go",".rs",".vue",".svelte"]);
const IGNORED_DIRECTORIES=new Set([".git","node_modules","build",".gradle",".idea",".expo","dist","vendor","target",".next","pods"]);
function safePath(path){
 if(typeof path!=="string"||!path||path.length>MAX_PATH||path.startsWith("/")||path.includes("\\")||/^[A-Za-z]:/.test(path)||/[\u0000-\u001f\u007f]/.test(path))return false;
 const parts=path.split("/");
 if(parts.length>32||parts.some(p=>!p||p==="."||p===".."||p.startsWith(".")))return false;
 if(/(^|\/)(?:\.env(?:\..*)?|id_rsa|id_ed25519|credentials(?:\.json)?|secrets?\.json)$/i.test(path))return false;
 if(parts.slice(0,-1).some(p=>IGNORED_DIRECTORIES.has(p.toLowerCase())))return false;
 const name=parts[parts.length-1].toLowerCase(),dot=name.lastIndexOf(".");
 if(dot<0)return ["readme","makefile","dockerfile","license"].includes(name);
 return ALLOWED_EXTENSIONS.has(name.slice(dot));
}
function previewDiff(before,after){
 const a=String(before??"").split(/\r?\n/),b=String(after??"").split(/\r?\n/);
 let start=0;while(start<a.length&&start<b.length&&a[start]===b[start])start++;
 let endA=a.length,endB=b.length;while(endA>start&&endB>start&&a[endA-1]===b[endB-1]){endA--;endB--;}
 const removed=a.slice(start,endA),added=b.slice(start,endB);
 return {before:String(before??""),after:String(after??""),removedLines:removed.length,addedLines:added.length,
  excerpt:[...removed.map(x=>"- "+x),...added.map(x=>"+ "+x)].slice(0,240).join("\n")||"Изменений текста нет"};
}
/** Validates model-generated operations against the exact, read-only workspace snapshot. Never writes files. */
function validateProposalReview(raw,snapshot){
 if(!raw||typeof raw!=="object"||!Array.isArray(raw.operations)||raw.operations.length===0||raw.operations.length>MAX_OPERATIONS)throw new Error("Некорректный список операций");
 const files=new Map((Array.isArray(snapshot)?snapshot:[]).filter(f=>f&&typeof f.path==="string").map(f=>[f.path,f]));
 const seen=new Set();let total=0;
 const operations=raw.operations.map(op=>{
  if(!op||!["create","update"].includes(op.type)||!safePath(op.path))throw new Error("Разрешены только создание и изменение файлов с безопасным путём");
  if(seen.has(op.path))throw new Error("Повторный путь в предложении: "+op.path);seen.add(op.path);
  const existing=files.get(op.path);
  if(op.type==="create"){
   if(existing)throw new Error("Новый файл уже существует: "+op.path);
   if(typeof op.content!=="string"||op.content.length>MAX_FILE_CHARS)throw new Error("Некорректное содержимое нового файла");
   total+=op.content.length;
   return {type:op.type,path:op.path,before:"",after:op.content,diff:previewDiff("",op.content)};
  }
  if(!existing||typeof existing.content!=="string")throw new Error("Файл отсутствует в проверенном снимке: "+op.path);
  if(typeof op.content!=="string"||op.content.length>MAX_FILE_CHARS)throw new Error("Некорректное содержимое изменённого файла");
  total+=op.content.length;
  return {type:op.type,path:op.path,before:existing.content,after:op.content,diff:previewDiff(existing.content,op.content)};
 });
 if(total>MAX_TOTAL_CHARS)throw new RangeError("Суммарный размер предложенных изменений превышает лимит");
 return {summary:String(raw.summary||"Предложенные изменения").slice(0,500),operations,totalCharacters:total,reviewOnly:true,writeEnabled:false};
}
const api={validateProposalReview,previewDiff,limits:{MAX_OPERATIONS,MAX_PATH,MAX_FILE_CHARS,MAX_TOTAL_CHARS}};
if(typeof module!=="undefined"&&module.exports)module.exports=api;
if(root)root.NexusProposalReview=api;
})(typeof globalThis!=="undefined"?globalThis:this);
