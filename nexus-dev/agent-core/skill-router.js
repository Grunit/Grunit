/** NEXUS deterministic skill router. It selects local skill folders; it does not execute them. */
(function(root){ "use strict";
const ROUTES=[
 {id:"android-debugging",terms:["android","apk","gradle","manifest","adb","crash","black screen","черный экран","чёрный экран"]},
 {id:"web-offline",terms:["web","website","pwa","offline","html","css","javascript","веб","сайт"]},
 {id:"testing-and-repair",terms:["test","testing","bug","fix","repair","error","ошибка","исправ","тест"]},
 {id:"project-analysis",terms:["analyze","analysis","inspect","repository","repo","codebase","проект","анализ","репозитор"]},
 {id:"game-development",terms:["game","gameplay","level","boss","puzzle","игра","уровень","босс","головолом"]},
 {id:"ui-design",terms:["ui","ux","interface","design","layout","style","интерфейс","дизайн"]},
 {id:"git-workflow",terms:["git","github","branch","commit","pull request","ветка","коммит"]},
 {id:"security-review",terms:["security","secure","auth","permission","secret","защит","безопас"]}
];
function route(task){const text=String(task||"").toLowerCase();const hits=ROUTES.map(r=>({id:r.id,score:r.terms.reduce((n,t)=>n+(text.includes(t)?1:0),0)})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score);return hits.length?hits.map(x=>x.id):["project-analysis","testing-and-repair"];}
function paths(task){return route(task).map(id=>"skills/"+id+"/SKILL.md");}
const api={ROUTES,route,paths};if(typeof module!=="undefined"&&module.exports)module.exports=api;if(root)root.NexusSkillRouter=api;
})(typeof globalThis!=="undefined"?globalThis:this);
