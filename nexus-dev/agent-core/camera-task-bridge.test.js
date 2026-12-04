const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const root=path.resolve(__dirname,"..");
const androidUi=fs.readFileSync(path.join(root,"android/app/src/main/assets/index.html"),"utf8");
const desktopMain=fs.readFileSync(path.join(root,"windows/main.cjs"),"utf8");

test("Android vision result exposes an explicit create-task action only after success",()=>{
  assert.match(androidUi,/id="createTaskFromVision"[^>]*hidden/);
  assert.ok(androidUi.includes("createTask.hidden=!(result&&result.ok&&String(result.text||'').trim())"));
  assert.match(androidUi,/store\.add\(title,'Результат локального vision-анализа:/);
  assert.match(androidUi,/logLine\('Создана задача '\+task\.id\+' по результату анализа камеры'\)/);
});

test("a newly selected image clears the previous vision-to-task action",()=>{
  assert.match(androidUi,/onNexusCameraResult=function\(result\)[\s\S]{0,500}createTask\.hidden=true/);
});

test("Windows removes the shared Android camera panel and its heading",()=>{
  assert.match(desktopMain,/document\.getElementById\("cameraPanel"\)/);
  assert.match(desktopMain,/cameraPanel\.remove\(\)/);
  assert.match(desktopMain,/cameraHeading\.remove\(\)/);
  assert.match(desktopMain,/setPermissionRequestHandler\([\s\S]{0,100}callback\(false\)/);
});

test("Android camera is a dedicated bottom navigation view",()=>{
  assert.match(androidUi,/data-nav-target="camera" aria-label="Камера">◉ <span>Камера<\/span>/);
  assert.match(androidUi,/cameraView\.id='cameraView'/);
  assert.match(androidUi,/cameraView\.hidden=false/);
  assert.match(androidUi,/hiddenMainChildren\.forEach\(el=>el\.hidden=true\)/);
  assert.match(androidUi,/title\.textContent='Камера и визуальный ввод'/);
});

test("Windows removes the Android-only Camera tab and view",()=>{
  assert.match(desktopMain,/cameraView\) cameraView\.remove\(\)/);
  assert.match(desktopMain,/data-nav-target="camera"\"]\)\?\.remove\(\)/);
});
