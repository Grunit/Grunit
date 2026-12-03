"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  safeRelativePath,
  validateProposal,
  buildAndroidProject
} = require("./sandbox-build-runner");

function proposal(files = {
  "settings.gradle": "rootProject.name='Demo'",
  "build.gradle": "plugins {}",
  "app/build.gradle": "android {}",
  "app/src/main/AndroidManifest.xml": "<manifest/>"
}) {
  return {
    kind: "android-java",
    appName: "Demo",
    packageName: "com.example.demo",
    files,
    requiresApproval: true,
    writesFiles: false,
    runsBuild: false
  };
}

test("accepts only safe relative project paths", () => {
  assert.equal(safeRelativePath("app/src/main/AndroidManifest.xml"), true);
  assert.equal(safeRelativePath("../outside.txt"), false);
  assert.equal(safeRelativePath("app/../../outside.txt"), false);
  assert.equal(safeRelativePath("C:/outside.txt"), false);
  assert.equal(safeRelativePath("app\\outside.txt"), false);
});

test("validates generated Android project structure and source limits", () => {
  const checked = validateProposal(proposal());
  assert.equal(checked.fileCount, 4);
  assert.ok(checked.sourceBytes > 0);
  assert.throws(() => validateProposal(proposal({ "../escape": "no" })), /Небезопасный путь/);
  assert.throws(() => validateProposal(proposal({ "package.json": "{}" })), /вне разрешённой структуры/);
  assert.throws(() => validateProposal(proposal({ "app/a.txt": "12345" }), { maxSourceBytes: 2 }), /лимит размера/);
});

test("requires explicit approval before calling the sandbox", async () => {
  let called = false;
  const sandbox = {
    isolated: true,
    networkAccess: false,
    async buildAndroidProject() { called = true; return {}; }
  };
  await assert.rejects(buildAndroidProject({ proposal: proposal(), approved: false, sandbox }), /подтверждение/);
  assert.equal(called, false);
});

test("refuses to run Gradle on the host when no isolated sandbox is provided", async () => {
  await assert.rejects(
    buildAndroidProject({ proposal: proposal(), approved: true, sandbox: null }),
    /Запуск Gradle на хост-системе запрещён/
  );
  await assert.rejects(
    buildAndroidProject({
      proposal: proposal(),
      approved: true,
      sandbox: { isolated: true, networkAccess: true, async buildAndroidProject() {} }
    }),
    /Запуск Gradle на хост-системе запрещён/
  );
});

test("passes strict offline build policy to the sandbox and returns a verified APK", async () => {
  let received;
  const apkBase64 = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00]).toString("base64");
  const sandbox = {
    isolated: true,
    networkAccess: false,
    async buildAndroidProject(input) {
      received = input;
      return { exitCode: 0, apkBase64, logs: "BUILD SUCCESSFUL\napi_key=hidden" };
    }
  };
  const result = await buildAndroidProject({ proposal: proposal(), approved: true, sandbox });
  assert.equal(result.ok, true);
  assert.equal(result.stage, "complete");
  assert.equal(result.packageName, "com.example.demo");
  assert.equal(result.apkBytes, 5);
  assert.equal(received.limits.networkAccess, false);
  assert.deepEqual(received.limits.args, ["--no-daemon", "--offline", "assembleDebug"]);
  assert.match(result.logs, /REDACTED/);
});

test("reports build failures without returning an APK", async () => {
  const sandbox = {
    isolated: true,
    networkAccess: false,
    async buildAndroidProject() { return { exitCode: 1, logs: "Gradle compilation failed" }; }
  };
  const result = await buildAndroidProject({ proposal: proposal(), approved: true, sandbox });
  assert.equal(result.ok, false);
  assert.equal(result.stage, "build");
  assert.equal(result.apkBase64, undefined);
});

test("rejects malformed or oversized APK output", async () => {
  const sandbox = {
    isolated: true,
    networkAccess: false,
    async buildAndroidProject() {
      return { exitCode: 0, apkBase64: Buffer.from("not an apk").toString("base64") };
    }
  };
  await assert.rejects(buildAndroidProject({ proposal: proposal(), approved: true, sandbox }), /APK не прошёл проверку/);
});
