/** NEXUS offline skill loader. Fetches only allow-listed relative skill paths. */
(function(root){ "use strict";
const ALLOWED=new Set(["algorithms","android-debugging","android-development","api-integration","apk-build-release","code-review","database-design","debugging-method","engineering-basics","game-development","git-workflow","javascript-typescript","javascript-web","kotlin-android","local-model-planning","model-runtime","project-analysis","python-automation","python-development","security-practice","security-review","task-execution","testing-and-repair","ui-design","web-offline"]);
function skillPath(id){if(!ALLOWED.has(String(id)))throw new Error("Unknown skill: "+id);return "skills/"+id+"/SKILL.md";}
async function load(id,fetcher){const f=fetcher||(typeof fetch==="function"?fetch:null);if(!f)throw new Error("Local fetch is unavailable");const path=skillPath(id);const res=await f(path);if(!res||res.ok===false)throw new Error("Skill file unavailable: "+id);return {id,path,text:await res.text()};}
async function loadMany(ids,fetcher){const unique=[...new Set(Array.isArray(ids)?ids:[])];const results=[];for(const id of unique)results.push(await load(id,fetcher));return results;}
const api={ALLOWED,skillPath,load,loadMany};if(typeof module!=="undefined"&&module.exports)module.exports=api;if(root)root.NexusSkillLoader=api;
})(typeof globalThis!=="undefined"?globalThis:this);
