const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const java = fs.readFileSync(path.join(root, "android/app/src/main/java/dev/nexus/agent/MainActivity.java"), "utf8");
const native = fs.readFileSync(path.join(root, "android/app/src/main/cpp/native_bridge.cpp"), "utf8");
const cmake = fs.readFileSync(path.join(root, "android/app/src/main/cpp/CMakeLists.txt"), "utf8");
const html = fs.readFileSync(path.join(root, "android/app/src/main/assets/index.html"), "utf8");

test("vision projector is initialized against the loaded text model and freed first", () => {
  assert.match(native, /mtmd_init_from_file\(projector_path, g_model, mtmd_params\)/);
  assert.match(native, /mtmd_support_vision\(g_mtmd\)/);
  assert.ok(native.indexOf("if (g_mtmd) { mtmd_free") < native.indexOf("if (g_context) { llama_free"));
  assert.match(java, /nativeLoadModel\\(descriptor\\.getFd\\(\\), getApplicationInfo\\(\\)\\.nativeLibraryDir, chooseAutoContextSize\\(\\), mmprojPath\\)/);
});

test("vision readiness is session-scoped and camera analysis stays disabled until a compatible projector is loaded", () => {
  assert.match(java, /private volatile boolean visionReadyInMemory = false/);
  assert.match(java, /prefs\.getBoolean\("vision_ready", false\) && visionReadyInMemory/);
  assert.match(java, /visionReadyInMemory = loadStatus\.optBoolean\("ok", false\) && loadStatus\.optBoolean\("visionReady", false\)/);
  assert.match(java, /if \(!visionReadyInMemory\) \{/);
  assert.match(java, /private String loadNativeModel\(ParcelFileDescriptor descriptor\) throws Exception \{\s+visionReadyInMemory = false;/);
  assert.match(java, /visionReadyInMemory = loadStatus\.optBoolean\("ok", false\) && loadStatus\.optBoolean\("visionReady", false\)/);
  const destroyStart = java.indexOf("protected void onDestroy()");
  const destroy = java.slice(destroyStart);
  assert.ok(destroyStart >= 0, "Activity teardown must release native model state");
  assert.match(destroy, /visionReadyInMemory = false/);
  assert.match(destroy, /if \(nativeLoaded && !modelDownloadInProgress\) \{/);
  assert.match(destroy, /nativeReleaseModel\(\)/);
  assert.match(destroy, /new Thread\(\(\) -> \{/);
  assert.match(html, /window\.nexusVisionReady=Boolean\(s&&s\.inferenceReady\)/);
  assert.match(html, /analyze\.disabled=!window\.nexusVisionReady\|\|!currentCameraDataUrl/);
  assert.match(html, /analyze\.disabled=!window\.nexusVisionReady/);
});

test("image inference is bounded, uses mtmd and shares the serialized inference bridge", () => {
  assert.match(java, /imageBytes\.length > 1800 \* 1024/);
  assert.match(java, /private byte\[\] compressCameraPhoto\(File photo\) throws java\.io\.IOException/);
  assert.match(java, /final int\[\] qualities = \{82, 72, 62, 52\}/);
  assert.match(java, /for \(int attempt = 0; attempt < 6; attempt\+\+\)/);
  assert.match(java, /sampleSize \*= 2/);
  assert.match(java, /bytes\.length <= maxBytes/);
  assert.match(java, /inferenceExecutor\.execute\(\(\) -> \{/);
  assert.match(java, /nativeGenerateImage\(imageBytes, prompt\.trim\(\), 256\)/);
  assert.match(native, /std::lock_guard<std::mutex> lock\(g_mutex\)/);
  assert.match(native, /mtmd_helper_bitmap_init_from_buf/);
  assert.match(native, /mtmd_tokenize\(g_mtmd/);
  assert.match(native, /mtmd_helper_eval_chunks\(/);
  assert.match(native, /bool decode_failed = false/);
  assert.match(native, /Ошибка декодирования ответа vision-модели/);
  assert.match(native, /mtmd_helper_video_free/);
  assert.match(native, /mtmd_input_chunks_free/);
  assert.match(cmake, /LLAMA_BUILD_MTMD ON/);
  assert.match(cmake, /tools\/mtmd/);
  assert.match(html, /NexusAndroid\.analyzeImage\(currentCameraDataUrl/);
  assert.match(html, /textarea id="cameraPrompt" class="input" rows="2" maxlength="10000"/);
  assert.match(html, /new Blob\(\[prompt\]\)\.size>10000/);
  assert.match(html, /window\.onNexusVisionResult/);
  assert.match(html, /function clearCameraImage\(message\)/);
  assert.match(html, /currentCameraDataUrl=null/);
  assert.match(html, /preview\.removeAttribute\('src'\)/);
  assert.match(html, /wrap\.style\.display='none'/);
  assert.match(html, /clearCameraImage\('Не удалось подготовить фото:/);
  assert.match(html, /async function compressCameraFile\(file\)/);
  assert.match(html, /canvas\.toBlob\(resolve,'image\/jpeg',quality\)/);
  assert.match(html, /scale\*=0\.82/);
  assert.match(html, /blob\.size<=limit/);
  assert.match(html, /window\.onNexusCameraResult\(\{dataUrl,error:null\}\)/);
});
