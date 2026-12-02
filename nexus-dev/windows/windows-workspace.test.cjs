"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const ui = fs.readFileSync(path.join(root, "android/app/src/main/assets/windows-workspace.js"), "utf8");
const main = fs.readFileSync(path.join(__dirname, "main.cjs"), "utf8");
const preload = fs.readFileSync(path.join(__dirname, "preload.cjs"), "utf8");
const packageJson = JSON.parse(fs.readFileSync(path.join(__dirname, "package.json"), "utf8"));

test("Windows UI exposes build policy only after a detached snapshot is prepared", () => {
  assert.match(ui, /id="nxDeskPolicy"[^>]*disabled/);
  assert.match(ui, /api\.createWorkspaceSnapshot\(\)/);
  assert.match(ui, /\$\('nxDeskPolicy'\)\.disabled = false/);
  assert.match(ui, /api\.checkBuildPolicy\(true\)/);
  assert.match(ui, /\$\('nxDeskPolicy'\)\.disabled = true/);
});

test("build policy IPC is restricted to the trusted renderer and explicit boolean confirmation", () => {
  assert.match(main, /ipcMain\.handle\("nexus:build-policy-check"/);
  assert.match(main, /assertTrustedSender\(event\)/);
  assert.match(main, /typeof confirmed !== "boolean"/);
  assert.match(preload, /checkBuildPolicy: \(confirmed = false\) => ipcRenderer\.invoke\("nexus:build-policy-check", confirmed\)/);
});

test("policy preflight never starts Gradle or a child process", () => {
  const start = main.indexOf('ipcMain.handle("nexus:build-policy-check"');
  const end = main.indexOf('ipcMain.handle("nexus:workspace-snapshot-cleanup"', start);
  assert.ok(start >= 0 && end > start);
  const handler = main.slice(start, end);
  assert.match(handler, /evaluateBuildPolicy/);
  assert.match(handler, /executionStarted: false/);
  assert.doesNotMatch(handler, /spawn\(|exec\(|execFile\(/);
  assert.doesNotMatch(handler, /gradlew/);
});

test("policy UI explains that a positive decision is not an executed build", () => {
  assert.match(ui, /исполнитель Gradle ещё не подключён/);
  assert.match(ui, /Исполнение Gradle не запускалось/);
});

test("workspace cannot be switched while a detached snapshot is active", () => {
  const start = main.indexOf('ipcMain.handle("nexus:select-workspace"');
  const end = main.indexOf('function resolveWorkspacePath', start);
  assert.ok(start >= 0 && end > start);
  const handler = main.slice(start, end);
  assert.match(handler, /activeSnapshot \|\| snapshotCreationInProgress \|\| snapshotCleanupInProgress/);
  assert.match(handler, /перед сменой рабочей папки/);
});

test("build policy recomputes the staged snapshot hash before allowing a decision", () => {
  assert.match(main, /hashWorkspaceSnapshot\(activeSnapshot\)/);
  assert.match(main, /snapshot\.integrityVerified = actual\.sha256 === snapshot\.sha256/);
  assert.match(main, /integrityVerified: false/);
});

test("Windows installer packages every local module required by the main process", () => {
  const packaged = new Set(packageJson.build.files);
  for (const required of ["main.cjs", "preload.cjs", "build-policy.cjs", "workspace-snapshot.cjs", "sandbox-capability.cjs"]) {
    assert.equal(packaged.has(required), true, required + " must be included in the installer");
  }
});

test("snapshot creation and cleanup are serialized to prevent duplicate or orphaned copies", () => {
  assert.match(main, /let snapshotCreationInProgress = false/);
  const createStart = main.indexOf('ipcMain.handle("nexus:workspace-snapshot"');
  const policyStart = main.indexOf('ipcMain.handle("nexus:build-policy-check"', createStart);
  const createHandler = main.slice(createStart, policyStart);
  assert.match(createHandler, /activeSnapshot \|\| snapshotCreationInProgress \|\| snapshotCleanupInProgress/);
  assert.match(createHandler, /snapshotCreationInProgress = true/);
  assert.match(createHandler, /finally \{\s*snapshotCreationInProgress = false/);

  const cleanupStart = main.indexOf('ipcMain.handle("nexus:workspace-snapshot-cleanup"');
  const statusStart = main.indexOf('ipcMain.handle("nexus:workspace-status"', cleanupStart);
  const cleanupHandler = main.slice(cleanupStart, statusStart);
  assert.match(cleanupHandler, /snapshotCreationInProgress \|\| snapshotCleanupInProgress/);
  assert.match(cleanupHandler, /snapshotCleanupInProgress = true/);
  assert.match(cleanupHandler, /finally \{\s*snapshotCleanupInProgress = false/);
});

test("workspace picker rechecks snapshot state after the native dialog returns", () => {
  const start = main.indexOf('ipcMain.handle("nexus:select-workspace"');
  const end = main.indexOf('function resolveWorkspacePath', start);
  const handler = main.slice(start, end);
  const dialogResult = handler.indexOf("dialog.showOpenDialog");
  const postDialogGuard = handler.indexOf("Временная копия проекта появилась во время выбора папки");
  const assignment = handler.indexOf("selectedWorkspace = selected");
  assert.ok(dialogResult >= 0 && postDialogGuard > dialogResult && assignment > postDialogGuard);
});

test("application defers quit until in-flight snapshot creation or cleanup finishes", () => {
  assert.match(main, /let quitAfterSnapshotOperation = false/);

  const createStart = main.indexOf('ipcMain.handle("nexus:workspace-snapshot"');
  const policyStart = main.indexOf('ipcMain.handle("nexus:build-policy-check"', createStart);
  const createHandler = main.slice(createStart, policyStart);
  const createFinally = createHandler.match(/finally\s*\{([\s\S]*?)\n  \}\);/);
  assert.ok(createFinally, "snapshot creation must have a finally block");
  assert.match(createFinally[1], /snapshotCreationInProgress = false/);
  assert.match(createFinally[1], /if \(quitAfterSnapshotOperation\)/);
  assert.match(createFinally[1], /quitAfterSnapshotOperation = false/);
  assert.match(createFinally[1], /app\.quit\(\)/);

  const cleanupStart = main.indexOf('ipcMain.handle("nexus:workspace-snapshot-cleanup"');
  const statusStart = main.indexOf('ipcMain.handle("nexus:workspace-status"', cleanupStart);
  const cleanupHandler = main.slice(cleanupStart, statusStart);
  const cleanupFinally = cleanupHandler.match(/finally\s*\{([\s\S]*?)\n  \}\);/);
  assert.ok(cleanupFinally, "snapshot cleanup must have a finally block");
  assert.match(cleanupFinally[1], /snapshotCleanupInProgress = false/);
  assert.match(cleanupFinally[1], /if \(quitAfterSnapshotOperation\)/);
  assert.match(cleanupFinally[1], /quitAfterSnapshotOperation = false/);
  assert.match(cleanupFinally[1], /app\.quit\(\)/);

  const quitStart = main.indexOf('app.on("before-quit"');
  const quitHandler = main.slice(quitStart);
  assert.match(quitHandler, /snapshotCreationInProgress \|\| snapshotCleanupInProgress/);
  assert.match(quitHandler, /event\.preventDefault\(\)/);
  assert.match(quitHandler, /quitAfterSnapshotOperation = true/);
});;
