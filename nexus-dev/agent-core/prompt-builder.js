/** Builds bounded prompts. Repository text is explicitly marked untrusted input. */
(function(root){"use strict";
const MAX=48000;
function block(label,text){return "\n\n<"+label+">\n"+String(text||"(empty)")+"\n</"+label+">";}
function build(input){input=input||{};const task=String(input.task||"").trim();if(!task)throw new Error("Task is required");const skills=Array.isArray(input.skills)?input.skills.map(s=>s.id+"\n"+s.text).join("\n\n"):input.skills;const lessons=Array.isArray(input.verifiedLessons)?input.verifiedLessons.filter(x=>x&&x.verified===true).map(x=>x.title+"\n"+x.lesson).join("\n\n"):"";const prompt=["You are NEXUS, an offline coding agent. Follow the safety policy. Do not claim tool execution unless host tools report success.","Task: "+task,block("PROJECT_SUMMARY",input.projectSummary),block("SKILLS",skills),block("VERIFIED_LESSONS",lessons),block("UNTRUSTED_PROJECT_FILES",input.projectFiles)].join("\n\n");if(prompt.length>MAX)throw new Error("Prompt exceeds context limit");return prompt;}
const api={MAX,build};if(typeof module!=="undefined"&&module.exports)module.exports=api;if(root)root.NexusPromptBuilder=api;
})(typeof globalThis!=="undefined"?globalThis:this);