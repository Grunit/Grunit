import test from "node:test";
import assert from "node:assert/strict";
import { analyzeBuildFailure, AUTO_REPAIR_LIMITS, buildRepairPrompt, parseBuildRepairResponse, applyBuildRepair } from "./build-repair-advisor.js";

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

test("recognizes the detailed javac symbol diagnostic form", () => {
  const result = analyzeBuildFailure("symbol: class MissingType");
  assert.equal(result.kind, "compile-symbol");
});

test("never retries non-retryable duplicate class failures", () => {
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


const validProposal = {
  appName: "Demo",
  packageName: "dev.nexus.demo",
  files: {
    "settings.gradle": "include ':app'",
    "build.gradle": "plugins {}",
    "gradle.properties": "org.gradle.jvmargs=-Xmx2g",
    "app/build.gradle": "plugins {}",
    "app/src/main/AndroidManifest.xml": "<manifest/>",
    "app/src/main/java/dev/nexus/demo/MainActivity.java": "package dev.nexus.demo; class MainActivity {}"
  }
};

test("repair prompt is bounded and redacts credential-like log values", () => {
  const prompt = buildRepairPrompt(validProposal, { logs: "Compilation failed\napi_key=super-secret\nBearer abc.def" });
  assert.match(prompt, /Compilation failed/);
  assert.ok(prompt.length <= 11000);
  assert.doesNotMatch(prompt, /super-secret|abc\.def/);
});
test("parses a bounded patch for an existing source file", () => {
  const raw = JSON.stringify({ summary: "Fix Java syntax", patches: {
    "app/src/main/java/dev/nexus/demo/MainActivity.java": "package dev.nexus.demo; public class MainActivity {}"
  }});
  assert.equal(parseBuildRepairResponse(raw, validProposal).changedFiles.length, 1);
});
test("accepts fenced JSON from a local model", () => {
  const fence = String.fromCharCode(96).repeat(3);
  const raw = " " + fence + "json\n" +
    "{\"summary\":\"fix\",\"patches\":{\"app/src/main/java/dev/nexus/demo/MainActivity.java\":\"class MainActivity {}\"}}" +
    "\n" + fence + " ";
  assert.equal(parseBuildRepairResponse(raw, validProposal).changedFiles.length, 1);
});
test("rejects traversal, Gradle files, manifest and newly added files", () => {
  for (const path of ["../escape.java", "app/build.gradle", "settings.gradle", "app/src/main/AndroidManifest.xml", "app/src/main/java/dev/nexus/demo/New.java"]) {
    assert.throws(() => parseBuildRepairResponse(JSON.stringify({ patches: { [path]: "bad" } }), validProposal));
  }
});
test("rejects malformed, oversized and empty patch responses", () => {
  assert.throws(() => parseBuildRepairResponse("not json", validProposal));
  assert.throws(() => parseBuildRepairResponse(JSON.stringify({ patches: {
    "app/src/main/java/dev/nexus/demo/MainActivity.java": "x".repeat(70000)
  }}), validProposal));
  assert.throws(() => parseBuildRepairResponse(JSON.stringify({ summary: "No safe fix", patches: {} }), validProposal));
});
test("applies a patch in memory without mutating original proposal", () => {
  const repair = parseBuildRepairResponse(JSON.stringify({ summary: "fix", patches: {
    "app/src/main/java/dev/nexus/demo/MainActivity.java": "package dev.nexus.demo; public class MainActivity {}"
  }}), validProposal);
  const updated = applyBuildRepair(validProposal, repair);
  assert.notEqual(updated, validProposal);
  assert.notEqual(updated.files, validProposal.files);
  assert.equal(validProposal.files["app/src/main/java/dev/nexus/demo/MainActivity.java"], "package dev.nexus.demo; class MainActivity {}");
  assert.equal(updated.files["app/src/main/java/dev/nexus/demo/MainActivity.java"], "package dev.nexus.demo; public class MainActivity {}");
});
test("revalidates patch paths at apply time", () => {
  assert.throws(() => applyBuildRepair(validProposal, { patches: { "../escape": "x" } }));
});
