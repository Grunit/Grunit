import test from "node:test";
import assert from "node:assert/strict";
import { createBuildSession, transitionBuildSession, updateBuildProgress, appendBuildLog, BUILD_SESSION_LIMITS } from "./build-session.js";

const start = () => transitionBuildSession(createBuildSession({ id: "build-1" }), "preparing");
const running = () => transitionBuildSession(start(), "running");

test("requires a stable non-empty session id", () => {
  assert.throws(() => createBuildSession(), /requires an id/);
  assert.equal(createBuildSession({ id: "build-1" }).state, "idle");
});

test("enforces the normal lifecycle and requires a verified artifact for success", () => {
  const verifying = transitionBuildSession(running(), "verifying");
  assert.equal(verifying.progress, 90);
  assert.throws(() => transitionBuildSession(verifying, "succeeded"), /verified artifact/);
  const done = transitionBuildSession(verifying, "succeeded", { artifact: "verified://app-debug.apk" });
  assert.equal(done.progress, 100);
  assert.equal(done.artifact, "verified://app-debug.apk");
  assert.equal(done.phase, "complete");
});

test("rejects skipped or repeated lifecycle transitions", () => {
  const session = start();
  assert.throws(() => transitionBuildSession(session, "verifying"), /Invalid build transition/);
  assert.throws(() => transitionBuildSession(running(), "preparing"), /Invalid build transition/);
});

test("progress is monotonic and cannot reach verification range before verification", () => {
  const session = running();
  const progressed = updateBuildProgress(session, { progress: 42, phase: "compileDebug" });
  assert.equal(progressed.progress, 42);
  assert.equal(progressed.phase, "compileDebug");
  assert.throws(() => updateBuildProgress(progressed, { progress: 41 }), /monotonic/);
  assert.throws(() => updateBuildProgress(progressed, { progress: 90 }), /between current progress and 89/);
});

test("failure and cancellation never expose an APK artifact", () => {
  const failed = transitionBuildSession(running(), "failed", { reason: "Gradle failed" });
  assert.equal(failed.artifact, null);
  assert.equal(failed.failure, "Gradle failed");
  const cancelled = transitionBuildSession(start(), "cancelled");
  assert.equal(cancelled.artifact, null);
  assert.equal(cancelled.failure, "Cancelled by user");
});

test("log buffer is bounded and terminal sessions reject further log writes", () => {
  const noisy = appendBuildLog(running(), "x".repeat(BUILD_SESSION_LIMITS.maxLogChars + 100));
  assert.equal(noisy.log.length, BUILD_SESSION_LIMITS.maxLogChars);
  assert.equal(noisy.logTruncated, true);
  const done = transitionBuildSession(transitionBuildSession(running(), "verifying"), "succeeded", { artifact: "verified://apk" });
  assert.throws(() => appendBuildLog(done, "late"), /terminal/);
});
