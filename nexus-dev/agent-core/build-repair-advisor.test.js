import test from "node:test";
import assert from "node:assert/strict";
import { analyzeBuildFailure, AUTO_REPAIR_LIMITS } from "./build-repair-advisor.js";

test("recognizes common Gradle dependency resolution errors", () => {
  const result = analyzeBuildFailure("Could not resolve com.example:missing:1.0");
  assert.equal(result.kind, "dependency-resolution");
  assert.equal(result.retryAllowed, true);
  assert.equal(result.requiresApproval, true);
  assert.equal(result.changesFiles, false);
});

test("recognizes compiler symbol errors and gives a bounded actionable diagnosis", () => {
  const result = analyzeBuildFailure("MainActivity.java:42: error: cannot find symbol");
  assert.equal(result.kind, "compile-symbol");
  assert.match(result.action, /минимальный diff/);
  assert.ok(result.matchedExcerpt.length <= AUTO_REPAIR_LIMITS.maxFindingChars);
});

test("recognizes the detailed javac symbol diagnostic form", () => {\n  const result = analyzeBuildFailure("symbol: class MissingType");\n  assert.equal(result.kind, "compile-symbol");\n});\n\ntest("never retries non-retryable duplicate class failures", () => {
  const result = analyzeBuildFailure("Duplicate class a.b.C found in modules x and y", 0);
  assert.equal(result.kind, "duplicate-class");
  assert.equal(result.retryAllowed, false);
});

test("caps automatic retry count for otherwise retryable errors", () => {
  const result = analyzeBuildFailure("Android resource linking failed", AUTO_REPAIR_LIMITS.maxRetries);
  assert.equal(result.retryAllowed, false);
  assert.equal(result.retriesRemaining, 0);
});

test("unknown failures stay manual and do not claim an automatic fix", () => {
  const result = analyzeBuildFailure("daemon vanished unexpectedly");
  assert.equal(result.kind, "unknown");
  assert.equal(result.retryAllowed, false);
  assert.equal(result.requiresApproval, true);
  assert.equal(result.changesFiles, false);
});

test("sanitizes ANSI colors and limits inspected log size", () => {
  const result = analyzeBuildFailure("x".repeat(120000) + "\u001b[31mSDK location not found\u001b[0m");
  assert.equal(result.kind, "sdk-not-found");
  assert.ok(result.matchedExcerpt.length <= AUTO_REPAIR_LIMITS.maxFindingChars);
});
