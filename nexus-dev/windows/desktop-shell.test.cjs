const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = __dirname;
const main = fs.readFileSync(path.join(root, "main.cjs"), "utf8");
const preload = fs.readFileSync(path.join(root, "preload.cjs"), "utf8");
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));

test("desktop renderer uses isolated sandboxed web preferences", () => {
  assert.match(main, /contextIsolation:\s*true/);
  assert.match(main, /nodeIntegration:\s*false/);
  assert.match(main, /sandbox:\s*true/);
  assert.match(main, /webSecurity:\s*true/);
});

test("desktop denies new windows, non-app navigation and permission prompts", () => {
  assert.match(main, /setWindowOpenHandler\(\(\)\s*=>\s*\(\{\s*action:\s*"deny"/);
  assert.match(main, /pathToFileURL\(uiPath\)\.href/);
  assert.match(main, /url\s*!==\s*allowedUiUrl/);
  assert.match(main, /will-navigate/);
  assert.match(main, /setPermissionRequestHandler/);
  assert.match(main, /callback\(false\)/);
});

test("preload exposes only the documented desktop bridge", () => {
  assert.match(preload, /contextBridge\.exposeInMainWorld\("NexusDesktop"/);
  assert.match(preload, /getPlatformInfo/);
  assert.match(preload, /chooseWorkspace/);
  assert.match(preload, /getWorkspaceStatus/);
  assert.doesNotMatch(preload, /require\(["']node:child_process/);
  assert.doesNotMatch(preload, /execSync|spawn\(/);
});

test("Windows installer targets x64 NSIS and preserves app data on uninstall", () => {
  assert.equal(pkg.build.win.target[0], "nsis");
  assert.equal(pkg.build.win.artifactName, "NEXUS-DEV-Setup-${version}-${arch}.${ext}");
  assert.equal(pkg.build.nsis.allowToChangeInstallationDirectory, true);
  assert.equal(pkg.build.nsis.deleteAppDataOnUninstall, false);
  assert.equal(pkg.devDependencies.electron, "45.6.0");
});

test("packaged desktop includes the shared Android web UI assets", () => {
  assert.ok(pkg.build.extraResources.some(resource =>
    resource.from === "../android/app/src/main/assets" && resource.to === "app-ui"
  ));
});

test("desktop first-run wizard checks Windows PC hardware instead of Android phone hardware", () => {
  assert.match(main, /nexus:system-profile/);
  assert.match(preload, /getSystemProfile/);
  const ui = fs.readFileSync(path.join(root, "../android/app/src/main/assets/index.html"), "utf8");
  assert.match(ui, /Проверка компьютера/);
  assert.match(ui, /NexusDesktop\.getSystemProfile/);
});
