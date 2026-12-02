"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const cameraPath = path.resolve(__dirname, "../android/app/src/main/java/dev/nexus/agent/CameraActivity.java");
const camera = fs.readFileSync(cameraPath, "utf8");

test("camera actions remain disabled until CameraX successfully binds", () => {
  assert.match(camera, /captureButton = makeButton\("[^"]+"\);\s*captureButton\.setEnabled\(false\)/);
  assert.match(camera, /switchCameraButton = makeButton\("[^"]+"\);\s*switchCameraButton\.setEnabled\(false\)/);
  assert.match(camera, /flashButton = makeButton\("[^"]+"\);\s*flashButton\.setEnabled\(false\)/);
  assert.match(camera, /camera = cameraProvider\.bindToLifecycle\(this, cameraSelector, preview, imageCapture\);[\s\S]*?captureButton\.setEnabled\(true\)/);
});

test("camera controls are disabled while reconnecting and after startup failure", () => {
  const start = camera.indexOf("private void startCamera()");
  const end = camera.indexOf("private void toggleTorch()", start);
  assert.ok(start >= 0 && end > start);
  const handler = camera.slice(start, end);
  assert.match(handler, /statusView\.setText\("Подключение камеры…"[\s\S]*?captureButton\.setEnabled\(false\)/);
  assert.match(handler, /catch \(Exception error\)[\s\S]*?captureButton\.setEnabled\(false\)/);
  assert.match(handler, /switchCameraButton\.setEnabled\(false\)/);
  assert.match(handler, /flashButton\.setEnabled\(false\)/);
});

test("flash action is enabled only when the active camera has a flash unit", () => {
  assert.match(camera, /flashButton\.setEnabled\(camera\.getCameraInfo\(\)\.hasFlashUnit\(\)\)/);
  assert.match(camera, /if \(camera == null \|\| !camera\.getCameraInfo\(\)\.hasFlashUnit\(\)\)/);
});

test("camera controls stay disabled when runtime permission is denied", () => {
  const start = camera.indexOf("public void onRequestPermissionsResult");
  const end = camera.indexOf("protected void onDestroy()", start);
  const handler = camera.slice(start, end);
  assert.match(handler, /permissionButton\.setVisibility\(View\.VISIBLE\)/);
  assert.match(handler, /captureButton\.setEnabled\(false\)/);
  assert.match(handler, /switchCameraButton\.setEnabled\(false\)/);
  assert.match(handler, /flashButton\.setEnabled\(false\)/);
});
