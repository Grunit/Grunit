"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const mainPath = path.resolve(__dirname, "../android/app/src/main/java/dev/nexus/agent/MainActivity.java");
const main = fs.readFileSync(mainPath, "utf8");
const htmlPath = path.resolve(__dirname, "../android/app/src/main/assets/index.html");
const html = fs.readFileSync(htmlPath, "utf8");

test("camera photo decode and JPEG compression run on a dedicated worker", () => {
  assert.match(main, /imageProcessingExecutor = new ThreadPoolExecutor\([\s\S]*?new ArrayBlockingQueue<>\(1\)/);
  const start = main.indexOf('if (requestCode == CAMERA_REQUEST)');
  const end = main.indexOf('if (requestCode == MMPROJ_PICKER_REQUEST)', start);
  assert.ok(start >= 0 && end > start);
  const handler = main.slice(start, end);
  assert.match(handler, /imageProcessingExecutor\.execute\(\(\) ->/);
  assert.match(handler, /compressCameraPhoto\(photo\)/);
  assert.match(handler, /RejectedExecutionException/);
});

test("temporary camera photo is deleted after worker processing", () => {
  const start = main.indexOf('if (requestCode == CAMERA_REQUEST)');
  const end = main.indexOf('if (requestCode == MMPROJ_PICKER_REQUEST)', start);
  const handler = main.slice(start, end);
  assert.match(handler, /finally\s*\{\s*if \(photo != null && photo\.exists\(\)\) photo\.delete\(\);\s*\}/);
});

test("camera processing worker is stopped when the Android activity is destroyed", () => {
  const start = main.indexOf("protected void onDestroy()");
  assert.ok(start >= 0);
  const destroy = main.slice(start);
  assert.match(destroy, /imageProcessingExecutor\.shutdownNow\(\)/);
});

test("photo is safely removed when the processing executor rejects a queued result", () => {
  const start = main.indexOf('if (requestCode == CAMERA_REQUEST)');
  const end = main.indexOf('if (requestCode == MMPROJ_PICKER_REQUEST)', start);
  const handler = main.slice(start, end);
  assert.match(handler, /catch \(java\.util\.concurrent\.RejectedExecutionException error\)\s*\{\s*deleteCameraPhotoIfOwned\(photoPath\)/);
  assert.match(main, /private void deleteCameraPhotoIfOwned\(String photoPath\)/);
  assert.match(main, /isDirectChildOf\(photo, pictures\).*isDirectChildOf\(photo, cache\)/);
  assert.match(main, /canonicalOwned && photo\.isFile\(\)/);
});

test("Vision analysis reports a stopped inference executor instead of leaking rejection", () => {
  const start = main.indexOf('public void analyzeImage(String dataUrl, String prompt)');
  const end = main.indexOf('public void generateProposal(', start);
  assert.ok(start >= 0 && end > start);
  const method = main.slice(start, end);
  assert.match(method, /try\s*\{\s*inferenceExecutor\.execute\(\(\) ->/);
  assert.match(method, /catch \(java\.util\.concurrent\.RejectedExecutionException error\)/);
  assert.match(method, /Обработчик анализа изображения уже остановлен/);
});

test("native model release does not block Android main-thread activity teardown", () => {
  const start = main.indexOf("protected void onDestroy()");
  assert.ok(start >= 0);
  const destroy = main.slice(start);
  assert.match(destroy, /inferenceExecutor\.shutdownNow\(\)/);
  assert.match(destroy, /new Thread\(\(\) -> \{[\s\S]*?nativeReleaseModel\(\)/);
  assert.match(destroy, /releaseThread\.setDaemon\(true\)/);
  assert.ok(destroy.indexOf("webView.destroy()") < destroy.indexOf("nativeReleaseModel()"));
  assert.doesNotMatch(destroy, /if \(nativeLoaded\) nativeReleaseModel\(\)/);
});

test("mmproj picker reports executor shutdown instead of throwing during activity teardown", () => {
  const start = main.indexOf('if (requestCode == MMPROJ_PICKER_REQUEST)');
  const end = main.indexOf('if (requestCode == WORKSPACE_PICKER_REQUEST)', start);
  assert.ok(start >= 0 && end > start);
  const branch = main.slice(start, end);
  assert.match(branch, /try\s*\{\s*inferenceExecutor\.execute\(\(\) -> handleMmprojResult/);
  assert.match(branch, /catch \(java\.util\.concurrent\.RejectedExecutionException error\)/);
  assert.match(branch, /Обработчик моделей уже остановлен/);
});

test("WebView callbacks capture a stable instance and ignore activity teardown", () => {
  assert.match(main, /private volatile WebView webView;/);
  const start = main.indexOf("private void postWebViewJavascript(String javascript)");
  const end = main.indexOf("private void publishInferenceStatus", start);
  assert.ok(start >= 0 && end > start);
  const helper = main.slice(start, end);
  assert.match(helper, /WebView target = webView/);
  assert.match(helper, /if \(webView != target\) return/);
  assert.match(helper, /target\.evaluateJavascript\(javascript, null\)/);
  assert.match(helper, /catch \(IllegalStateException ignored\)/);
  assert.match(main, /postWebViewJavascript\("window\.onNexusCameraResult/);
  assert.match(main, /postWebViewJavascript\("window\.onNexusMmprojStatus/);
  assert.match(main, /postWebViewJavascript\("window\.onNexusVisionResult/);
});

test("Android inference task submissions fail closed after executor shutdown", () => {
  const helperStart = main.indexOf("private boolean enqueueInference(Runnable task)");
  const helperEnd = main.indexOf("private void postWebViewJavascript", helperStart);
  assert.ok(helperStart >= 0 && helperEnd > helperStart);
  const helper = main.slice(helperStart, helperEnd);
  assert.match(helper, /inferenceExecutor\.execute\(task\)/);
  assert.match(helper, /catch \(java\.util\.concurrent\.RejectedExecutionException error\)/);
  assert.match(helper, /return false/);
  assert.match(main, /if \(!enqueueInference\(\(\) -> downloadDefaultModelFile\(modelId\)\)\)/);
  assert.match(main, /modelDownloadInProgress = false;[\s\S]*?Загрузчик уже остановлен/);
  assert.match(main, /if \(!enqueueInference\(\(\) -> \{/);
  assert.match(main, /nativeGenerate\\(prompt, chooseAutoOutputTokens\\(prompt\\), new GenerationCallback\\(\\)/);
  assert.match(main, /Обработчик задач уже остановлен/);
  assert.match(main, /private interface GenerationCallback[\s\S]*?void onChunk\(String chunk\)/);
  assert.match(main, /publishGeneratedChunk\(String chunk\)/);
  assert.match(main, /onChunk\(String chunk\)\s*\{\s*publishGeneratedChunk\(chunk\);\s*\}/);
  assert.match(html, /window\.onNexusGenerationChunk=function\(chunk\)/);
  assert.match(main, /if \(!enqueueInference\(\(\) -> \{[\s\S]*?scanWorkspaceFiles\(\)/);
  assert.match(main, /if \(!enqueueInference\(\(\) -> \{[\s\S]*?applyWorkspaceUpdatesInternal\(payload\)/);
});

test("Android background queues have fixed capacity and reject overflow", () => {
  assert.match(main, /new ThreadPoolExecutor\(\s*1, 1, 0L, TimeUnit\.MILLISECONDS, new ArrayBlockingQueue<>\(8\)/);
  assert.match(main, /new ThreadPoolExecutor\(\s*1, 1, 0L, TimeUnit\.MILLISECONDS, new ArrayBlockingQueue<>\(1\)/);
  assert.match(main, /new ThreadPoolExecutor\.AbortPolicy\(\)/);
  assert.match(main, /catch \(java\.util\.concurrent\.RejectedExecutionException error\)/);
});

test("model download progress uses guarded WebView publisher during teardown", () => {
  const start = main.indexOf("private void publishModelDownloadStatus");
  const end = main.indexOf("private JSONObject workspaceStatus", start);
  assert.ok(start >= 0 && end > start);
  const publisher = main.slice(start, end);
  assert.match(publisher, /postWebViewJavascript\("window\.onNexusModelDownloadStatus/);
  assert.doesNotMatch(publisher, /webView\.post\(/);
  assert.doesNotMatch(publisher, /webView\.evaluateJavascript\(/);
});

test("Android model downloads support cancellation and preserve partial files for resume", () => {
  assert.match(main, /private volatile boolean modelDownloadCancelled = false/);
  assert.match(main, /private volatile HttpURLConnection activeModelDownloadConnection/);
  assert.match(main, /public void cancelModelDownload\(\)/);
  assert.match(main, /modelDownloadCancelled = true;[\s\S]*?activeModelDownloadConnection;[\s\S]*?connection\.disconnect\(\)/);
  assert.match(main, /activeModelDownloadConnection = connection/);
  assert.match(main, /while \(\(count = input\.read\(buffer\)\) != -1\) \{\s*if \(modelDownloadCancelled \|\| Thread\.currentThread\(\)\.isInterrupted\(\)\)/);
  assert.match(main, /Загрузка приостановлена[\s\S]*?savedBytes/);
  assert.doesNotMatch(main, /if \(partial != null && partial\.exists\(\)\) partial\.delete\(\)/);
  assert.match(main, /activeModelDownloadConnection = null;[\s\S]*?modelDownloadInProgress = false/);
});

test("Android model download cancel control is connected to native bridge", () => {
  assert.match(html, /id="cancelModelDownload"/);
  assert.match(main, /public void cancelModelDownload\(\)/);
  assert.match(html, /s\.state==='cancelled'/);
  assert.match(html, /cancel\.disabled=!\['checking','connecting','downloading'\]\.includes\(s\.state\)/);
});

test("downloaded model metadata records the selected variant and checksum", () => {
  const start = main.indexOf("private void downloadDefaultModelFile");
  const end = main.indexOf("private String formatBytes", start);
  assert.ok(start >= 0 && end > start);
  const download = main.slice(start, end);
  assert.match(download, /\.putString\("name", modelFileName\)/);
  assert.doesNotMatch(download, /\.putString\("name", DEFAULT_MODEL_FILE\)/);
  assert.match(download, /Файл превышает безопасный лимит 10 ГБ/);
  assert.match(download, /String existingHash = sha256File\(target\)/);
  assert.match(download, /\.putString\("sha256", existingHash\)/);
  assert.match(download, /\.putString\("sha256", hash\.toString\(\)\)/);
  assert.match(main, /private String sha256File\(File file\)/);
  assert.match(main, /digest\.update\(buffer, 0, count\)/);
});

test("Android model replacement preserves the previous valid file until the new file is installed", () => {
  const start = main.indexOf("private void downloadDefaultModelFile");
  const end = main.indexOf("private String formatBytes", start);
  assert.ok(start >= 0 && end > start);
  const download = main.slice(start, end);
  assert.match(download, /File backup = new File\(modelDirectory, modelFileName \+ "\.bak"\)/);
  assert.match(download, /target\.renameTo\(backup\)/);
  assert.match(download, /if \(!partial\.renameTo\(target\)\) \{[\s\S]*?backup\.renameTo\(target\)/);
  assert.match(download, /if \(hadPreviousModel\) backup\.delete\(\)/);
});

test("Android model startup recovers a backup after an interrupted atomic replacement", () => {
  const start = main.indexOf("private void downloadDefaultModelFile");
  const end = main.indexOf("private String formatBytes", start);
  const download = main.slice(start, end);
  assert.match(download, /File backup = new File\(modelDirectory, modelFileName \+ "\.bak"\)/);
  assert.match(download, /if \(!target\.exists\(\) && backup\.exists\(\)\) \{[\s\S]*?isValidGgufModelFile\(backup\)[\s\S]*?backup\.renameTo\(target\)/);
  assert.match(download, /if \(target\.exists\(\)\) \{[\s\S]*?isValidGgufModelFile\(target\)/);
  assert.match(download, /isValidGgufModelFile\(backup\)[\s\S]*?backup\.renameTo\(target\)/);
  assert.match(main, /private boolean isValidGgufModelFile\(File file\)[\s\S]*?file\.length\(\) < MIN_MODEL_BYTES[\s\S]*?file\.length\(\) > MAX_MODEL_BYTES[\s\S]*?header\[0\] == 'G'[\s\S]*?version >= 2 && version <= 3/);
  assert.match(download, /Существующий файл модели повреждён и не удаляется/);
});

test("Android model cancellation and installation are serialized", () => {
  assert.match(main, /private final Object modelDownloadLock = new Object\(\)/);
  assert.match(main, /cancelling = modelDownloadInProgress && !modelDownloadCommitted/);
  assert.match(main, /synchronized \(modelDownloadLock\) \{[\s\S]*?if \(modelDownloadCancelled \|\| Thread\.currentThread\(\)\.isInterrupted\(\)\)[\s\S]*?partial\.renameTo\(target\)[\s\S]*?modelDownloadCommitted = true/);
  assert.match(main, /if \(activeModelDownloadConnection == connection\) activeModelDownloadConnection = null;[\s\S]*?modelDownloadInProgress = false;[\s\S]*?modelDownloadCommitted = false/);
});
