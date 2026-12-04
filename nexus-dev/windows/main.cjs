const { app, BrowserWindow, dialog, ipcMain } = require("electron");
const path = require("node:path");
const fs = require("node:fs/promises");
const { pathToFileURL } = require("node:url");
const { randomUUID } = require("node:crypto");
const os = require("node:os");
const { spawn } = require("node:child_process");
const { createWorkspaceSnapshot, hashWorkspaceSnapshot } = require("./workspace-snapshot.cjs");
const { probeSandboxCapability } = require("./sandbox-capability.cjs");
const { evaluateBuildPolicy } = require("./build-policy.cjs");
const { writeWorkspaceFileAtomic } = require("./workspace-atomic-write.cjs");
const { createWindowsLlamaRuntime } = require("./local-model-runtime.cjs");
const { createModelDownloader } = require("./model-download.cjs");
const { chooseTokenSettings } = require("./token-management.cjs");

let mainWindow;
let selectedWorkspace = null;
let activeSnapshot = null;
let activeSnapshotMetadata = null;
let snapshotCleanupInProgress = false;
let snapshotCreationInProgress = false;
let quitAfterSnapshotOperation = false;
let snapshotRoot = null;
let selectedModelPath = null;
let selectedLlamaExecutable = null;
let localModelRuntime = null;
let activeGenerationController = null;
let modelDownloader = null;

function getModelDownloader() {
  if (!modelDownloader) modelDownloader = createModelDownloader({
    directory: path.join(app.getPath("userData"), "models"),
    onProgress: status => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("nexus:model-download-progress", status); }
  });
  return modelDownloader;
}

function assertTrustedSender(event) {
  if (!mainWindow || event.sender !== mainWindow.webContents) {
    throw new Error("Untrusted IPC sender");
  }
}

ipcMain.handle("nexus:model-download-default", async (event, modelId) => {
  assertTrustedSender(event);
  if (localModelRuntime?.getStatus().generating) throw new Error("Дождись завершения генерации перед сменой модели");
  const result = await getModelDownloader().download(modelId);
  selectedModelPath = result.path;
  localModelRuntime = null;
  return {ok: true, name: result.name, path: result.path, size: result.size, sha256: result.sha256 || null, alreadyInstalled: !!result.alreadyInstalled};
});
ipcMain.handle("nexus:model-download-cancel", (event) => {
  assertTrustedSender(event);
  return {canceled: getModelDownloader().cancel()};
});

ipcMain.handle("nexus:model-select-gguf", async (event) => {
  assertTrustedSender(event);
  if (localModelRuntime?.getStatus().generating) throw new Error("Дождись завершения генерации перед сменой модели");
  const result = await dialog.showOpenDialog(mainWindow, {
    title: "Выбери локальную GGUF-модель",
    properties: ["openFile"],
    filters: [{name: "GGUF model", extensions: ["gguf"]}]
  });
  if (result.canceled || !result.filePaths[0]) return {canceled: true};
  selectedModelPath = result.filePaths[0];
  localModelRuntime = null;
  return {canceled: false, name: path.basename(selectedModelPath)};
});

ipcMain.handle("nexus:model-select-runtime", async (event) => {
  assertTrustedSender(event);
  if (localModelRuntime?.getStatus().generating) throw new Error("Дождись завершения генерации перед сменой runtime");
  const result = await dialog.showOpenDialog(mainWindow, {
    title: "Выбери исполняемый файл llama.cpp",
    properties: ["openFile"],
    filters: [{name: "Windows executable", extensions: ["exe"]}]
  });
  if (result.canceled || !result.filePaths[0]) return {canceled: true};
  const candidate = path.resolve(result.filePaths[0]);
  const stat = await fs.lstat(candidate);
  if (!stat.isFile() || stat.isSymbolicLink() || path.extname(candidate).toLowerCase() !== ".exe") {
    throw new Error("Runtime должен быть обычным локальным EXE-файлом");
  }
  selectedLlamaExecutable = await fs.realpath(candidate);
  localModelRuntime = null;
  return {canceled: false, name: path.basename(selectedLlamaExecutable)};
});

ipcMain.handle("nexus:model-load", async (event) => {
  assertTrustedSender(event);
  if (!selectedModelPath) throw new Error("Сначала выбери GGUF-модель");
  if (localModelRuntime?.getStatus().generating) throw new Error("Модель сейчас выполняет задачу");
  // The Windows installer ships a pinned CPU llama.cpp runtime. A manually
  // selected executable remains an optional override for advanced users.
  const bundledRuntime = path.join(process.resourcesPath || app.getAppPath(), "llama-runtime", "llama-cli.exe");
  let executable = selectedLlamaExecutable;
  if (!executable) {
    try {
      const stat = await fs.lstat(bundledRuntime);
      if (!stat.isFile() || stat.isSymbolicLink()) throw new Error("not a regular executable");
      executable = await fs.realpath(bundledRuntime);
    } catch (_) {
      throw new Error("В комплекте Windows не найден llama-cli.exe. Переустанови NEXUS DEV или выбери совместимый llama-cli.exe вручную.");
    }
  }
  if (localModelRuntime?.getStatus().generating) throw new Error("Модель сейчас выполняет задачу");
  const tokenSettings = chooseTokenSettings({ totalRamBytes: os.totalmem(), freeRamBytes: os.freemem() });
  const runtime = createWindowsLlamaRuntime({
    modelPath: selectedModelPath,
    executable: executable,
    contextSize: tokenSettings.contextSize,
    outputTokens: 2048,
    timeoutMs: 120000
  });
  const loaded = await runtime.loadModel();
  localModelRuntime = runtime;
  return {ready: true, name: loaded.name, sizeBytes: loaded.sizeBytes, version: loaded.version};
});

ipcMain.handle("nexus:model-generate", async (event, prompt) => {
  assertTrustedSender(event);
  if (!localModelRuntime) throw new Error("Сначала проверь GGUF-модель");
  if (typeof prompt !== "string" || !prompt.trim() || prompt.length > 12000) {
    throw new Error("Запрос должен содержать от 1 до 12 000 символов");
  }
  if (activeGenerationController) throw new Error("Генерация уже выполняется");
  const controller = new AbortController();
  activeGenerationController = controller;
  try {
    const tokenSettings = chooseTokenSettings({ totalRamBytes: os.totalmem(), freeRamBytes: os.freemem(), promptChars: prompt.length, task: prompt });
    return await localModelRuntime.generate(prompt, { signal: controller.signal, maxTokens: tokenSettings.outputTokens });
  }
  finally { if (activeGenerationController === controller) activeGenerationController = null; }
});

ipcMain.handle("nexus:model-cancel", (event) => {
  assertTrustedSender(event);
  if (!activeGenerationController) return {canceled: false};
  activeGenerationController.abort();
  return {canceled: true};
});

ipcMain.handle("nexus:model-unload", async (event) => {
  assertTrustedSender(event);
  if (!localModelRuntime) return {unloaded: true, existed: false};
  const result = await localModelRuntime.unloadModel();
  localModelRuntime = null;
  return {...result, existed: true};
});

ipcMain.handle("nexus:model-status", (event) => {
  assertTrustedSender(event);
  return {
    modelSelected: !!selectedModelPath,
    modelName: selectedModelPath ? path.basename(selectedModelPath) : null,
    runtimeSelected: !!selectedLlamaExecutable,
    runtimeName: selectedLlamaExecutable ? path.basename(selectedLlamaExecutable) : null,
    ...(localModelRuntime ? localModelRuntime.getStatus() : {ready: false, generating: false, offline: true, networkAllowed: false})
  };
});

ipcMain.handle("nexus:platform-info", (event) => {
  assertTrustedSender(event);
  return {platform: process.platform, arch: process.arch, version: app.getVersion(), desktop: true};
});

ipcMain.handle("nexus:system-profile", async (event) => {
  assertTrustedSender(event);
  const cpuList = os.cpus();
  const userDataPath = app.getPath("userData");
  let freeDiskBytes = null;
  try {
    const disk = await fs.statfs(userDataPath);
    freeDiskBytes = Number(disk.bavail) * Number(disk.bsize);
  } catch (_) {
    // Disk capacity is optional; report it as unavailable rather than guessing.
  }
  const totalRamBytes = os.totalmem();
  const availableRamBytes = os.freemem();
  const cpuCores = cpuList.length || 1;
  let recommendedModel = "fast";
  let recommendationReason = "Для стабильной работы на этом ПК начни с компактной модели.";
  if (totalRamBytes >= 32 * 1024 ** 3 && availableRamBytes >= 16 * 1024 ** 3 && cpuCores >= 8) {
    recommendedModel = "pro";
    recommendationReason = "У ПК достаточно оперативной памяти и ядер CPU для модели 7B.";
  } else if (totalRamBytes >= 16 * 1024 ** 3 && availableRamBytes >= 8 * 1024 ** 3 && cpuCores >= 6) {
    recommendedModel = "balanced";
    recommendationReason = "Конфигурация ПК подходит для сбалансированной модели 3B.";
  }
  if (freeDiskBytes !== null && freeDiskBytes < 6 * 1024 ** 3) {
    recommendedModel = "fast";
    recommendationReason = "На системном диске мало свободного места. Освободи место перед загрузкой крупной GGUF-модели.";
  }
  return {
    ok: true,
    device: os.hostname(),
    platform: process.platform,
    osVersion: os.release(),
    architecture: process.arch,
    cpuModel: cpuList[0]?.model || "Не определён",
    cpuCores,
    totalRamBytes,
    availableRamBytes,
    freeDiskBytes,
    recommendedModel,
    recommendationReason
  };
});

ipcMain.handle("nexus:select-workspace", async (event) => {
  assertTrustedSender(event);
  if (activeSnapshot || snapshotCreationInProgress || snapshotCleanupInProgress) throw new Error("Сначала заверши подготовку или удали временную копию проекта перед сменой рабочей папки");
  const result = await dialog.showOpenDialog(mainWindow, {
    title: "Выбери папку проекта",
    properties: ["openDirectory", "createDirectory"]
  });
  if (result.canceled || !result.filePaths[0]) return {canceled: true};
  if (activeSnapshot || snapshotCreationInProgress || snapshotCleanupInProgress) {
    throw new Error("Временная копия проекта появилась во время выбора папки. Удали её и повтори выбор.");
  }
  const selected = path.resolve(result.filePaths[0]);
  const selectedBefore = await fs.lstat(selected, {bigint: true});
  if (!selectedBefore.isDirectory() || selectedBefore.isSymbolicLink()) {
    throw new Error("Рабочая папка должна быть обычным каталогом, а не символической ссылкой или junction");
  }
  const canonicalSelected = await fs.realpath(selected);
  const selectedAfter = await fs.lstat(canonicalSelected, {bigint: true});
  if (!selectedAfter.isDirectory() || selectedAfter.isSymbolicLink() ||
      selectedBefore.dev !== selectedAfter.dev || selectedBefore.ino !== selectedAfter.ino) {
    throw new Error("Рабочая папка изменилась во время выбора");
  }
  selectedWorkspace = canonicalSelected;
  return {canceled: false, name: path.basename(selected), path: selected};
});

function resolveWorkspacePath(relativePath) {
  if (!selectedWorkspace) throw new Error("Сначала выбери папку проекта");
  if (typeof relativePath !== "string" || !relativePath.trim() ||
      path.isAbsolute(relativePath) || path.win32.isAbsolute(relativePath) ||
      relativePath.includes("\0") || /[\x00-\x1f\x7f]/.test(relativePath)) {
    throw new Error("Некорректный относительный путь");
  }
  const segments = relativePath.split(/[\\/]/);
  if (segments.some(segment => !segment || segment === "." || segment === ".." ||
      segment.includes(":") || /[. ]$/.test(segment) ||
      /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(segment))) {
    throw new Error("Путь содержит недопустимый компонент");
  }
  const root = path.resolve(selectedWorkspace);
  const target = path.resolve(root, relativePath);
  const relative = path.relative(root, target);
  if (!relative || relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    if (!relative) return root;
    throw new Error("Путь выходит за пределы рабочей папки");
  }
  return target;
}

async function assertInsideWorkspace(target) {
  const root = await fs.realpath(selectedWorkspace);
  const actual = await fs.realpath(target);
  const relative = path.relative(root, actual);
  if (relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new Error("Доступ за пределы рабочей папки запрещён");
  }
  return actual;
}

ipcMain.handle("nexus:workspace-list", async (event, relativePath = ".") => {
  assertTrustedSender(event);
  const directory = relativePath === "." ? selectedWorkspace : resolveWorkspacePath(relativePath);
  const safeDirectory = await assertInsideWorkspace(directory);
  const entries = await fs.readdir(safeDirectory, {withFileTypes: true});
  const result = [];
  for (const entry of entries) {
    if (entry.isSymbolicLink()) continue;
    const fullPath = path.join(safeDirectory, entry.name);
    // lstat is deliberate: stat would follow a symlink swapped in after readdir.
    const stat = await fs.lstat(fullPath);
    if (stat.isSymbolicLink() || (!stat.isDirectory() && !stat.isFile())) continue;
    result.push({name: entry.name, type: stat.isDirectory() ? "directory" : "file", size: stat.isFile() ? stat.size : null});
  }
  return result;
});

function sameWorkspaceFile(before, after) {
  return before.isFile() && after.isFile() &&
    before.dev === after.dev && before.ino === after.ino &&
    before.nlink === after.nlink && before.size === after.size &&
    before.mtimeMs === after.mtimeMs && before.ctimeMs === after.ctimeMs;
}

ipcMain.handle("nexus:workspace-read", async (event, relativePath) => {
  assertTrustedSender(event);
  const target = resolveWorkspacePath(relativePath);
  const safeTarget = await assertInsideWorkspace(target);
  const before = await fs.lstat(safeTarget);
  if (!before.isFile() || before.isSymbolicLink() || before.nlink > 1 || before.size > 1024 * 1024) {
    throw new Error("Файл не является безопасным обычным файлом или превышает 1 МБ");
  }
  const flags = fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0);
  const handle = await fs.open(safeTarget, flags);
  let data;
  try {
    const opened = await handle.stat();
    if (!sameWorkspaceFile(before, opened)) throw new Error("Файл изменился перед чтением");
    data = await handle.readFile();
    const after = await handle.stat();
    if (!sameWorkspaceFile(opened, after) || data.length > 1024 * 1024) {
      throw new Error("Файл изменился во время чтения");
    }
  } finally {
    await handle.close();
  }
  if (data.includes(0)) throw new Error("Бинарные файлы нельзя открывать в текстовом редакторе");
  let content;
  try {
    content = new TextDecoder("utf-8", {fatal: true}).decode(data);
  } catch (_) {
    throw new Error("Файл не является корректным UTF-8 текстом");
  }
  return {path: relativePath, content};
});

ipcMain.handle("nexus:workspace-write", async (event, relativePath, content) => {
  assertTrustedSender(event);
  if (typeof content !== "string" || Buffer.byteLength(content, "utf8") > 1024 * 1024) {
    throw new Error("Размер текстового файла должен быть не более 1 МБ");
  }
  const target = resolveWorkspacePath(relativePath);
  const parent = await assertInsideWorkspace(path.dirname(target));
  const safeTarget = path.join(parent, path.basename(target));
  const parentAfter = await fs.realpath(path.dirname(safeTarget));
  if (parentAfter !== parent) throw new Error("Родительская папка проекта изменилась перед записью");
  const result = await writeWorkspaceFileAtomic(safeTarget, parent, content);
  return {...result, path: relativePath};
});


async function exists(target) {
  try { await fs.access(target); return true; } catch (_) { return false; }
}

ipcMain.handle("nexus:toolchain-check", async (event) => {
  assertTrustedSender(event);
  const javaHome = process.env.JAVA_HOME || "";
  const sdkRoot = process.env.ANDROID_SDK_ROOT || process.env.ANDROID_HOME ||
    (process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, "Android", "Sdk") : "");
  const javaReleasePath = javaHome ? path.join(javaHome, "release") : "";
  let javaVersion = null;
  if (javaReleasePath && await exists(javaReleasePath)) {
    const release = await fs.readFile(javaReleasePath, "utf8");
    javaVersion = (release.match(/^JAVA_VERSION="([^"]+)"/m) || [])[1] || null;
  }
  const wrapper = selectedWorkspace ? path.join(selectedWorkspace, "gradlew.bat") : "";
  const wrapperUnix = selectedWorkspace ? path.join(selectedWorkspace, "gradlew") : "";
  const hasWrapper = !!(wrapper && (await exists(wrapper) || await exists(wrapperUnix)));
  const platformsPath = sdkRoot ? path.join(sdkRoot, "platforms") : "";
  const buildToolsPath = sdkRoot ? path.join(sdkRoot, "build-tools") : "";
  const platformEntries = platformsPath && await exists(platformsPath) ? await fs.readdir(platformsPath) : [];
  const buildToolEntries = buildToolsPath && await exists(buildToolsPath) ? await fs.readdir(buildToolsPath) : [];
  const javaReady = !!(javaHome && javaVersion);
  const sdkReady = !!(sdkRoot && platformEntries.some(x => /^android-[0-9]+$/.test(x)) && buildToolEntries.length);
  return {
    checked: true,
    java: {ready: javaReady, version: javaVersion, configured: !!javaHome},
    androidSdk: {ready: sdkReady, configured: !!sdkRoot, platforms: platformEntries.filter(x => /^android-[0-9]+$/.test(x)).sort(), buildTools: buildToolEntries.sort()},
    gradleWrapper: {ready: hasWrapper, workspaceSelected: !!selectedWorkspace},
    ready: javaReady && sdkReady && hasWrapper,
    executionStarted: false
  };
});


const PREFLIGHT_LIMITS = Object.freeze({maxEntries: 15000, maxDepth: 64, maxTotalBytes: 300 * 1024 * 1024, maxFileBytes: 50 * 1024 * 1024});
const PREFLIGHT_IGNORED_DIRS = new Set([".git", ".gradle", ".idea", "build", "node_modules"]);

ipcMain.handle("nexus:sandbox-capability", async (event) => {
  assertTrustedSender(event);
  return probeSandboxCapability();
});

ipcMain.handle("nexus:workspace-preflight", async (event) => {
  assertTrustedSender(event);
  if (!selectedWorkspace) throw new Error("Сначала выбери папку проекта");
  const rootBefore = await fs.lstat(selectedWorkspace, {bigint: true});
  if (!rootBefore.isDirectory() || rootBefore.isSymbolicLink()) {
    throw new Error("Рабочая папка больше не является обычным каталогом");
  }
  const root = await fs.realpath(selectedWorkspace);
  const rootResolved = await fs.lstat(root, {bigint: true});
  if (!rootResolved.isDirectory() || rootResolved.isSymbolicLink() ||
      rootBefore.dev !== rootResolved.dev || rootBefore.ino !== rootResolved.ino) {
    throw new Error("Рабочая папка изменилась перед проверкой");
  }
  const blockers = [];
  let entriesSeen = 0;
  let files = 0;
  let totalBytes = 0;
  const found = new Set();

  async function inspectDirectory(directory, relativeDirectory = ".", depth = 0) {
    if (depth > PREFLIGHT_LIMITS.maxDepth) {
      blockers.push("Превышена максимальная глубина вложенности проекта");
      return;
    }
    const entries = await fs.readdir(directory, {withFileTypes: true});
    for (const entry of entries) {
      entriesSeen += 1;
      if (entriesSeen > PREFLIGHT_LIMITS.maxEntries) {
        blockers.push("Превышен лимит количества элементов проекта");
        return;
      }
      const fullPath = path.join(directory, entry.name);
      const relativePath = relativeDirectory === "." ? entry.name : path.join(relativeDirectory, entry.name);
      const stat = await fs.lstat(fullPath);
      if (stat.isSymbolicLink()) {
        blockers.push("Обнаружена символическая ссылка или junction: " + relativePath);
        continue;
      }
      if (stat.isDirectory()) {
        if (PREFLIGHT_IGNORED_DIRS.has(entry.name)) continue;
        const actual = await fs.realpath(fullPath);
        const rel = path.relative(root, actual);
        if (rel === ".." || rel.startsWith(".." + path.sep) || path.isAbsolute(rel)) {
          blockers.push("Путь каталога выходит за пределы проекта: " + relativePath);
          continue;
        }
        await inspectDirectory(actual, relativePath, depth + 1);
        if (entriesSeen > PREFLIGHT_LIMITS.maxEntries) return;
        continue;
      }
      if (!stat.isFile()) {
        blockers.push("Обнаружен неподдерживаемый тип элемента: " + relativePath);
        continue;
      }
      if (stat.nlink > 1) {
        blockers.push("Обнаружен файл с жёсткими ссылками: " + relativePath);
        continue;
      }
      files += 1;
      totalBytes += stat.size;
      found.add(relativePath.replace(/\\/g, "/"));
      if (stat.size > PREFLIGHT_LIMITS.maxFileBytes) blockers.push("Файл превышает 50 МБ: " + relativePath);
      if (totalBytes > PREFLIGHT_LIMITS.maxTotalBytes) {
        blockers.push("Общий размер проекта превышает 300 МБ");
        return;
      }
    }
  }

  await inspectDirectory(root);
  const rootAfter = await fs.lstat(root, {bigint: true});
  if (rootBefore.dev !== rootAfter.dev || rootBefore.ino !== rootAfter.ino ||
      rootBefore.size !== rootAfter.size || rootBefore.mtimeNs !== rootAfter.mtimeNs ||
      rootBefore.ctimeNs !== rootAfter.ctimeNs) {
    blockers.push("Корневая папка проекта изменилась во время проверки");
  }
  const hasSettings = found.has("settings.gradle") || found.has("settings.gradle.kts");
  const hasRootBuild = found.has("build.gradle") || found.has("build.gradle.kts");
  const hasAppBuild = found.has("app/build.gradle") || found.has("app/build.gradle.kts");
  const hasWrapper = found.has("gradlew.bat") || found.has("gradlew");
  const hasWrapperJar = found.has("gradle/wrapper/gradle-wrapper.jar");
  const hasWrapperProperties = found.has("gradle/wrapper/gradle-wrapper.properties");
  if (!hasSettings) blockers.push("Не найден settings.gradle или settings.gradle.kts");
  if (!hasRootBuild && !hasAppBuild) blockers.push("Не найден build.gradle в корне или модуле app");
  if (!hasWrapper) blockers.push("Не найден Gradle Wrapper (gradlew.bat/gradlew)");
  if (!hasWrapperJar) blockers.push("Не найден gradle/wrapper/gradle-wrapper.jar");
  if (!hasWrapperProperties) blockers.push("Не найден gradle/wrapper/gradle-wrapper.properties");

  return {
    checked: true, files, entriesSeen, totalBytes, limits: PREFLIGHT_LIMITS,
    checks: {hasSettings, hasRootBuild, hasAppBuild, hasWrapper, hasWrapperJar, hasWrapperProperties},
    blockers: [...new Set(blockers)], structurallyReady: blockers.length === 0,
    executionStarted: false, stagingStarted: false
  };
});

ipcMain.handle("nexus:workspace-snapshot", async (event) => {
  assertTrustedSender(event);
  if (!selectedWorkspace) throw new Error("Сначала выбери папку проекта");
  if (activeSnapshot || snapshotCreationInProgress || snapshotCleanupInProgress) {
    throw new Error("Подготовка или очистка временной копии уже выполняется либо копия уже существует");
  }
  snapshotCreationInProgress = true;
  try {
    const workspaceAtStart = selectedWorkspace;
    snapshotRoot = path.join(app.getPath("temp"), "nexus-dev-snapshots");
    await fs.mkdir(snapshotRoot, {recursive: true});
    const realRoot = await fs.realpath(snapshotRoot);
    const destination = path.join(realRoot, randomUUID());
    const result = await createWorkspaceSnapshot(workspaceAtStart, destination);
    if (selectedWorkspace !== workspaceAtStart) {
      await fs.rm(result.destination, {recursive: true, force: true});
      throw new Error("Рабочая папка изменилась во время подготовки копии");
    }
    activeSnapshot = result.destination;
    activeSnapshotMetadata = result;
    return {
      prepared: true,
      files: result.files,
      entriesSeen: result.entriesSeen,
      totalBytes: result.totalBytes,
      sha256: result.sha256,
      executionStarted: false,
      note: "Создана отдельная временная копия. Команды и сборка не запускались."
    };
  } finally {
    snapshotCreationInProgress = false;
    if (quitAfterSnapshotOperation) {
      quitAfterSnapshotOperation = false;
      app.quit();
    }
  }
});

ipcMain.handle("nexus:build-policy-check", async (event, confirmed = false) => {
  assertTrustedSender(event);
  if (typeof confirmed !== "boolean") throw new Error("Некорректное подтверждение");
  if (snapshotCreationInProgress || snapshotCleanupInProgress) throw new Error("Подготовка или очистка временной копии ещё не завершена");
  let snapshot = activeSnapshotMetadata ? {
    source: activeSnapshotMetadata.source,
    sha256: activeSnapshotMetadata.sha256,
    detached: activeSnapshotMetadata.detached,
    executionStarted: activeSnapshotMetadata.executionStarted,
    integrityVerified: false
  } : null;
  if (snapshot && activeSnapshot) {
    try {
      const actual = await hashWorkspaceSnapshot(activeSnapshot);
      snapshot.integrityVerified = actual.sha256 === snapshot.sha256;
    } catch (_) {
      snapshot.integrityVerified = false;
    }
  }
  const sandbox = await probeSandboxCapability();
  const consent = confirmed && snapshot && selectedWorkspace ? {
    confirmed: true,
    task: "assembleDebug",
    workspacePath: selectedWorkspace,
    snapshotSha256: snapshot.sha256,
    authorizationId: randomUUID(),
    expiresAt: Date.now() + 5 * 60 * 1000
  } : null;
  const decision = evaluateBuildPolicy({
    task: "assembleDebug", snapshot, consent, sandbox, networkAccess: false
  });
  return {
    ...decision,
    sandboxAvailable: sandbox.available === true,
    isolationVerified: sandbox.isolationVerified === true,
    authorizationCreated: !!consent,
    note: "Это только проверка допуска. Исполнение Gradle и запуск команд не выполняются."
  };
});

ipcMain.handle("nexus:workspace-snapshot-cleanup", async (event) => {
  assertTrustedSender(event);
  if (snapshotCreationInProgress || snapshotCleanupInProgress) throw new Error("Подготовка или очистка временной копии уже выполняется");
  if (!activeSnapshot) return {cleaned: true, existed: false};
  snapshotCleanupInProgress = true;
  try {
    const root = await fs.realpath(snapshotRoot);
    const target = path.resolve(activeSnapshot);
    if (path.dirname(target) !== root) throw new Error("Отказ очистки: временная папка не прошла проверку пути");
    await fs.rm(target, {recursive: true, force: true});
    activeSnapshot = null;
    activeSnapshotMetadata = null;
    return {cleaned: true, existed: true};
  } finally {
    snapshotCleanupInProgress = false;
    if (quitAfterSnapshotOperation) {
      quitAfterSnapshotOperation = false;
      app.quit();
    }
  }
});

ipcMain.handle("nexus:workspace-status", (event) => {
  assertTrustedSender(event);
  return selectedWorkspace
    ? {state: "selected", name: path.basename(selectedWorkspace)}
    : {state: "not-selected"};
});

let androidBuilderSetupInProgress = false;

ipcMain.handle("nexus:android-builder-prepare", async (event) => {
  assertTrustedSender(event);
  if (process.platform !== "win32") throw new Error("Подготовка Docker-среды доступна только в Windows");
  if (androidBuilderSetupInProgress || androidBuildInProgress) {
    throw new Error("Подготовка среды или сборка Android уже выполняется");
  }

  const resourceRoot = app.isPackaged
    ? path.join(process.resourcesPath, "agent-core")
    : path.join(__dirname, "../agent-core");
  const scriptPath = path.join(resourceRoot, "build-android-builder.ps1");
  const dockerfilePath = path.join(resourceRoot, "Dockerfile.android-builder");
  const warmupPath = path.join(resourceRoot, "builder-warmup");

  for (const candidate of [scriptPath, dockerfilePath, warmupPath]) {
    const info = await fs.lstat(candidate);
    if (info.isSymbolicLink() || (!info.isFile() && !info.isDirectory())) {
      throw new Error("Файл подготовки Android-среды не прошёл проверку целостности");
    }
  }
  const root = await fs.realpath(resourceRoot);
  const script = await fs.realpath(scriptPath);
  const relativeScript = path.relative(root, script);
  if (relativeScript.startsWith("..") || path.isAbsolute(relativeScript)) {
    throw new Error("Скрипт подготовки вышел за пределы каталога приложения");
  }

  androidBuilderSetupInProgress = true;
  const powershell = process.env.SystemRoot
    ? path.join(process.env.SystemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe")
    : "powershell.exe";
  const maxLogBytes = 96 * 1024;
  let logs = "";
  const appendLog = (chunk) => {
    logs += chunk.toString("utf8");
    if (Buffer.byteLength(logs, "utf8") > maxLogBytes) {
      logs = Buffer.from(logs, "utf8").subarray(-maxLogBytes).toString("utf8");
    }
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send("nexus:android-builder-progress", {
        state: "preparing",
        message: chunk.toString("utf8").slice(-2000)
      });
    }
  };

  try {
    const result = await new Promise((resolve, reject) => {
      const child = spawn(powershell, [
        "-NoProfile",
        "-ExecutionPolicy", "Bypass",
        "-File", script
      ], {
        cwd: root,
        windowsHide: true,
        shell: false,
        stdio: ["ignore", "pipe", "pipe"]
      });
      let settled = false;
      const finish = (error, exitCode) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (error) reject(error);
        else resolve(exitCode);
      };
      child.stdout.on("data", appendLog);
      child.stderr.on("data", appendLog);
      child.on("error", error => finish(error));
      child.on("close", code => finish(null, code));
      const timer = setTimeout(() => {
        try { child.kill("SIGTERM"); } catch (_) {}
        finish(new Error("Подготовка Docker-образа превысила лимит 45 минут"));
      }, 45 * 60 * 1000);
      if (timer.unref) timer.unref();
    });
    if (result !== 0) {
      return {ok: false, exitCode: result, logs, error: "Не удалось подготовить локальную среду сборки."};
    }
    return {ok: true, exitCode: 0, logs, image: "nexus-android-builder:offline"};
  } finally {
    androidBuilderSetupInProgress = false;
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send("nexus:android-builder-progress", {
        state: "finished",
        message: "Подготовка среды завершена."
      });
    }
  }
});

let androidBuildInProgress = false;
let androidBuildService = null;

ipcMain.handle("nexus:android-project-build", async (event, proposal, approved) => {
  assertTrustedSender(event);
  if (approved !== true) throw new Error("Сборка отменена: требуется отдельное подтверждение пользователя");
  if (androidBuilderSetupInProgress || androidBuildInProgress) throw new Error("Подготовка среды или сборка Android-проекта уже выполняется");
  if (!proposal || typeof proposal !== "object" || Array.isArray(proposal)) {
    throw new Error("Некорректное описание Android-проекта");
  }
  if (Buffer.byteLength(JSON.stringify(proposal), "utf8") > 5 * 1024 * 1024) {
    throw new Error("Описание проекта превышает безопасный лимит 5 МБ");
  }

  androidBuildInProgress = true;
  try {
    if (!androidBuildService) {
      const servicePath = app.isPackaged
        ? path.join(process.resourcesPath, "agent-core", "android-build-service.js")
        : path.join(__dirname, "../agent-core/android-build-service.js");
      const { createAndroidBuildService } = require(servicePath);
      androidBuildService = createAndroidBuildService();
    }

    const result = await androidBuildService.build(proposal, true);
    if (!result.ok) return result;

    const safeName = String(result.appName || "Android-App")
      .normalize("NFKD")
      .replace(/[^a-zA-Z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 36) || "Android-App";
    const outputPath = path.join(
      app.getPath("downloads"),
      "NEXUS-" + safeName + "-" + Date.now() + ".apk"
    );
    const apk = Buffer.from(result.apkBase64, "base64");
    if (apk.length !== result.apkBytes || apk.length < 4 || apk[0] !== 0x50 || apk[1] !== 0x4b) {
      throw new Error("APK не прошёл повторную проверку перед сохранением");
    }
    await fs.writeFile(outputPath, apk, {flag: "wx"});
    return {
      ok: true,
      stage: "complete",
      appName: result.appName,
      packageName: result.packageName,
      fileCount: result.fileCount,
      apkBytes: apk.length,
      savedPath: outputPath,
      logs: result.logs
    };
  } finally {
    androidBuildInProgress = false;
  }
});


function createWindow() {
  const preload = path.join(__dirname, "preload.cjs");
  const win = new BrowserWindow({
    width: 1440,
    height: 940,
    minWidth: 980,
    minHeight: 680,
    backgroundColor: "#080d18",
    title: "NEXUS DEV",
    autoHideMenuBar: true,
    webPreferences: {
      preload,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false
    }
  });
  mainWindow = win;
  const uiPath = app.isPackaged
    ? path.join(process.resourcesPath, "app-ui", "index.html")
    : path.join(__dirname, "../android/app/src/main/assets/index.html");
  const allowedUiUrl = pathToFileURL(uiPath).href;
  win.webContents.session.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false));
  win.webContents.setWindowOpenHandler(() => ({action: "deny"}));
  win.webContents.on("will-navigate", (event, url) => {
    if (url !== allowedUiUrl) event.preventDefault();
  });
  win.loadURL(allowedUiUrl);
  win.webContents.on("did-finish-load", () => {
    win.webContents.executeJavaScript(`
      (() => {
        const banner = document.createElement("div");
        banner.setAttribute("role", "status");
        banner.style.cssText = "position:sticky;top:0;z-index:99999;padding:9px 16px;background:#102b43;border-bottom:1px solid #20c9f5;color:#dff8ff;font:12px system-ui;text-align:center";
        banner.textContent = "Windows preview · настольная оболочка активна. Локальный AI-движок и инструменты разработки подключаются отдельными проверенными этапами.";
        document.body.prepend(banner);
        document.body.dataset.nexusPlatform = "windows";
        // The shared Android renderer contains camera/Vision controls. Remove the
        // complete camera section from the Windows UI after its Android-only
        // handlers have initialized; desktop permissions are denied separately.
        const cameraPanel = document.getElementById("cameraPanel");
        if (cameraPanel) {
          const cameraView = cameraPanel.closest("#cameraView");
          if (cameraView) cameraView.remove();
          else {
            const cameraHeading = cameraPanel.previousElementSibling;
            cameraPanel.remove();
            if (cameraHeading?.classList.contains("section") &&
                cameraHeading.textContent.trim() === "Камера и визуальный ввод") cameraHeading.remove();
          }
        }
        document.querySelector('[data-nav-target="camera"]')?.remove();
      })();
    `).catch(() => {});
  });
  win.on("closed", () => { if (mainWindow === win) mainWindow = null; });
}

app.whenReady().then(() => {
  app.setAppUserModelId("dev.nexus.desktop");
  createWindow();
  app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on("before-quit", (event) => {
  if (snapshotCreationInProgress || snapshotCleanupInProgress) {
    event.preventDefault();
    quitAfterSnapshotOperation = true;
    return;
  }
  if (!activeSnapshot) return;
  event.preventDefault();
  const target = activeSnapshot;
  snapshotCleanupInProgress = true;
  (async () => {
    try {
      const root = await fs.realpath(snapshotRoot);
      if (path.dirname(path.resolve(target)) === root) {
        await fs.rm(target, {recursive: true, force: true});
      }
    } catch (_) {
      // Leave unexpected paths untouched; cleanup must fail closed.
    } finally {
      activeSnapshot = null;
      activeSnapshotMetadata = null;
      app.quit();
    }
  })();
});
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
