"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { generateAndroidProject } = require("./android-project-generator");
const { createAndroidBuildService } = require("./android-build-service");

function fakeSandbox() {
  const apkBase64 = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00]).toString("base64");
  let calls = 0;
  return {
    sandbox: {
      isolated: true,
      networkAccess: false,
      async buildAndroidProject(input) {
        calls += 1;
        assert.equal(input.limits.networkAccess, false);
        assert.deepEqual(input.limits.args, ["--no-daemon", "--offline", "assembleDebug"]);
        return { exitCode: 0, apkBase64, logs: "BUILD SUCCESSFUL" };
      }
    },
    getCalls: () => calls
  };
}

test("build service accepts the actual generated scaffold and returns APK metadata", async () => {
  const mock = fakeSandbox();
  const service = createAndroidBuildService({ sandbox: mock.sandbox });
  const proposal = generateAndroidProject({
    appName: "NEXUS Smoke",
    packageName: "com.example.nexussmoke"
  });
  const result = await service.build(proposal, true);
  assert.equal(result.ok, true);
  assert.equal(result.stage, "complete");
  assert.equal(result.packageName, "com.example.nexussmoke");
  assert.equal(result.apkBytes, 5);
  assert.equal(mock.getCalls(), 1);
});

test("build service refuses to run without explicit user approval", async () => {
  const mock = fakeSandbox();
  const service = createAndroidBuildService({ sandbox: mock.sandbox });
  const proposal = generateAndroidProject({
    appName: "NEXUS Smoke",
    packageName: "com.example.nexussmoke"
  });
  await assert.rejects(service.build(proposal, false), /подтверждение пользователя/);
  assert.equal(mock.getCalls(), 0);
});

test("build service rejects an unisolated or network-enabled adapter", () => {
  assert.throws(() => createAndroidBuildService({
    sandbox: { isolated: true, networkAccess: true, async buildAndroidProject() {} }
  }), /network-disabled isolated sandbox/);
});
