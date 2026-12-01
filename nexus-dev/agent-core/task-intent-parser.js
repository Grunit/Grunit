/** Deterministic intent hints for Russian/English coding requests; model can refine these. */
(function(root){"use strict";
const MAX_REQUEST=6000;
const patterns=[
 {type:"bugfix",re:/\b(исправ|почин|fix|bug|ошибк|не работает|сломал)\b/i},
 {type:"feature",re:/\b(добав|созда|сделай|реализ|implement|add|feature|build|разработ)\b/i},
 {type:"refactor",re:/\b(рефактор|перепиш|оптимиз|refactor|optimiz)\b/i},
 {type:"explain",re:/\b(объяс|расскаж|почему|что делает|explain|how does)\b/i},
 {type:"test",re:/\b(тест|провер|test|verify)\b/i}
];
function parseTaskIntent(request){
 if(typeof request!=="string")throw new TypeError("Request must be text");
 const text=request.trim();if(!text||text.length>MAX_REQUEST||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(text))throw new Error("Invalid request text");
 const matches=patterns.filter(p=>p.re.test(text)).map(p=>p.type);
 const type=matches[0]||"general";
 const language=/[а-яё]/i.test(text)?"ru":/[a-z]/i.test(text)?"en":"unknown";
 const tokens=text.match(/\b[A-Za-z_][A-Za-z0-9_.-]*\.(?:js|ts|jsx|tsx|kt|java|py|json|xml|gradle)\b/g)||[];
 const fileHints=[...new Set(tokens)].slice(0,20);
 const urgency=/\b(срочно|urgent|asap)\b/i.test(text);
 return Object.freeze({type,language,request:text,fileHints:Object.freeze(fileHints),urgency,signals:Object.freeze(matches)});
}
const api={MAX_REQUEST,parseTaskIntent};if(typeof module!=="undefined"&&module.exports)module.exports=api;if(root)root.NexusTaskIntent=api;
})(typeof globalThis!=="undefined"?globalThis:this);
