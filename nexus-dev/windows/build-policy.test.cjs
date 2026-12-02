"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {evaluateBuildPolicy} = require("./build-policy.cjs");

const snapshot = {detached: true, executionStarted: false, sha256: "a".repeat(64)};
const isolatedSandbox = {available: true, isolationVerified: true};

test("build policy allows only a confirmed assembleDebug with verified isolation", () => {
  const result = evaluateBuildPolicy({
    task: "assembleDebug", snapshot, consent: true,
    sandbox: isolatedSandbox, networkAccess: false
  });
  assert.equal(result.allowed, true);
  assert.equal(result.executionStarted, false);
  assert.equal(result.networkAccess, false);
});

test("build policy blocks arbitrary tasks and custom command strings", () => {
  for (const task of ["clean", "installDebug", "powershell.exe", "assembleDebug && whoami", ""]) {
    const result = evaluateBuildPolicy({task, snapshot, consent: true, sandbox: isolatedSandbox});
    assert.equal(result.allowed, false, task);
    assert.equal(result.executionStarted, false);
  }
});

test("build policy blocks missing consent, network access and invalid snapshots", () => {
  const base = {task: "assembleDebug", snapshot, consent: true, sandbox: isolatedSandbox};
  assert.equal(evaluateBuildPolicy({...base, consent: false}).allowed, false);
  assert.equal(evaluateBuildPolicy({...base, networkAccess: true}).allowed, false);
  assert.equal(evaluateBuildPolicy({...base, snapshot: {...snapshot, sha256: "bad"}}).allowed, false);
  assert.equal(evaluateBuildPolicy({...base, snapshot: {...snapshot, detached: false}}).allowed, false);
});

test("build policy fails closed when Sandbox isolation is not verified", () => {
  const result = evaluateBuildPolicy({
    task: "assembleDebug", snapshot, consent: true,
    sandbox: {available: false, isolationVerified: false}
  });
  assert.equal(result.allowed, false);
  assert.match(result.reasons.join(" "), /Изоляция среды сборки не подтверждена/);
  assert.equal(result.executionStarted, false);
});
