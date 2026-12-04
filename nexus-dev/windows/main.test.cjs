const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = __dirname;
const main = fs.readFileSync(path.join(root, "main.cjs"), "utf8");
const preload = fs.readFileSync(path.join(root, "preload.cjs"), "utf8");
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));

test("Electron renderer uses an isolated and sandboxed configuration", () => {
  assert.match(main, /contextIsolation:\s*true/);
  assert.match(main, /nodeIntegration:\s*false/);
  assert.match(main, /sandbox:\s*true/);
  assert.match(main, /webSecurity:\s*true/);
});

test("all desktop IPC handlers validate their sender", () => {
  const handlers = [...main.matchAll(/ipcMain\.handle\(/g)];
  const checks = [...main.matchAll(/assertTrustedSender\(event\)/g)];
  assert.equal(handlers.length, 24)
  // One occurrence is the helper declaration; the remaining occurrences guard IPC handlers.
  assert.equal(checks.length, handlers.length + 1);
  assert.match(main, /event\.sender\s*!==\s*mainWindow\.webContents/);
});

test("Windows build removes the complete Android camera and Vision panel", () => {
  assert.ok(main.includes('setPermissionRequestHandler((_webContents, _permission, callback) => callback(false)'));
  assert.ok(main.includes('document.getElementById("cameraPanel")'));
  assert.ok(main.includes('cameraPanel.remove()'));
  assert.ok(main.includes('Камера и визуальный ввод'));
  assert.ok(!main.includes('Локальный AI-движок, камера'));
});

test("external navigation and browser permissions are denied", () => {
  assert.match(main, /setPermissionRequestHandler\([^\n]*callback\(false\)/);
  assert.match(main, /setWindowOpenHandler\(\(\)\s*=>\s*\(\{action:\s*"deny"\}\)\)/);
  assert.match(main, /if \(url !== allowedUiUrl\) event\.preventDefault\(\)/);
});

test("Windows package produces a configurable x64 NSIS installer from shared UI", () => {
  assert.equal(pkg.main, "main.cjs");
  assert.equal(pkg.build.appId, "dev.nexus.desktop");
  assert.ok(pkg.build.win.target.some(target => target === "nsis" || target.target === "nsis"));
  assert.ok(pkg.build.extraResources.some(item => item.from.includes("android/app/src/main/assets")));
  assert.ok(pkg.build.extraResources.some(item => item.from === "runtime/llama" && item.to === "llama-runtime"), "pinned llama.cpp runtime must be packaged for Windows");
  assert.ok(pkg.build.files.includes("workspace-atomic-write.cjs"), "atomic workspace writer must be packaged with main.cjs");
  assert.equal(pkg.build.nsis.allowToChangeInstallationDirectory, true);
});

test("native workspace bridge confines file operations to the selected folder", () => {
  assert.match(main, /function resolveWorkspacePath\(relativePath\)/);
  assert.match(main, /path\.win32\.isAbsolute\(relativePath\)/);
  assert.match(main, /relativePath\.includes\("\\0"\)/);
  assert.match(main, /segment\.includes\(":"\)/);
  assert.match(main, /con\|prn\|aux\|nul\|com\[1-9\]\|lpt\[1-9\]/);
  assert.match(main, /selectedBefore\.isSymbolicLink\(\)/);
  assert.match(main, /Рабочая папка изменилась во время выбора/);
  assert.match(main, /path\.relative\(root, target\)/);
  assert.match(main, /const safeTarget = await assertInsideWorkspace\(target\)/);
  assert.match(main, /1024 \* 1024/);
  assert.match(main, /data\.includes\(0\)/);
  assert.match(main, /new TextDecoder\("utf-8", \{fatal: true\}\)/);
  assert.match(main, /entry\.isSymbolicLink\(\)\) continue/);
  assert.match(main, /rootBefore\.dev !== rootAfter\.dev/);
  assert.match(main, /stat\.nlink > 1/);
  assert.match(main, /жёсткими ссылками/);
});

test("workspace file IO opens verified file handles and rejects links and hardlinks", () => {
  assert.match(main, /function sameWorkspaceFile\(before, after\)/);
  assert.match(main, /fs\.lstat\(safeTarget\)/);
  assert.match(main, /before\.nlink > 1/);
  assert.match(main, /fs\.constants\.O_NOFOLLOW/);
  assert.match(main, /sameWorkspaceFile\(before, opened\)/);
  assert.match(main, /sameWorkspaceFile\(opened, after\)/);
  const atomicWrite = fs.readFileSync(path.join(root, "workspace-atomic-write.cjs"), "utf8");
  assert.match(main, /writeWorkspaceFileAtomic\(safeTarget, parent, content\)/);
  assert.match(atomicWrite, /fsConstants\.O_EXCL/);
  assert.match(atomicWrite, /existingBefore/);
  assert.match(atomicWrite, /temporaryPath/);
  assert.match(atomicWrite, /fs\.rename\(temporaryPath, target\)/);
  assert.match(atomicWrite, /fs\.link\(temporaryPath, target\)/);
  assert.match(atomicWrite, /handle\.sync\(\)/);
  assert.match(atomicWrite, /Файл изменился перед атомарным сохранением/);
  assert.match(atomicWrite, /atomic: true/);
  assert.match(main, /Файл изменился во время чтения/);
});

test("Windows shared renderer loads the native workspace editor", () => {
  const assets = path.join(root, "../android/app/src/main/assets");
  const html = fs.readFileSync(path.join(assets, "index.html"), "utf8");
  const workspaceUi = fs.readFileSync(path.join(assets, "windows-workspace.js"), "utf8");
  assert.doesNotThrow(() => new vm.Script(workspaceUi));
  assert.match(html, /src="windows-workspace\.js"/);
  assert.match(workspaceUi, /window\.NexusDesktop/);
  assert.match(workspaceUi, /listWorkspace/);
  assert.match(workspaceUi, /readWorkspaceFile/);
  assert.match(workspaceUi, /writeWorkspaceFile/);
  assert.match(workspaceUi, /nxDeskSave/);
});

test("toolchain diagnostics inspect installed files without executing project code", () => {
  assert.match(main, /nexus:toolchain-check/);
  assert.ok(main.includes("process.env.JAVA_HOME"));
  assert.ok(main.includes("ANDROID_SDK_ROOT"));
  assert.ok(main.includes("gradlew.bat"));
  assert.match(main, /executionStarted: false/);
  assert.match(main, /nexus:android-builder-prepare/);
  assert.match(main, /spawn\(powershell, \[/);
  assert.match(main, /shell: false/);
  assert.match(main, /"-File", script/);
  assert.ok(!main.includes("execFile("));
});


test("project preflight is bounded, read-only and rejects links", () => {
  assert.match(main, /nexus:workspace-preflight/);
  assert.match(main, /PREFLIGHT_LIMITS/);
  assert.ok(main.includes("stat.isSymbolicLink()"));
  assert.match(main, /maxEntries: 15000/);
  assert.ok(main.includes("maxTotalBytes: 300 * 1024 * 1024"));
  assert.match(main, /stagingStarted: false/);
  const preflightHandler = main.slice(
    main.indexOf('ipcMain.handle("nexus:workspace-preflight"'),
    main.indexOf('ipcMain.handle("nexus:workspace-snapshot"')
  );
  assert.doesNotMatch(preflightHandler, /child_process|spawn\(/);
});


test("workspace snapshot is explicitly user-triggered, detached and cleaned up", () => {
  assert.match(main, /nexus:workspace-snapshot/);
  assert.match(main, /createWorkspaceSnapshot\(workspaceAtStart, destination\)/);
  assert.match(main, /nexus:workspace-snapshot-cleanup/);
  assert.match(main, /app\.getPath\("temp"\), "nexus-dev-snapshots"/);
  assert.match(main, /path\.dirname\(target\) !== root/);
  assert.match(main, /app\.on\("before-quit"/);
  assert.match(main, /executionStarted: false/);
  const snapshotHandler = main.slice(
    main.indexOf('ipcMain.handle("nexus:workspace-snapshot"'),
    main.indexOf('ipcMain.handle("nexus:build-policy-check"')
  );
  assert.doesNotMatch(snapshotHandler, /child_process|spawn\(/);
});

test("preload exposes only the explicit desktop bridge", () => {
  assert.match(preload, /contextBridge\.exposeInMainWorld\("NexusDesktop"/);
  assert.match(preload, /ipcRenderer\.invoke\("nexus:select-workspace"\)/);
  assert.doesNotMatch(preload, /require\(["']node:fs|child_process|shell/);
});

test("Windows workspace snapshot controls require confirmation and expose cleanup", () => {
  const assets = path.join(root, "../android/app/src/main/assets");
  const workspaceUi = fs.readFileSync(path.join(assets, "windows-workspace.js"), "utf8");
  assert.match(workspaceUi, /nxDeskSnapshot/);
  assert.match(workspaceUi, /nxDeskCleanup/);
  assert.match(workspaceUi, /window\.confirm\('Создать отдельную временную копию проекта\?/);
  assert.match(workspaceUi, /api\.createWorkspaceSnapshot\(\)/);
  assert.match(workspaceUi, /api\.cleanupWorkspaceSnapshot\(\)/);
  assert.match(workspaceUi, /SHA-256:/);
  assert.match(workspaceUi, /Команды не запускались, сборка не выполнялась/);
});

test("Windows Sandbox capability probe is diagnostic-only and exposed through a narrow IPC", () => {
  const probe = fs.readFileSync(path.join(root, "sandbox-capability.cjs"), "utf8");
  assert.match(main, /nexus:sandbox-capability/);
  assert.match(main, /probeSandboxCapability\(\)/);
  assert.match(preload, /checkSandboxCapability: \(\) => ipcRenderer\.invoke\("nexus:sandbox-capability"\)/);
  assert.match(probe, /isolationVerified: false/);
  assert.match(probe, /available: false/);
  assert.match(probe, /executionStarted: false/);
  assert.doesNotMatch(probe, /child_process|spawn\(|execFile\(/);
});

test("Windows UI labels Sandbox detection as diagnostics and never starts a build", () => {
  const assets = path.join(root, "../android/app/src/main/assets");
  const workspaceUi = fs.readFileSync(path.join(assets, "windows-workspace.js"), "utf8");
  assert.match(workspaceUi, /nxDeskSandbox/);
  assert.match(workspaceUi, /checkSandboxCapability\(\)/);
  assert.match(workspaceUi, /Автоматическая сборка остаётся заблокированной/);
});


test("build policy is packaged but remains a pure decision module", () => {
  const policy = fs.readFileSync(path.join(root, "build-policy.cjs"), "utf8");
  assert.ok(pkg.build.files.includes("build-policy.cjs"));
  assert.match(policy, /ALLOWED_TASKS = new Set\(\["assembleDebug"\]\)/);
  assert.match(policy, /snapshotSha256 === snapshot.sha256/);
  assert.match(policy, /consent.expiresAt > nowMs/);
  assert.match(policy, /isolationVerified === true/);
  assert.match(policy, /executionStarted: false/);
  assert.doesNotMatch(policy, /child_process|spawn\(|execFile\(/);
});

test("local model IPC is narrow, sender-validated and exposes bounded offline inference", () => {
  for (const channel of ["nexus:model-select-gguf", "nexus:model-select-runtime", "nexus:model-load", "nexus:model-generate", "nexus:model-cancel", "nexus:model-unload", "nexus:model-status"]) {
    assert.ok(main.includes('ipcMain.handle("' + channel + '"'));
    assert.ok(preload.includes('ipcRenderer.invoke("' + channel + '"'));
  }
  assert.match(main, /createWindowsLlamaRuntime\(/);
  assert.match(main, /llama-runtime.*llama-cli\.exe/);
  assert.match(main, /В комплекте Windows не найден llama-cli\.exe/);
  assert.match(main, /path\.extname\(candidate\)\.toLowerCase\(\) !== "\.exe"/);
  assert.match(main, /prompt\.length > 12000/);
  assert.match(main, /activeGenerationController\.abort\(\)/);
  assert.match(preload, /generateLocalModel: \(prompt\)/);
  assert.ok(pkg.build.files.includes("local-model-runtime.cjs"));
  const runtime = fs.readFileSync(path.join(root, "local-model-runtime.cjs"), "utf8");
  assert.match(runtime, /shell: false/);
  assert.match(runtime, /maxTimeoutMs: 180000/);
  assert.match(runtime, /networkAllowed: false/);
  assert.match(runtime, /"--offline"/);
  assert.match(runtime, /"-p", prompt/);
  assert.match(runtime, /"-st"/);
});

test("Windows GGUF downloader exposes resumable Qwen profiles and validates model files", () => {
  const downloader = fs.readFileSync(path.join(root, "model-download.cjs"), "utf8");
  assert.match(main, /nexus:model-download-default/);
  assert.match(main, /nexus:model-download-cancel/);
  assert.match(preload, /downloadDefaultModel/);
  assert.match(preload, /onModelDownloadProgress/);
  assert.match(downloader, /Qwen2\.5-Coder-1\.5B-Instruct-GGUF/);
  assert.match(downloader, /Qwen2\.5-Coder-3B-Instruct-GGUF/);
  assert.match(downloader, /Qwen2\.5-Coder-7B-Instruct-GGUF/);
  assert.match(downloader, /Range = "bytes="/);
  assert.match(downloader, /content-range/);
  assert.match(downloader, /\.part/);
  assert.match(downloader, /createHash\("sha256"\)/);
  assert.ok(pkg.build.files.includes("model-download.cjs"));
});


test("Windows desktop routes approved Android builds through the isolated offline runner", () => {
  assert.match(main, /nexus:android-project-build/);
  assert.match(main, /approved !== true/);
  assert.match(main, /androidBuildInProgress/);
  assert.match(main, /createAndroidBuildService\(\)/);
  assert.match(main, /agent-core.*android-build-service\.js/);
  assert.match(main, /app\.getPath\("downloads"\)/);
  assert.match(main, /APK не прошёл повторную проверку перед сохранением/);
  assert.match(preload, /buildAndroidProject: \(proposal, approved\) => ipcRenderer\.invoke\("nexus:android-project-build"/);
  assert.ok(pkg.build.extraResources.some(item =>
    item.from === "../agent-core" &&
    item.to === "agent-core" &&
    item.filter.includes("android-build-service.js") &&
    item.filter.includes("sandbox-build-runner.js") &&
    item.filter.includes("docker-sandbox-adapter.js")
  ));
  const runner = fs.readFileSync(path.join(root, "../agent-core/sandbox-build-runner.js"), "utf8");
  const adapter = fs.readFileSync(path.join(root, "../agent-core/docker-sandbox-adapter.js"), "utf8");
  assert.match(runner, /approved !== true/);
  assert.match(runner, /sandbox\.networkAccess !== false/);
  assert.match(adapter, /--network=none/);
  assert.match(adapter, /--read-only/);
  assert.match(adapter, /--cap-drop=ALL/);
  assert.match(adapter, /--offline assembleDebug/);
  assert.match(adapter, /--pull=never/);
  assert.match(adapter, /fs\.rm\(projectDir, \{ recursive: true, force: true \}\)/);
});


test("Windows UI offers the APK build action only when the desktop bridge exists", () => {
  const assets = path.join(root, "../android/app/src/main/assets");
  const html = fs.readFileSync(path.join(assets, "index.html"), "utf8");
  assert.match(html, /id="buildScaffold"/);
  assert.match(html, /NexusDesktop\.buildAndroidProject\(proposal,\s*approved===true\)/);
  assert.match(html, /Сборка запустится в изолированном Docker-контейнере без доступа к сети/);
  assert.match(html, /buildScaffold\.style\.display='none'/);
  assert.match(html, /nexus-android-builder:offline/);
});


test("Windows installer includes the pinned builder setup and its offline cache warmup project", () => {
  const resources = pkg.build.extraResources.find(item => item.to === "agent-core");
  assert.ok(resources);
  for (const item of ["Dockerfile.android-builder", "build-android-builder.ps1", "builder-warmup/**/*"]) {
    assert.ok(resources.filter.includes(item), "missing packaged builder setup resource: " + item);
  }
  const dockerfile = fs.readFileSync(path.join(root, "../agent-core/Dockerfile.android-builder"), "utf8");
  const setup = fs.readFileSync(path.join(root, "../agent-core/build-android-builder.ps1"), "utf8");
  assert.match(dockerfile, /gradle:8\.10\.2-jdk17/);
  assert.match(dockerfile, /platforms;android-35/);
  assert.match(dockerfile, /build-tools;35\.0\.0/);
  assert.match(dockerfile, /\/opt\/nexus-gradle-cache/);
  assert.match(dockerfile, /gradle --no-daemon assembleDebug/);
  assert.match(setup, /nexus-android-builder:offline/);
  assert.match(setup, /docker info/);
  assert.match(setup, /Linux containers/);
});

test("Windows builder setup is explicit, fixed-command, bounded and reports progress", () => {
  assert.match(main, /nexus:android-builder-prepare/);
  assert.match(main, /androidBuilderSetupInProgress/);
  assert.match(main, /build-android-builder\.ps1/);
  assert.match(main, /Dockerfile\.android-builder/);
  assert.match(main, /builder-warmup/);
  assert.match(main, /45 \* 60 \* 1000/);
  assert.match(main, /shell: false/);
  assert.match(main, /nexus:android-builder-progress/);
  assert.match(preload, /prepareAndroidBuilder: \(\) => ipcRenderer\.invoke\("nexus:android-builder-prepare"\)/);
  assert.match(preload, /onAndroidBuilderProgress/);
  const assets = path.join(root, "../android/app/src/main/assets");
  const html = fs.readFileSync(path.join(assets, "index.html"), "utf8");
  assert.match(html, /id="prepareAndroidBuilder"/);
  assert.match(html, /NexusDesktop\.prepareAndroidBuilder\(\)/);
  assert.match(html, /до 45 минут/);
});


test("Windows llama.cpp configuration explicitly includes the llama-cli target", () => {
  const workflowPath = path.join(root, "../../.github/workflows/build-apk.yml");
  const workflow = fs.readFileSync(workflowPath, "utf8");
  assert.match(workflow, /-DLLAMA_BUILD_TOOLS=ON/);
  assert.match(workflow, /-DLLAMA_BUILD_SERVER=ON/);
  assert.match(workflow, /-DLLAMA_BUILD_UI=OFF/);
  assert.match(workflow, /--target llama-cli/);
});
