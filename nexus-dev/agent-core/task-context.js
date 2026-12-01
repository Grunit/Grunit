/** Compose a deterministic task context from router, local skills, and verified local lessons. */
(function(root){ "use strict";
async function build(task,opts){
 opts=opts||{};const router=opts.router||(root&&root.NexusSkillRouter);const loader=opts.loader||(root&&root.NexusSkillLoader);const memory=opts.memory||(root&&root.NexusBrowserMemory);
 if(!router||!loader)throw new Error("NEXUS router and skill loader are required");
 const plan=router.plan(task);const skills=await loader.loadMany(plan.skills,opts.fetcher);
 let lessons=[];if(memory&&typeof memory.search==="function"){try{lessons=await memory.search(task,{verifiedOnly:true});lessons=lessons.filter(x=>x&&x.verified===true);}catch(_){lessons=[];}}
 const boundedLessons=lessons.slice(0,5).map(x=>({title:x.title,lesson:x.lesson,tags:x.tags||[]}));
 return {task:String(task||""),skills:skills.map(s=>({id:s.id,text:s.text})),verifiedLessons:boundedLessons,plan:{steps:plan.steps,requiresApproval:plan.requiresApproval},offline:true,networkAllowed:false};
}
const api={build};if(typeof module!=="undefined"&&module.exports)module.exports=api;if(root)root.NexusTaskContext=api;
})(typeof globalThis!=="undefined"?globalThis:this);
