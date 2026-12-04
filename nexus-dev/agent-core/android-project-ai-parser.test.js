"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  generateAndroidProject,
  parseAiProjectProposal
} = require("./android-project-generator");

test("parses a fenced AI response into a bounded Android project proposal", () => {
  const options = { appName: "AI Habit Tracker", packageName: "com.example.habits" };
  const scaffold = generateAndroidProject(options);
  const fence = String.fromCharCode(96).repeat(3);
  const response = fence + "json\n" + JSON.stringify({ files: scaffold.files }) + "\n" + fence;
  const proposal = parseAiProjectProposal(response, options);
  assert.equal(proposal.kind, "android-java");
  assert.equal(proposal.appName, options.appName);
  assert.equal(proposal.packageName, options.packageName);
  assert.equal(proposal.fileCount, 7);
  assert.equal(proposal.requiresApproval, true);
  assert.equal(proposal.writesFiles, false);
  assert.equal(proposal.runsBuild, false);
});

test("rejects AI project paths outside the Android workspace", () => {
  const options = { appName: "AI Demo", packageName: "com.example.demo" };
  const scaffold = generateAndroidProject(options);
  const files = { ...scaffold.files, "../escape.txt": "no" };
  assert.throws(() => parseAiProjectProposal(JSON.stringify({ files }), options), /Небезопасный путь/);
});

test("rejects AI projects with package mismatches or external dependencies", () => {
  const options = { appName: "AI Demo", packageName: "com.example.demo" };
  const scaffold = generateAndroidProject(options);
  const mismatched = { ...scaffold.files };
  mismatched["app/src/main/java/com/example/demo/MainActivity.java"] =
    mismatched["app/src/main/java/com/example/demo/MainActivity.java"].replace("package com.example.demo;", "package com.example.other;");
  assert.throws(() => parseAiProjectProposal(JSON.stringify({ files: mismatched }), options), /другой package name/);

  const withDependency = {
    ...scaffold.files,
    "app/build.gradle": scaffold.files["app/build.gradle"] +
      "\ndependencies {\n    implementation 'com.example:missing:1.0'\n}\n"
  };
  assert.throws(() => parseAiProjectProposal(JSON.stringify({ files: withDependency }), options), /внешние Gradle-зависимости/);
});

test("rejects malformed, oversized and incomplete AI project responses", () => {
  const options = { appName: "AI Demo", packageName: "com.example.demo" };
  assert.throws(() => parseAiProjectProposal("not JSON", options), /не вернула JSON/);
  const scaffold = generateAndroidProject(options);
  const incomplete = { ...scaffold.files };
  delete incomplete["app/src/main/AndroidManifest.xml"];
  assert.throws(() => parseAiProjectProposal(JSON.stringify({ files: incomplete }), options), /обязательный файл/);
  const oversized = { ...scaffold.files, "app/src/main/res/raw/huge.txt": "x".repeat(5 * 1024 * 1024 + 1) };
  assert.throws(() => parseAiProjectProposal(JSON.stringify({ files: oversized }), options), /5 МБ/);
});


test("shared UI sends project-generation prompts to Android and Windows local models", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const html = fs.readFileSync(path.resolve(__dirname, "../android/app/src/main/assets/index.html"), "utf8");
  assert.ok(html.includes('id="generateAiScaffold"'));
  assert.ok(html.includes("NexusAndroid.generateProposal(prompt)"));
  assert.ok(html.includes("NexusDesktop.generateLocalModel(prompt)"));
  assert.ok(html.includes("window.onNexusAiScaffoldText(s.text)"));
  assert.ok(html.includes("window.onNexusAiScaffoldReady=function(proposal)"));
  assert.ok(html.includes("Верни ТОЛЬКО один JSON-объект"));
  assert.ok(html.includes("Не подключай внешние Gradle-зависимости"));
});

test("project description and AI generation share one connected workflow", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const html = fs.readFileSync(path.resolve(__dirname, "../android/app/src/main/assets/index.html"), "utf8");
  const formStart = html.indexOf('<form id="taskForm">');
  const formEnd = html.indexOf("</form>", formStart);
  assert.ok(formStart >= 0 && formEnd > formStart);
  const form = html.slice(formStart, formEnd);
  assert.ok(form.includes('id="taskInput"'));
  assert.ok(form.includes('id="generateAiScaffold"'));
  assert.ok(html.includes("const titleCandidate="));
  assert.ok(html.includes("packageField.value='dev.nexus.'+slug"));
  assert.ok(html.includes("NexusAndroid.generateProposal(prompt)"));
  assert.ok(html.includes("NexusDesktop.generateLocalModel(prompt)"));
  assert.ok(html.includes("window.onNexusAiScaffoldReady(proposal)"));
});
