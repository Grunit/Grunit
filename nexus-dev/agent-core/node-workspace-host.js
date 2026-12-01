import fs from "node:fs/promises";
import path from "node:path";
import {validateWorkspacePath} from "./workspace-manager.js";
const MAX_FILES=2000,MAX_READ=2_000_000,MAX_WRITE=20000;
export function createNodeWorkspaceHost(root,{maxFiles=MAX_FILES}={}){
 if(!root)throw new TypeError("Workspace root required");
 const base=path.resolve(root);
 async function ensureRoot(){await fs.mkdir(base,{recursive:true});const real=await fs.realpath(base);if(real!==base)throw new Error("Workspace root symlink denied");}
 async function resolveSafe(rel,{allowMissing=false}={}){
  const valid=validateWorkspacePath(rel);if(!valid.ok)throw new Error(valid.reason);
  const target=path.resolve(base,valid.path);if(!target.startsWith(base+path.sep))throw new Error("Path escape rejected");
  await ensureRoot();
  const parent=path.dirname(target);let realParent;
  try{realParent=await fs.realpath(parent);}catch(e){if(!allowMissing||e.code!=="ENOENT")throw e;let ancestor=parent;while(true){try{realParent=await fs.realpath(ancestor);break;}catch(err){if(err.code!=="ENOENT")throw err;ancestor=path.dirname(ancestor);if(ancestor===path.dirname(ancestor))throw err;}}}
  if(realParent!==base&&!realParent.startsWith(base+path.sep))throw new Error("Symlink escape rejected");
  try{const st=await fs.lstat(target);if(st.isSymbolicLink())throw new Error("Symlink target denied");}catch(e){if(e.code!=="ENOENT")throw e;}
  return target;
 }
 async function list(dir=""){
  await ensureRoot();const start=dir?await resolveSafe(dir):base,rows=[];
  async function walk(current,relative){const entries=await fs.readdir(current,{withFileTypes:true});for(const e of entries){if(e.name.startsWith("."))continue;const rp=relative?relative+"/"+e.name:e.name;if(rows.length>=maxFiles)throw new RangeError("Workspace listing limit");const full=path.join(current,e.name);if(e.isSymbolicLink())continue;if(e.isDirectory())await walk(full,rp);else if(e.isFile())rows.push(rp);}}
  await walk(start,dir);return rows;
 }
 async function read(rel){const target=await resolveSafe(rel,{allowMissing:true});try{const st=await fs.stat(target);if(!st.isFile()||st.size>MAX_READ)throw new Error("File type or size rejected");return await fs.readFile(target,"utf8");}catch(e){if(e.code==="ENOENT")return null;throw e;}}
 async function write(rel,content){if(typeof content!=="string"||content.length>MAX_WRITE)throw new RangeError("Write size limit");const target=await resolveSafe(rel,{allowMissing:true});await fs.mkdir(path.dirname(target),{recursive:true});const tmp=target+".nexus-tmp";await fs.writeFile(tmp,content,{encoding:"utf8",flag:"wx"}).catch(async e=>{if(e.code==="EEXIST"){await fs.rm(tmp,{force:true});await fs.writeFile(tmp,content,{encoding:"utf8",flag:"wx"});}else throw e;});const check=await resolveSafe(rel,{allowMissing:true});if(check!==target){await fs.rm(tmp,{force:true});throw new Error("Target changed");}await fs.rename(tmp,target);return {path:rel,characters:content.length};}
 async function remove(rel){const target=await resolveSafe(rel);const st=await fs.lstat(target);if(!st.isFile())throw new Error("Only regular files can be removed");await fs.unlink(target);return {path:rel,removed:true};}
 return {list,read,write,remove};
}
export {MAX_FILES,MAX_READ,MAX_WRITE};
