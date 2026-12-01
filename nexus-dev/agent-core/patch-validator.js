/** Validate bounded textual patch proposals. This module never applies patches. */
const MAX_PATCH=50000, MAX_FILES=40, MAX_LINES=1200;
function pathSafe(path){return typeof path==="string"&&path.length<=300&&!path.startsWith("/")&&!path.split("/").some(p=>p===".."||p==="")&&!path.includes("\0");}
export function validatePatchText(raw){
 if(typeof raw!=="string"||raw.length>MAX_PATCH)throw new TypeError("Patch text invalid or too large");
 const lines=raw.split(/\r?\n/);if(lines.length>MAX_LINES)throw new RangeError("Patch line limit exceeded");
 const files=[];let current=null;
 for(const line of lines){
  if(line.startsWith("*** Begin Patch"))continue;
  if(line.startsWith("*** End Patch"))continue;
  if(line.startsWith("*** Update File: ")||line.startsWith("*** Add File: ")||line.startsWith("*** Delete File: ")){
   const kind=line.slice(4,line.indexOf(":"));const path=line.slice(line.indexOf(":")+2).trim();
   if(!pathSafe(path))throw new Error("Unsafe patch path");
   if(files.some(f=>f.path===path))throw new Error("Duplicate file path in patch");
   if(files.length>=MAX_FILES)throw new RangeError("Patch file limit exceeded");
   current={kind,path,lines:0};files.push(current);continue;
  }
  if(line.startsWith("*** Move to: ")){
   if(!current)throw new Error("Move directive without file");
   const dest=line.slice(13).trim();if(!pathSafe(dest))throw new Error("Unsafe move destination");current.moveTo=dest;continue;
  }
  if(current){current.lines++;if(current.lines>MAX_LINES)throw new RangeError("Per-file patch limit exceeded");}
 }
 if(files.length===0)throw new Error("No patch file operations found");
 if(files.some(f=>f.kind==="Update File"&&!lines.some(l=>l.startsWith("@@"))))throw new Error("Update patch missing hunk marker");
 return {fileCount:files.length,operations:files.map(({kind,path,moveTo,lines})=>({kind,path,moveTo,patchLines:lines}))};
}
export {MAX_PATCH,MAX_FILES,MAX_LINES};
