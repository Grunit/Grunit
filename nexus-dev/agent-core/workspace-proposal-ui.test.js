const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const html=fs.readFileSync(path.resolve(__dirname,"../android/app/src/main/assets/index.html"),"utf8");

test("workspace proposal preview is rejected without a current scanned snapshot",()=>{
 assert.match(html,/if\(!workspaceSnapshot\|\|!Array\.isArray\(workspaceSnapshot\.files\)\|\|!workspaceSnapshot\.files\.length\)/);
 assert.match(html,/Предложение устарело: сначала повторно просканируй рабочую папку/);
});

test("task edits invalidate a proposal before it can be approved",()=>{
 assert.match(html,/document\.querySelector\('#taskInput'\)\.addEventListener\('input',\(\)=>invalidateWorkspaceProposal/);
 assert.match(html,/Задача изменилась\. Создай новое предложение/);
});

test("rescanning and changing the selected folder invalidate old approvals",()=>{
 assert.match(html,/Сканирование обновляет снимок\. Старое предложение больше нельзя применить/);
 assert.match(html,/Рабочая папка меняется\. После выбора просканируй её заново/);
});

test("successful apply invalidates the reviewed snapshot and asks for a fresh scan",()=>{
 assert.match(html,/Изменения применены\. Сканируй проект заново перед следующей задачей/);
});
