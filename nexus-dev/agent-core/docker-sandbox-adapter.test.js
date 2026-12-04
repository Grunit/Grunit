"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const {
  validateImageName,
  writeProjectFiles,
  createDockerSandboxAdapter
} = require("./docker-sandbox-adapter");

test("accepts only a conservative Docker image reference", () => {
  assert.equal(validateImageName("nexus-android-builder:offline"), "nexus-android-builder:offline");
  assert.throws(() => validateImageName("image; rm -rf /"), /Invalid/);
});

test("writes only safe relative files into the temporary project", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "nexus-adapter-test-"));
  try {
    await writeProjectFiles(root, { "settings.gradle": "rootProject.name='Demo'", "app/src/Main.java": "class Main {}" });
    assert.equal(await fs.readFile(path.join(root, "settings.gradle"), "utf8"), "rootProject.name='Demo'");
    assert.equal(await fs.readFile(path.join(root, "app/src/Main.java"), "utf8"), "class Main {}");
    await assert.rejects(writeProjectFiles(root, { "../escape.txt": "no" }), /Unsafe project path/);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test("builds offline in a disposable container and returns only a verified APK", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "nexus-adapter-test-"));
  const calls = [];
  const fakeRun = async (command, args) => {
    calls.push({ command, args });
    if (args[0] === "image") return { exitCode: 0, stdout: "image present", stderr: "" };
    const mount = args.find(arg => typeof arg === "string" && arg.startsWith("type=bind,source="));
    assert.ok(mount);
    const source = mount.slice("type=bind,source=".length).split(",target=")[0];
    const apk = path.join(source, "app", "build", "outputs", "apk", "debug", "app-debug.apk");
    await fs.mkdir(path.dirname(apk), { recursive: true });
    await fs.writeFile(apk, Buffer.from([0x50, 0x4b, 0x03, 0x04]));
    return { exitCode: 0, stdout: "BUILD SUCCESSFUL", stderr: "" };
  };
  try {
    const adapter = createDockerSandboxAdapter({ tempDir: root, runProcess: fakeRun });
    const result = await adapter.buildAndroidProject({
      files: { "settings.gradle": "rootProject.name='Demo'", "app/build.gradle": "plugins {}" },
      limits: { networkAccess: false, timeoutMs: 10000, maxApkBytes: 1024, maxLogBytes: 4096 }
    });
    assert.equal(adapter.isolated, true);
    assert.equal(adapter.networkAccess, false);
    assert.equal(result.exitCode, 0);
    assert.equal(Buffer.from(result.apkBase64, "base64").subarray(0, 2).toString(), "PK");
    assert.equal(calls.length, 2);
    const runArgs = calls[1].args;
    assert.ok(runArgs.includes("--network=none"));
    assert.ok(runArgs.includes("--read-only"));
    assert.ok(runArgs.includes("--cap-drop=ALL"));
    assert.ok(runArgs.includes("--pull=never"));
    assert.ok(runArgs.includes("-lc"));
    const gradleCommand = runArgs[runArgs.indexOf("-lc") + 1];
    assert.match(gradleCommand, /gradle --no-daemon --offline assembleDebug/);
    assert.equal((await fs.readdir(root)).length, 0, "temporary project must be removed");
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test("rejects APK symlinks that point outside the temporary project", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "nexus-adapter-test-"));
  const outside = path.join(root, "outside.apk");
  await fs.writeFile(outside, Buffer.from([0x50, 0x4b, 0x03, 0x04]));
  try {
    const adapter = createDockerSandboxAdapter({
      tempDir: root,
      runProcess: async (_command, args) => {
        if (args[0] === "image") return { exitCode: 0, stdout: "", stderr: "" };
        const mount = args.find(arg => typeof arg === "string" && arg.startsWith("type=bind,source="));
        const source = mount.slice("type=bind,source=".length).split(",target=")[0];
        const apk = path.join(source, "app", "build", "outputs", "apk", "debug", "app-debug.apk");
        await fs.mkdir(path.dirname(apk), { recursive: true });
        await fs.symlink(outside, apk);
        return { exitCode: 0, stdout: "BUILD SUCCESSFUL", stderr: "" };
      }
    });
    const result = await adapter.buildAndroidProject({
      files: { "settings.gradle": "rootProject.name='Demo'" },
      limits: { networkAccess: false, maxApkBytes: 1024 }
    });
    assert.equal(result.exitCode, 1);
    assert.match(result.logs, /APK не найден, является ссылкой/);
    assert.equal(await fs.readFile(outside).then(data => data.subarray(0, 2).toString()), "PK");
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test("fails closed when the offline builder image is missing", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "nexus-adapter-test-"));
  try {
    const adapter = createDockerSandboxAdapter({
      tempDir: root,
      runProcess: async () => ({ exitCode: 1, stderr: "No such image" })
    });
    await assert.rejects(adapter.buildAndroidProject({
      files: { "settings.gradle": "rootProject.name='Demo'" },
      limits: { networkAccess: false }
    }), /Не найден локальный образ/);
    assert.equal((await fs.readdir(root)).length, 0);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
