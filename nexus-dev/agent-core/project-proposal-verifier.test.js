import test from "node:test";
import assert from "node:assert/strict";
import { verifyProposalPaths, verifyRequiredAndroidFiles, verifyPackageAndLauncher, verifyAndroidProposal, verifyBuildReceipt } from "./project-proposal-verifier.js";

function validProposal() {
  const pkg = "dev.nexus.demo";
  return { packageName: pkg, files: {
    "settings.gradle": "pluginManagement { repositories { google(); mavenCentral(); gradlePluginPortal() } }\ninclude ':app'",
    "build.gradle": "plugins { id 'com.android.application' version '8.7.3' apply false }",
    "gradle.properties": "org.gradle.jvmargs=-Xmx2g",
    "app/build.gradle": "plugins { id 'com.android.application' }\nandroid { namespace 'dev.nexus.demo'; compileSdk 35; defaultConfig { applicationId 'dev.nexus.demo'; minSdk 23; targetSdk 35 } }",
    "app/src/main/AndroidManifest.xml": "<manifest><application><activity android:name='.MainActivity' android:exported='true'><intent-filter><action android:name='android.intent.action.MAIN'/><category android:name='android.intent.category.LAUNCHER'/></intent-filter></activity></application></manifest>",
    "app/src/main/java/dev/nexus/demo/MainActivity.java": "package dev.nexus.demo; public class MainActivity {}"
  }};
}
test("accepts a structurally valid Android proposal", () => {
  const result = verifyAndroidProposal(validProposal());
  assert.equal(result.passed, true);
  assert.equal(result.checks.length, 3);
});
test("rejects traversal, absolute and backslash paths", () => {
  for (const path of ["../escape.txt", "/root.txt", "C:/root.txt", "app\\..\\x.java"]) {
    const proposal = validProposal();
    proposal.files[path] = "bad";
    assert.equal(verifyProposalPaths(proposal).passed, false, path);
  }
});
test("rejects missing required files and wrong Gradle configuration", () => {
  const proposal = validProposal();
  delete proposal.files["gradle.properties"];
  assert.equal(verifyRequiredAndroidFiles(proposal).passed, false);
});
test("rejects mismatched package and missing launcher source", () => {
  const proposal = validProposal();
  proposal.packageName = "dev.nexus.other";
  assert.equal(verifyPackageAndLauncher(proposal).passed, false);
});
test("rejects non-text and oversized file sets", () => {
  const nonText = validProposal();
  nonText.files["notes.txt"] = { unsafe: true };
  assert.equal(verifyProposalPaths(nonText).passed, false);
  const oversized = validProposal();
  oversized.files["extra.txt"] = "x".repeat(5 * 1024 * 1024 + 1);
  assert.equal(verifyProposalPaths(oversized).passed, false);
});
test("requires an actual preview proposal", () => {
  assert.throws(() => verifyProposalPaths(null), /предпросмотр/i);
});

test("accepts only a matching saved APK build receipt", () => {
  assert.equal(verifyBuildReceipt({ ok: true, packageName: "dev.nexus.demo", apkBytes: 1024, savedPath: "C:/build/demo.apk" }, "dev.nexus.demo").passed, true);
  assert.equal(verifyBuildReceipt({ ok: true, packageName: "dev.nexus.other", apkBytes: 1024, savedPath: "C:/build/demo.apk" }, "dev.nexus.demo").passed, false);
  assert.equal(verifyBuildReceipt({ ok: true, packageName: "dev.nexus.demo", apkBytes: 0, savedPath: "" }, "dev.nexus.demo").passed, false);
});
