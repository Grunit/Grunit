import test from "node:test";
import assert from "node:assert/strict";
import { classifyGradleFailure, decideGradleRetry, GRADLE_BUILD_GUARD_LIMITS } from "./gradle-build-guard.js";

test("classifies source compilation failures and extracts task", () => {
  const failure = classifyGradleFailure({ log: "> Task :app:compileDebugJavaWithJavac FAILED\nerror: cannot find symbol\n" });
  assert.equal(failure.kind, "source-compilation");
  assert.equal(failure.failedTask, ":app:compileDebugJavaWithJavac");
  assert.equal(failure.automaticRetryEligible, true);
});

test("environmental dependency failures never auto-retry", () => {
  const failure = classifyGradleFailure({ log: "Could not resolve all files for configuration ':app:debugRuntimeClasspath'" });
  assert.equal(failure.kind, "dependency-resolution");
  assert.equal(decideGradleRetry({ failure, patchApproved: true, workspaceRescanned: true }).retry, false);
});

test("source repair requires explicit approval and a fresh workspace scan", () => {
  const failure = classifyGradleFailure({ log: "Compilation failed: unresolved reference" });
  assert.equal(decideGradleRetry({ failure, patchApproved: false, workspaceRescanned: true }).retry, false);
  assert.equal(decideGradleRetry({ failure, patchApproved: true, workspaceRescanned: false }).retry, false);
  assert.equal(decideGradleRetry({ failure, patchApproved: true, workspaceRescanned: true }).retry, true);
});

test("retry budget is strictly bounded", () => {
  const failure = classifyGradleFailure({ log: "Compilation failed: unresolved reference" });
  const result = decideGradleRetry({ failure, retryCount: GRADLE_BUILD_GUARD_LIMITS.maxRetries, patchApproved: true, workspaceRescanned: true });
  assert.equal(result.retry, false);
  assert.equal(result.reason, "Retry limit reached");
});

test("unknown, empty and oversized logs fail closed", () => {
  assert.equal(classifyGradleFailure({ log: "" }).kind, "missing-log");
  assert.equal(classifyGradleFailure({ log: "something unexpected" }).automaticRetryEligible, false);
  const long = classifyGradleFailure({ log: "x".repeat(60000) });
  assert.equal(long.logTruncated, true);
  assert.ok(GRADLE_BUILD_GUARD_LIMITS.maxLogChars < 60000);
});
