const assert=require("assert");const loader=require("./skill-loader");
assert.throws(()=>loader.skillPath("../secret"));
assert.throws(()=>loader.skillPath("unknown"));
assert.equal(loader.skillPath("android-debugging"),"skills/android-debugging/SKILL.md");
for(const id of ["algorithms","android-development","api-integration","apk-build-release","database-design","local-model-planning","model-runtime","python-development","security-practice","task-execution"])assert.ok(loader.ALLOWED.has(id),id);
(async()=>{let requested=[];const fake=async p=>{requested.push(p);return {ok:true,text:async()=>"skill text"};};const s=await loader.loadMany(["android-debugging","testing-and-repair","android-debugging"],fake);assert.equal(s.length,2);assert.deepEqual(requested,["skills/android-debugging/SKILL.md","skills/testing-and-repair/SKILL.md"]);assert.equal(s[0].text,"skill text");console.log("skill-loader tests passed");})().catch(e=>{console.error(e);process.exitCode=1;});
