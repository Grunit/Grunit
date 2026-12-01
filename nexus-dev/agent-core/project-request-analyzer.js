const MAX_TASK_LENGTH=4000;
function has(text,pattern){return pattern.test(text);}
function safeProjectName(value){
 const name=String(value||"").trim();
 if(!name||name.length>60||/[<>/\\\\\u0000-\u001f]/.test(name))throw new TypeError("Invalid project name");
 return name;
}
export function analyzeProjectRequest(task,{projectName}={}){
 const text=String(task||"").trim();
 if(!text||text.length>MAX_TASK_LENGTH)throw new RangeError("Project request must contain 1 to "+MAX_TASK_LENGTH+" characters");
 const lower=text.toLowerCase();
 const android=has(lower,/(?:\\b(?:android|apk|kotlin)\\b|мобильн|андроид|апк)/);
 const web=has(lower,/(?:\\b(?:web|website|ios)\\b|сайт|веб|браузер|айфон)/);
 const templateId=android?"android-kotlin-basic":"web-vanilla";
 const wantsDatabase=has(lower,/(?:\\b(?:database|sqlite|sql|storage)\\b|хранени|база данных|бд)/);
 const wantsApi=has(lower,/(?:\\b(?:api|backend|server)\\b|сервер|бэкенд|интеграц|сервис)/);
 const name=projectName?safeProjectName(projectName):"New Project";
  const screenTitle=has(lower,/(?:\\b(?:shop|store)\\b|покуп|магазин)/)?"Shopping":has(lower,/(?:\\b(?:task|todo)\\b|задач|планиров)/)?"Workspace":"Home";
 const screenId=screenTitle.toLowerCase();
 const reasons=[
  android?"Android terms detected; selected Kotlin Android starter.":"No Android-specific terms; selected offline web starter.",
  wantsDatabase?"Data persistence terms detected; database layer included.":"Database layer included as a useful default scaffold.",
  wantsApi?"API/backend terms detected; API adapter included.":"API adapter included as a useful default scaffold."
 ];
 return Object.freeze({
  projectName:name,templateId,screenId,screenTitle,
  includeDatabase:true,includeApi:true,
  tableName:screenTitle==="Shopping"?"products":screenTitle==="Workspace"?"tasks":"records",
  resourceName:screenTitle==="Shopping"?"products":screenTitle==="Workspace"?"tasks":"records",
  confidence:android||web?"medium":"low",
  reasons:Object.freeze(reasons),
  detected:{android,web,database:wantsDatabase,api:wantsApi},
  requiresReview:true,networkAllowed:false
 });
}
export {MAX_TASK_LENGTH};
