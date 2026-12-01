// NEXUS safe workspace boundary and path normalization.
// Runtime filesystem adapters must enforce this boundary before touching files.
(function(root){ "use strict";
function normalizeRelative(input){
 if(typeof input!=="string"||!input.trim())throw new Error("Path required");
 if(input.includes("\\")||input.includes("\0"))throw new Error("Invalid path characters");
 const parts=input.split("/");
 if(parts.some(p=>p===".."||p===""))throw new Error("Traversal or empty path segment rejected");
 if(parts[0]===".")parts.shift();
 if(parts.some(p=>p.startsWith("." )&&p!==".gitignore"))throw new Error("Hidden paths are denied by default");
 return parts.join("/");
}
function isAllowed(relative,allowlist){
 const p=normalizeRelative(relative);
 return Array.isArray(allowlist)&&allowlist.some(prefix=>p===prefix||p.startsWith(prefix.replace(/\/$/,"")+"/"));
}
const api={normalizeRelative,isAllowed};if(typeof module!=="undefined"&&module.exports)module.exports=api;if(root)root.NexusWorkspacePolicy=api;
})(typeof globalThis!=="undefined"?globalThis:this);
