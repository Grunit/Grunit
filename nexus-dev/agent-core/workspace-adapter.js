/** Host-injected safe workspace adapter. No filesystem APIs are accessed directly here. */
(function(root){ "use strict";
function getPolicy(){if(typeof module!=="undefined"&&module.exports)return require("./workspace-policy.js");return root&&root.NexusWorkspacePolicy;}
function createWorkspace(host,opts){opts=opts||{};const policy=getPolicy();if(!policy)throw new Error("Workspace path policy unavailable");if(!host||typeof host.read!=="function"||typeof host.list!=="function"||typeof host.write!=="function")throw new Error("Host must provide read/list/write adapters");
const allowlist=opts.allowlist||["src","app","assets","tests","test","web","public","README.md","package.json","build.gradle","build.gradle.kts"];
function path(p){const n=policy.normalizeRelative(p);if(!policy.isAllowed(n,allowlist))throw new Error("Path outside allowed workspace: "+n);return n;}
return {async list(dir){return host.list(dir?path(dir):"");},async read(p){return host.read(path(p));},async write(p,content,approval){const n=path(p);if(approval!==true)throw new Error("Explicit approval required for workspace write");return host.write(n,String(content));},async remove(p,approval){if(typeof host.remove!=="function")throw new Error("Host remove handler unavailable");const n=path(p);if(approval!==true)throw new Error("Explicit approval required for deletion");return host.remove(n);},normalize:path};}
const api={createWorkspace};if(typeof module!=="undefined"&&module.exports)module.exports=api;if(root)root.NexusWorkspaceAdapter=api;
})(typeof globalThis!=="undefined"?globalThis:this);
