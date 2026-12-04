const assert = require("node:assert/strict");
const test = require("node:test");
const { generateAndroidProject, parseAiProjectProposal, cleanPackageName } = require("./android-project-generator");

test("generates a bounded Android Java scaffold without writing files", () => {
  const result = generateAndroidProject({ appName: "Мой проект", packageName: "com.example.myapp" });
  assert.equal(result.kind, "android-java");
  assert.equal(result.fileCount, 7);
  assert.equal(result.requiresApproval, true);
  assert.equal(result.writesFiles, false);
  assert.equal(result.runsBuild, false);
  assert.ok(result.files["app/src/main/AndroidManifest.xml"].includes("android.intent.action.MAIN"));
  assert.ok(result.files["gradle.properties"].includes("android.useAndroidX=true"));
  assert.ok(result.files["README.md"].includes("gradle assembleDebug"));
  assert.ok(result.files["app/src/main/AndroidManifest.xml"].includes('android:allowBackup="false"'));
  assert.ok(result.files["app/src/main/java/com/example/myapp/MainActivity.java"].includes("package com.example.myapp;"));
  assert.ok(result.totalBytes > 0 && result.totalBytes < 30000);
});

test("rejects package traversal and malformed package identifiers", () => {
  assert.throws(() => cleanPackageName("com.example../escape"), /Некорректный/);
  assert.throws(() => generateAndroidProject({ appName: "Test", packageName: "../evil" }), /Некорректный/);
});

test("rejects empty or oversized app names", () => {
  assert.throws(() => generateAndroidProject({ appName: "", packageName: "com.example.app" }), /Название/);
  assert.throws(() => generateAndroidProject({ appName: "x".repeat(49), packageName: "com.example.app" }), /Название/);
});

test("escapes XML and Java string values", () => {
  const result = generateAndroidProject({ appName: 'A&B "Tools"', packageName: "dev.nexus.demo" });
  assert.ok(result.files["app/src/main/AndroidManifest.xml"].includes("A&amp;B &quot;Tools&quot;"));
  assert.ok(result.files["app/src/main/java/dev/nexus/demo/MainActivity.java"].includes('A&B \\"Tools\\"'));
});

test("Android WebView asset stays byte-for-byte in sync with tested generator", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const asset = path.resolve(__dirname, "../android/app/src/main/assets/android-project-generator.js");
  assert.equal(fs.readFileSync(asset, "utf8"), fs.readFileSync(path.join(__dirname, "android-project-generator.js"), "utf8"));
});


test("WebView scaffold application is approval-gated and never overwrites existing files", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const html = fs.readFileSync(path.resolve(__dirname, "../android/app/src/main/assets/index.html"), "utf8");
  assert.ok(html.includes('id="applyScaffold"'));
  assert.ok(html.includes("NexusAndroid.getWorkspaceStatus()"));
  assert.ok(html.includes("workspace.state!=='selected'"));
  assert.ok(html.includes("type:'create',path,content,expectedSha256:''"));
  assert.ok(html.includes("window.confirm('Создать '"));
  assert.ok(html.includes("NexusAndroid.applyWorkspaceUpdates(JSON.stringify({operations}),true)"));
});

test("Gradle root project name treats dollar signs literally and escapes apostrophes", () => {
  const result = generateAndroidProject({ appName: "$rootProject's App", packageName: "dev.nexus.literal" });
  const settings = result.files["settings.gradle"];
  assert.ok(settings.includes("rootProject.name = '$rootProject\\'s App'"));
  assert.ok(!settings.includes('rootProject.name = "$rootProject'));
});
