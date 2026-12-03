"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {evaluateBuildPolicy} = require("./build-policy.cjs");

const nowMs = 1_800_000_000_000;
const snapshot = {source: "C:\\work\\sample-project", detached: true, executionStarted: false, integrityVerified: true, sha256: "a".repeat(64)};
const consent = {confirmed: true, task: "assembleDebug", workspacePath: snapshot.source, snapshotSha256: snapshot.sha256, authorizationId: "authorization-123456", expiresAt: nowMs + 60_000};
const isolatedSandbox = {available: true, isolationVerified: true};

test("policy allows only a confirmed assembleDebug bound to this snapshot and isolation", () => {
  const result = evaluateBuildPolicy({task: "assembleDebug", snapshot, consent, sandbox: isolatedSandbox, networkAccess: false, nowMs});
  assert.equal(result.allowed, true);
  assert.equal(result.executionStarted, false);
  assert.equal(result.networkAccess, false);
});

test("policy blocks arbitrary tasks and custom command strings", () => {
  for (const task of ["clean", "installDebug", "powershell.exe", "assembleDebug && whoami", ""]) {
    const result = evaluateBuildPolicy({task, snapshot, consent, sandbox: isolatedSandbox, nowMs});
    assert.equal(result.allowed, false, task);
    assert.equal(result.executionStarted, false);
  }
});

test("policy rejects missing, expired and mismatched consent bindings", () => {
  const base = {task: "assembleDebug", snapshot, consent, sandbox: isolatedSandbox, nowMs};
  assert.equal(evaluateBuildPolicy({...base, consent: null}).allowed, false);
  assert.equal(evaluateBuildPolicy({...base, consent: {...consent, expiresAt: nowMs}}).allowed, false);
  assert.equal(evaluateBuildPolicy({...base, consent: {...consent, expiresAt: nowMs + 5 * 60 * 1000 + 1}}).allowed, false);
  assert.equal(evaluateBuildPolicy({...base, consent: {...consent, task: "clean"}}).allowed, false);
  assert.equal(evaluateBuildPolicy({...base, consent: {...consent, snapshotSha256: "b".repeat(64)}}).allowed, false);
  assert.equal(evaluateBuildPolicy({...base, consent: {...consent, workspacePath: "C:\\other"}}).allowed, false);
  assert.equal(evaluateBuildPolicy({...base, consent: {...consent, authorizationId: "short"}}).allowed, false);
  assert.equal(evaluateBuildPolicy({...base, nowMs: Number.NaN}).allowed, false);
  assert.equal(evaluateBuildPolicy({...base, nowMs: -1}).allowed, false);
});

test("policy blocks network access and invalid snapshots", () => {
  const base = {task: "assembleDebug", snapshot, consent, sandbox: isolatedSandbox, nowMs};
  assert.equal(evaluateBuildPolicy({...base, networkAccess: true}).allowed, false);
  assert.equal(evaluateBuildPolicy({...base, snapshot: {...snapshot, sha256: "bad"}}).allowed, false);
  assert.equal(evaluateBuildPolicy({...base, snapshot: {...snapshot, detached: false}}).allowed, false);
  assert.equal(evaluateBuildPolicy({...base, snapshot: {...snapshot, executionStarted: true}}).allowed, false);
  assert.equal(evaluateBuildPolicy({...base, snapshot: {...snapshot, integrityVerified: false}}).allowed, false);
});

test("policy fails closed when Sandbox isolation is not verified", () => {
  const result = evaluateBuildPolicy({task: "assembleDebug", snapshot, consent, sandbox: {available: false, isolationVerified: false}, nowMs});
  assert.equal(result.allowed, false);
  assert.match(result.reasons.join(" "), /Изоляция среды сборки не подтверждена/);
  assert.equal(result.executionStarted, false);
});
