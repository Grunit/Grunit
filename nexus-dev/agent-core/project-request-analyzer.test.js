import test from "node:test";
import assert from "node:assert/strict";
import { analyzeProjectRequest } from "./project-request-analyzer.js";

test("detects Android and APK requests",()=>{
 const result=analyzeProjectRequest("Создай Android приложение для учёта задач и APK",{projectName:"Task App"});
 assert.equal(result.templateId,"android-kotlin-basic");
 assert.equal(result.projectName,"Task App");
 assert.equal(result.screenTitle,"Workspace");
 assert.equal(result.detected.android,true);
 assert.equal(result.networkAllowed,false);
});
test("detects web and shopping intent",()=>{
 const result=analyzeProjectRequest("Сделай веб приложение магазина с базой данных и API");
 assert.equal(result.templateId,"web-vanilla");
 assert.equal(result.screenTitle,"Shopping");
 assert.equal(result.tableName,"products");
 assert.equal(result.detected.database,true);
 assert.equal(result.detected.api,true);
});
test("uses conservative offline defaults for ambiguous requests",()=>{
 const result=analyzeProjectRequest("Создай приложение");
 assert.equal(result.templateId,"web-vanilla");
 assert.equal(result.includeDatabase,true);
 assert.equal(result.includeApi,true);
 assert.equal(result.confidence,"low");
 assert.equal(result.requiresReview,true);
});
test("understands common typos in a plain Android project request",()=>{
 const result=analyzeProjectRequest("Ну зделай пж приложение для андройда");
 assert.equal(result.templateId,"android-kotlin-basic");
 assert.equal(result.detected.android,true);
 assert.equal(result.language.normalized,"сделай приложение для андроида");
});
test("rejects empty, oversized and unsafe project requests",()=>{
 assert.throws(()=>analyzeProjectRequest(""));
 assert.throws(()=>analyzeProjectRequest("x".repeat(4001)));
 assert.throws(()=>analyzeProjectRequest("Создай приложение",{projectName:"../bad"}));
});


test("passes project-scoped correction examples into request analysis",()=>{
 const feedbackMemory={search:(query,options)=>[{request:"хочу приложение",correction:"Android приложение",score:0.7,projectId:options.projectId}]};
 const result=analyzeProjectRequest("Хочу приложение для андроида",{feedbackMemory,projectId:"demo"});
 assert.equal(result.language.learnedExamples.length,1);
 assert.equal(result.language.learnedExamples[0].correction,"Android приложение");
});
