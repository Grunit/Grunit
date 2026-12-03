"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const {probeSandboxCapability} = require("./sandbox-capability.cjs");

test("sandbox probe never claims isolation from executable presence alone", async () => {
  const calls = [];
  const result = await probeSandboxCapability({
    platform: "win32",
    env: {SystemRoot: "C:\\Windows"},
    lstat: async (target) => { calls.push(target); return {isFile: () => true, isSymbolicLink: () => false}; }
  });
  assert.deepEqual(calls, [path.join("C:\\Windows", "System32", "WindowsSandbox.exe")]);
  assert.equal(result.executableFound, true);
  assert.equal(result.isolationVerified, false);
  assert.equal(result.available, false);
  assert.equal(result.executionStarted, false);
  assert.match(result.reason, /не подтверждены/);
});

test("sandbox probe reports a missing executable and remains fail-closed", async () => {
  const result = await probeSandboxCapability({
    platform: "win32",
    env: {WINDIR: "C:\\Windows"},
    lstat: async () => { throw new Error("ENOENT"); }
  });
  assert.equal(result.executableFound, false);
  assert.equal(result.available, false);
  assert.equal(result.executionStarted, false);
  assert.match(result.reason, /запуск Gradle на хосте запрещён/);
});

test("sandbox probe explicitly rejects unsupported platforms", async () => {
  const result = await probeSandboxCapability({platform: "linux", env: {}});
  assert.equal(result.supportedPlatform, false);
  assert.equal(result.available, false);
  assert.equal(result.isolationVerified, false);
});

test("sandbox probe does not mistake a directory for the Windows Sandbox executable", async () => {
  const result = await probeSandboxCapability({
    platform: "win32",
    env: {SystemRoot: "C:\\Windows"},
    lstat: async () => ({isFile: () => false, isSymbolicLink: () => false})
  });
  assert.equal(result.executableFound, false);
  assert.equal(result.available, false);
});

test("sandbox probe rejects a symbolic link masquerading as its executable", async () => {
  const result = await probeSandboxCapability({
    platform: "win32",
    env: {SystemRoot: "C:\\Windows"},
    lstat: async () => ({isFile: () => false, isSymbolicLink: () => true})
  });
  assert.equal(result.executableFound, false);
  assert.equal(result.isolationVerified, false);
  assert.equal(result.available, false);
});
