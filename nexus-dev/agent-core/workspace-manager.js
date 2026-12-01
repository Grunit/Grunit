/**
 * Workspace manager core: path policy and host-injected operations only.
 * No filesystem access occurs inside this module.
 */
const MAX_PATH=500, MAX_FILES=2000;
const normalizePath=(p)=>String(p||"").replace(/\\/g,"/");
export function validateWorkspacePath(path, opts={}){
 const p=normalizePath(path), root=String(opts.root||"workspace").replace(/\\/g,"/").replace(/\/$/,"");
 if(!p||p.length>MAX_PATH||p.startsWith("/")||p.split("/").some(x=>!x||x==="."||x==="..")||/^[A-Za-z]:/.test(p)) return {ok:false,reason:"unsafe_path"};
 // Paths are workspace-relative; root is passed to the host adapter, not prefixed onto paths.
 return {ok:true,path:p};
}
export function createWorkspaceManager(adapter, opts={}){
 if(!adapter||typeof adapter.list!=="function"||typeof adapter.read!=="function") throw new TypeError("host adapter must provide list and read");
 const root=opts.root||"workspace";
 return {
 async list(){const r=await adapter.list(root);if(!Array.isArray(r)||r.length>MAX_FILES)throw new RangeError("invalid workspace listing");return r.filter(p=>validateWorkspacePath(p,{root}).ok).slice(0,MAX_FILES);},
 async read(path){const v=validateWorkspacePath(path,{root});if(!v.ok)throw new Error(v.reason);return adapter.read(v.path);},
 async write(path,content,approved=false){if(!approved)throw new Error("approval_required");if(typeof adapter.write!=="function")throw new Error("write_not_supported");const v=validateWorkspacePath(path,{root});if(!v.ok)throw new Error(v.reason);return adapter.write(v.path,String(content));},
 async remove(path,approved=false){if(!approved)throw new Error("approval_required");if(typeof adapter.remove!=="function")throw new Error("remove_not_supported");const v=validateWorkspacePath(path,{root});if(!v.ok)throw new Error(v.reason);return adapter.remove(v.path);}
 };
}
export function getWorkspaceManagerLimits(){return {maxPathLength:MAX_PATH,maxFiles:MAX_FILES};}
