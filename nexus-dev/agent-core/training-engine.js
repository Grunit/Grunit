/** Evidence-gated practice engine. It teaches through exercises; it does not modify model weights. */
(function(root){"use strict";
const PHASES=[
 {id:"inspect",title:"Разобраться",instruction:"Изучи существующую реализацию и требования. Зафиксируй ограничения, риски и ожидаемое поведение."},
 {id:"implement",title:"Реализовать",instruction:"Сделай небольшое изменение или учебный пример. Не обходи ограничения безопасности и не меняй файлы без разрешения хоста."},
 {id:"verify",title:"Проверить",instruction:"Запусти подходящие тесты или сборку, проверь diff и запиши конкретные доказательства результата."}
];
const SKILL_NAMES={
 "algorithms":"Алгоритмы и производительность","android-debugging":"Диагностика Android","android-development":"Разработка Android","api-integration":"API и интеграции","apk-build-release":"Сборка и выпуск APK","code-review":"Ревью кода","database-design":"Проектирование баз данных","debugging-method":"Методика отладки","engineering-basics":"Основы инженерии ПО","game-development":"Разработка игр","git-workflow":"Git и командная работа","javascript-typescript":"JavaScript и TypeScript","javascript-web":"Браузерный JavaScript","kotlin-android":"Kotlin для Android","local-model-planning":"Планирование локальных моделей","model-runtime":"Локальный inference runtime","project-analysis":"Анализ проектов","python-automation":"Автоматизация на Python","python-development":"Разработка на Python","security-practice":"Практика безопасности","security-review":"Аудит безопасности","task-execution":"Выполнение задач агентом","testing-and-repair":"Тестирование и исправление","ui-design":"UI/UX","web-offline":"Офлайн веб-приложения"
};
const TRACKS={
 foundations:["engineering-basics","algorithms","debugging-method","testing-and-repair","code-review","git-workflow"],
 android:["android-development","kotlin-android","android-debugging","apk-build-release"],
 web:["javascript-typescript","javascript-web","web-offline","ui-design"],
 backend:["api-integration","database-design","security-review"],
 ai:["local-model-planning","model-runtime","python-development","python-automation","task-execution"],
 secure:["security-practice","security-review","code-review"]
};
const TRACK_FOR={};for(const [track,ids] of Object.entries(TRACKS))for(const id of ids)(TRACK_FOR[id]??=[]).push(track);
function clean(v,n=500){return String(v??"").replace(/[\u0000-\u001f]/g," ").replace(/(?:api[_-]?key|token|password|secret)\s*[:=]\s*[^\s,;]+/ig,"[REDACTED]").replace(/\b(?:gh[pousr]_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9_-]{20,})\b/g,"[REDACTED]").trim().slice(0,n);}
function proofCheck(input){const required=["expected","observed","verification","reviewed"];const missing=required.filter(k=>!clean(input[k],1200));const evidence=Array.isArray(input.evidence)?input.evidence.map(x=>clean(x,300)).filter(Boolean).slice(0,8):[];const issues=[];if(missing.length)issues.push("Не заполнены поля: "+missing.join(", "));if(input.passed!==true)issues.push("Хост должен подтвердить фактическое выполнение упражнения");if(!evidence.length)issues.push("Нужна ссылка или запись доказательства: тест, сборка или проверка");return {verified:issues.length===0,issues,evidence};}
function createTrainingEngine({progressStore,router}={}){
 if(!progressStore||!["get","upsert","list"].every(k=>typeof progressStore[k]==="function"))throw new TypeError("progressStore with get/upsert/list required");
 const skillRouter=router||((typeof module!=="undefined"&&module.exports)?require("./skill-router.js"):root.NexusSkillRouter);
 if(!skillRouter||typeof skillRouter.route!=="function")throw new TypeError("Skill router required");
 async function plan(task,{limit=8}={}){
  const ids=[...new Set(skillRouter.route(task))].filter(id=>SKILL_NAMES[id]);
  const cap=Math.max(1,Math.min(16,Number.isFinite(Number(limit))?Math.floor(Number(limit)):8));
  const skills=[];
  for(const id of ids.slice(0,cap)){const progress=await progressStore.get(id);skills.push({id,title:SKILL_NAMES[id],tracks:TRACK_FOR[id]||[],status:progress?.status||"candidate",completedExercises:progress?.completedExercises||[],nextExercise:PHASES.find(p=>!(progress?.completedExercises||[]).includes(id+":"+p.id))?.id||null});}
  return {task:clean(task,1000),skills,method:"inspect → implement → verify",note:"Навыки улучшаются через практику и доказательства; веса модели не меняются автоматически."};
 }
 async function startSkill(skillId){
  if(!SKILL_NAMES[skillId])throw new TypeError("Unknown skill");
  const old=await progressStore.get(skillId);
  if(old?.status==="verified")return old;
  return progressStore.upsert({skillId,status:"started",completedExercises:old?.completedExercises||[],evidenceNotes:old?.evidenceNotes||"",updatedAt:new Date().toISOString()});
 }
 async function nextExercise(skillId){
  if(!SKILL_NAMES[skillId])throw new TypeError("Unknown skill");
  const p=await progressStore.get(skillId);if(!p||p.status==="candidate")return {skillId,requiresStart:true};
  const done=p.completedExercises||[],phase=PHASES.find(x=>!done.includes(skillId+":"+x.id));
  return phase?{skillId,exerciseId:skillId+":"+phase.id,...phase}: {skillId,complete:true,status:p.status};
 }
 async function completeExercise(input={}){
  const {skillId,exerciseId}=input;if(!SKILL_NAMES[skillId])throw new TypeError("Unknown skill");
  const current=await nextExercise(skillId);if(current.requiresStart)throw new Error("Start the skill before completing exercises");
  if(current.complete)throw new Error("Skill is already complete");
  if(exerciseId!==current.exerciseId)throw new Error("Exercises must be completed in curriculum order");
  const proof=proofCheck(input);if(!proof.verified)return {verified:false,issues:proof.issues,progress:await progressStore.get(skillId)};
  const old=await progressStore.get(skillId),completed=[...new Set([...(old.completedExercises||[]),exerciseId])];
  const verified=PHASES.every(p=>completed.includes(skillId+":"+p.id));
  const notes=[old.evidenceNotes||"",...proof.evidence].filter(Boolean).join("\n").slice(-2000);
  const record=await progressStore.upsert({skillId,status:verified?"verified":"practiced",completedExercises:completed,evidenceNotes:notes,updatedAt:new Date().toISOString()});
  return {verified:true,skillVerified:verified,progress:record,remaining:PHASES.filter(p=>!completed.includes(skillId+":"+p.id)).map(p=>p.id)};
 }
 async function dashboard(){
  const all=await progressStore.list(),byStatus={candidate:0,started:0,practiced:0,verified:0};
  for(const item of all)if(Object.hasOwn(byStatus,item.status))byStatus[item.status]++;
  return {skillsTracked:all.length,...byStatus,totalSkills:Object.keys(SKILL_NAMES).length,completionPercent:Math.round(byStatus.verified/Object.keys(SKILL_NAMES).length*100)};
 }
 return Object.freeze({plan,startSkill,nextExercise,completeExercise,dashboard});
}
const api={PHASES,SKILL_NAMES,TRACKS,proofCheck,createTrainingEngine};
if(typeof module!=="undefined"&&module.exports)module.exports=api;
if(root)root.NexusTrainingEngine=api;
})(typeof globalThis!=="undefined"?globalThis:this);
