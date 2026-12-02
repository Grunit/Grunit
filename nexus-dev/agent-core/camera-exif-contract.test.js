import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const root = new URL("../android/app/", import.meta.url);
const gradle = readFileSync(new URL("build.gradle", root), "utf8");
const activity = readFileSync(new URL("src/main/java/dev/nexus/agent/MainActivity.java", root), "utf8");
const cameraActivity = readFileSync(new URL("src/main/java/dev/nexus/agent/CameraActivity.java", root), "utf8");

test("camera processing reads EXIF rotation before decoding output JPEG", () => {
  assert.match(gradle, /androidx\.exifinterface:exifinterface:1\.3\.7/);
  assert.match(activity, /new ExifInterface\(photo\.getAbsolutePath\(\)\)\.getRotationDegrees\(\)/);
  assert.match(activity, /rotation\.postRotate\(rotationDegrees\)/);
});

test("rotated bitmap is compressed and all bitmap allocations are released", () => {
  assert.match(activity, /orientedBitmap\.compress\(Bitmap\.CompressFormat\.JPEG/);
  assert.match(activity, /if \(orientedBitmap != bitmap\) orientedBitmap\.recycle\(\)/);
  assert.match(activity, /bitmap\.recycle\(\)/);
});

test("camera JPEG size remains bounded for native image inference", () => {
  assert.match(activity, /final int maxBytes = 1800 \* 1024/);
  assert.match(activity, /for \(int attempt = 0; attempt < 6; attempt\+\+\)/);
});
test("camera captures use collision-resistant filenames", () => {
  assert.match(cameraActivity, /"NEXUS_" \+ stamp \+ "_" \+ System\.currentTimeMillis\(\) \+ "\.jpg"/);
});


test("camera ignores repeated capture taps while a photo is being saved", () => {
  assert.match(cameraActivity, /if \(captureInProgress\)\s*\{[\s\S]*?Снимок уже сохраняется/);
  assert.match(cameraActivity, /captureInProgress = true;\s*imageCapture\.takePicture/);
  assert.match(cameraActivity, /captureInProgress = false;\s*statusView\.setText\("Ошибка съёмки:/);
});

test("camera ignores stale async startup and capture callbacks after activity teardown", () => {
  assert.match(cameraActivity, /final int generation = \+\+cameraStartGeneration/);
  assert.match(cameraActivity, /generation != cameraStartGeneration/);
  assert.match(cameraActivity, /activityDestroyed \|\| isFinishing\(\) \|\| isDestroyed\(\)/);
  assert.match(cameraActivity, /activityDestroyed = true;\s*cameraStartGeneration\+\+/);
});

test("camera deletes partial photos after capture failure and photos returned after teardown", () => {
  assert.match(cameraActivity, /if \(activityDestroyed \|\| isFinishing\(\) \|\| isDestroyed\(\)\) \{\s*photo\.delete\(\);\s*return;/);
  assert.match(cameraActivity, /onError\(ImageCaptureException error\)[\s\S]*?photo\.delete\(\);/);
});

test("camera permission denial offers retry and a route to Android app settings", () => {
  assert.match(cameraActivity, /permissionButton = makeButton\("Повторить запрос доступа к камере"\)/);
  assert.match(cameraActivity, /requestCameraPermissionOrOpenSettings\(\)/);
  assert.match(cameraActivity, /shouldShowRequestPermissionRationale\(Manifest\.permission\.CAMERA\)/);
  assert.match(cameraActivity, /Settings\.ACTION_APPLICATION_DETAILS_SETTINGS/);
  assert.match(cameraActivity, /permissionButton\.setVisibility\(View\.VISIBLE\)/);
  assert.match(cameraActivity, /Повторить запрос доступа|Открыть настройки приложения/);
});

test("camera reconnects automatically after permission is granted in app settings", () => {
  assert.match(cameraActivity, /waitingForPermissionSettings = true;\s*startActivity\(settings\)/);
  assert.match(cameraActivity, /protected void onResume\(\)[\s\S]*?waitingForPermissionSettings\)[\s\S]*?checkSelfPermission\(this, Manifest\.permission\.CAMERA\)[\s\S]*?startCamera\(\)/);
});
