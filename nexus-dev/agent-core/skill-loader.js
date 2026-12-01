/** NEXUS offline skill loader. Fetches only allow-listed relative skill paths. */
(function(root){ "use strict";
const ALLOWED=new Set(["android-debugging","web-offline","testing-and-repair","project-analysis","game-development","ui-design","git-workflow","security-review","database","performance"]);
function skillPath(id){if(!ALLOWED.has(String(id)))throw new Error("Unknown skill: "+id);return "skills/"+id+"/SKILL.md";}
async function load(id,fetcher){const f=fetcher||(typeof fetch==="function"?fetch:null);if(!f)throw new Error("Local fetch is unavailable");const path=skillPath(id);const res=await f(path);if(!res||res.ok===false)throw new Error("Skill file unavailable: "+id);return {id,path,text:await res.text()};}
async function loadMany(ids,fetcher){const unique=[...new Set(Array.isArray(ids)?ids:[])];const results=[];for(const id of unique)results.push(await load(id,fetcher));return results;}
const api={ALLOWED,skillPath,load,loadMany};if(typeof module!=="undefined"&&module.exports)module.exports=api;if(root)root.NexusSkillLoader=api;
})(typeof globalThis!=="undefined"?globalThis:this);
