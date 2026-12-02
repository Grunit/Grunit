(function(root){
"use strict";
const RULES=[
{id:"sdk-not-found",pattern:/SDK location not found|ANDROID_HOME.*not set|SDK directory .* does not exist/i,title:"Не найден Android SDK",diagnosis:"Gradle не видит установленный Android SDK.",action:"Проверить ANDROID_HOME/ANDROID_SDK_ROOT и local.properties.",retryable:true},
{id:"dependency-resolution",pattern:/Could not resolve .*|Could not find .* required by|Failed to resolve:|Could not GET .* (?:status code|timed out)/i,title:"Не разрешилась зависимость",diagnosis:"Gradle не смог получить зависимость или артефакт.",action:"Проверить координаты зависимости, репозитории и сеть. Версии автоматически не менять.",retryable:true},
{id:"compile-symbol",pattern:/cannot find symbol|Unresolved reference:|symbol:\\s+(?:class|method|variable)/i,title:"Ошибка символа или импорта",diagnosis:"Код ссылается на неизвестный класс, метод или переменную.",action:"Проверить файл и строку, импорт, имя и доступность API.",retryable:true},
{id:"manifest-merge",pattern:/Manifest merger failed|uses-sdk:minSdkVersion .* cannot be smaller|Attribute .* is also present/i,title:"Конфликт AndroidManifest",diagnosis:"Манифесты приложения и библиотек несовместимы.",action:"Сравнить конфликтующие атрибуты и предложить точечное изменение.",retryable:true},
{id:"resource-link",pattern:/Android resource linking failed|AAPT: error|resource .* not found|error: resource .* not found/i,title:"Ошибка ресурсов Android",diagnosis:"Не найден ресурс или некорректен XML.",action:"Проверить имя, регистр, XML и ссылку на ресурс.",retryable:true},
{id:"duplicate-class",pattern:/Duplicate class .* found in modules|Program type already present/i,title:"Дублирующийся класс",diagnosis:"Несколько зависимостей содержат один класс.",action:"Построить дерево зависимостей; исключение модуля требует подтверждения.",retryable:false},
{id:"out-of-memory",pattern:/Java heap space|GC overhead limit exceeded|OutOfMemoryError/i,title:"Недостаточно памяти",diagnosis:"Gradle исчерпал доступную память.",action:"Проверить gradle.properties и лимиты памяти исполнителя.",retryable:true}
];
function analyze(log,attempt){
const value=String(log||"").replace(/\\u001b\\[[0-9;]*m/g,"").slice(-100000);
const n=Number.isInteger(attempt)&&attempt>=0?attempt:0;
const rule=RULES.find(x=>x.pattern.test(value));
if(!rule)return {kind:"unknown",title:"Причина не распознана",diagnosis:"Нет безопасного совпадения с типовыми ошибками.",action:"Передать журнал на ручную диагностику.",retryAllowed:false,requiresApproval:true,changesFiles:false};
return {kind:rule.id,title:rule.title,diagnosis:rule.diagnosis,action:rule.action,retryAllowed:rule.retryable&&n<2,requiresApproval:true,changesFiles:false,retriesRemaining:Math.max(0,2-n)};
}
function init(){
const panel=root.document&&root.document.getElementById("buildRepairPanel");
if(!panel)return;
const input=panel.querySelector("#buildRepairLog"),out=panel.querySelector("#buildRepairResult");
panel.querySelector("#analyzeBuildFailure").addEventListener("click",function(){
const result=analyze(input.value,0);
out.replaceChildren();
const heading=root.document.createElement("b");heading.textContent=result.title;out.appendChild(heading);
const body=root.document.createElement("p");body.textContent=result.diagnosis;out.appendChild(body);
const action=root.document.createElement("p");action.textContent="Рекомендация: "+result.action;out.appendChild(action);
const status=root.document.createElement("p");status.textContent=result.retryAllowed?"Допустима повторная попытка после проверки.":"Автоматический повтор не предлагается.";out.appendChild(status);
const safety=root.document.createElement("p");safety.textContent="Безопасность: файлы не изменены; подтверждение пользователя обязательно.";out.appendChild(safety);
});
panel.querySelector("#clearBuildFailure").addEventListener("click",function(){input.value="";out.textContent="Ожидается журнал ошибки. Все предлагаемые изменения требуют подтверждения.";});
}
const api=Object.freeze({analyze});
if(typeof module!=="undefined"&&module.exports)module.exports=api;
if(root){root.NexusBuildRepairAdvisorUI=api;if(root.document){if(root.document.readyState==="loading")root.document.addEventListener("DOMContentLoaded",init,{once:true});else init();}}
})(typeof window!=="undefined"?window:null);
