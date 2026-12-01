/** NEXUS deterministic skill router. It selects local skill folders; it does not execute them. */
(function(root){ "use strict";
const ROUTES=[
 {id:"android-debugging",terms:["android","apk","gradle","manifest","adb","crash","black screen","черный экран","чёрный экран","kotlin","java"]},
 {id:"web-offline",terms:["web","website","pwa","offline","html","css","javascript","веб","сайт","браузер"]},
 {id:"testing-and-repair",terms:["test","testing","bug","fix","repair","error","ошибка","исправ","тест","провер","debug"]},
 {id:"project-analysis",terms:["analyze","analysis","inspect","repository","repo","codebase","проект","анализ","репозитор","структур"]},
 {id:"game-development",terms:["game","gameplay","level","boss","puzzle","игра","уровень","босс","головолом","механик"]},
 {id:"ui-design",terms:["ui","ux","interface","design","layout","style","интерфейс","дизайн","экран","кноп"]},
 {id:"git-workflow",terms:["git","github","branch","commit","pull request","ветка","коммит"]},
 {id:"security-review",terms:["security","secure","auth","permission","secret","защит","безопас","уязвим","шифр"]},
 {id:"database",terms:["database","sql","sqlite","db","база данных","хранилищ","миграц"]},
 {id:"performance",terms:["performance","profiling","slow","memory leak","оптимизац","производительност","тормоз"]}
];
function route(task){const text=String(task||"").toLowerCase();const hits=ROUTES.map(r=>({id:r.id,score:r.terms.reduce((n,t)=>n+(text.includes(t)?1:0),0)})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score);return hits.length?hits.map(x=>x.id):["project-analysis","testing-and-repair"];}
function paths(task){return route(task).map(id=>"skills/"+id+"/SKILL.md");}
function plan(task){return {task:String(task||""),skills:route(task),steps:["inspect project and constraints","read routed skill files","outline safe changes","implement in small steps","run tests/build/lint if available","review diff and record verified lessons"],requiresApproval:["delete files","install dependencies","network access","publish/release","credential access"]};}
const api={ROUTES,route,paths,plan};if(typeof module!=="undefined"&&module.exports)module.exports=api;if(root)root.NexusSkillRouter=api;
})(typeof globalThis!=="undefined"?globalThis:this);