/** NEXUS deterministic skill router. It selects local skill folders; it does not execute them. */
(function(root){ "use strict";
const ROUTES=[
 {id:"android-development",terms:["android app","android development","android","apk","gradle","manifest","activity","kotlin","java"]},
 {id:"android-debugging",terms:["crash","black screen","черный экран","чёрный экран","logcat","adb","debug android"]},
 {id:"apk-build-release",terms:["apk build","build apk","release apk","signing","подпис","сборк apk"]},
 {id:"web-offline",terms:["web","website","pwa","offline","html","css","javascript","веб","сайт","браузер"]},
 {id:"javascript-web",terms:["javascript","dom","browser","frontend","фронтенд"]},
 {id:"javascript-typescript",terms:["typescript","node.js","nodejs","async","javascript types"]},
 {id:"testing-and-repair",terms:["test","testing","bug","fix","repair","error","ошибка","исправ","тест","провер","debug"]},
 {id:"debugging-method",terms:["debugging","stack trace","trace","диагност","отлад"]},
 {id:"project-analysis",terms:["analyze","analysis","inspect","repository","repo","codebase","проект","анализ","репозитор","структур"]},
 {id:"game-development",terms:["game","gameplay","level","boss","puzzle","игра","уровень","босс","головолом","механик"]},
 {id:"ui-design",terms:["ui","ux","interface","design","layout","style","интерфейс","дизайн","экран","кноп"]},
 {id:"git-workflow",terms:["git","github","branch","commit","pull request","ветка","коммит"]},
 {id:"security-review",terms:["security","secure","auth","permission","secret","защит","безопас","уязвим","шифр"]},
 {id:"security-practice",terms:["threat model","least privilege","sandbox","path traversal","модель угроз","песочниц"]},
 {id:"database-design",terms:["database","sql","sqlite","db","база данных","хранилищ","миграц"]},
 {id:"api-integration",terms:["api","rest","http","endpoint","интеграц api","серверный запрос"]},
 {id:"python-development",terms:["python","pytest","pip","скрипт python"]},
 {id:"python-automation",terms:["automation","automate","автоматизац"]},
 {id:"algorithms",terms:["algorithm","complexity","performance","profiling","оптимизац","производительност","алгоритм"]},
 {id:"code-review",terms:["review","refactor","maintainability","ревью","рефактор"]},
 {id:"local-model-planning",terms:["local model","llm","prompt","gguf","llama","локальн модель","нейросет"]},
 {id:"model-runtime",terms:["inference","runtime","native bridge","jni","inference engine","движок модели"]},
 {id:"engineering-basics",terms:["architecture","design pattern","solid","архитектур","основы программ"]},
 {id:"task-execution",terms:["task execution","workflow","agent loop","выполнение задач"]},
 {id:"apk-build-release",terms:["android release","publish apk","подготовить релиз"]}
];
function route(task){const text=String(task||"").toLowerCase();const hits=ROUTES.map(r=>({id:r.id,score:r.terms.reduce((n,t)=>n+(text.includes(t)?1:0),0)})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score);return hits.length?hits.map(x=>x.id):["project-analysis","testing-and-repair"];}
function paths(task){return route(task).map(id=>"skills/"+id+"/SKILL.md");}
function plan(task){return {task:String(task||""),skills:route(task),steps:["inspect project and constraints","read routed skill files","outline safe changes","implement in small steps","run tests/build/lint if available","review diff and record verified lessons"],requiresApproval:["delete files","install dependencies","network access","publish/release","credential access"]};}
const api={ROUTES,route,paths,plan};if(typeof module!=="undefined"&&module.exports)module.exports=api;if(root)root.NexusSkillRouter=api;
})(typeof globalThis!=="undefined"?globalThis:this);