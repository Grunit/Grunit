const { app, BrowserWindow, dialog, ipcMain } = require("electron");
const path = require("node:path");
const fs = require("node:fs/promises");
const { pathToFileURL } = require("node:url");

let mainWindow;
let selectedWorkspace = null;

function assertTrustedSender(event) {
  if (!mainWindow || event.sender !== mainWindow.webContents) {
    throw new Error("Untrusted IPC sender");
  }
}

ipcMain.handle("nexus:platform-info", (event) => {
  assertTrustedSender(event);
  return {platform: process.platform, arch: process.arch, version: app.getVersion(), desktop: true};
});

ipcMain.handle("nexus:select-workspace", async (event) => {
  assertTrustedSender(event);
  const result = await dialog.showOpenDialog(mainWindow, {
    title: "Выбери папку проекта",
    properties: ["openDirectory", "createDirectory"]
  });
  if (result.canceled || !result.filePaths[0]) return {canceled: true};
  const selected = path.resolve(result.filePaths[0]);
  const stat = await fs.stat(selected);
  if (!stat.isDirectory()) throw new Error("Выбранный путь не является папкой");
  selectedWorkspace = selected;
  return {canceled: false, name: path.basename(selected), path: selected};
});

function resolveWorkspacePath(relativePath) {
  if (!selectedWorkspace) throw new Error("Сначала выбери папку проекта");
  if (typeof relativePath !== "string" || !relativePath.trim() || path.isAbsolute(relativePath)) {
    throw new Error("Некорректный относительный путь");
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
    const stat = await fs.stat(fullPath);
    result.push({name: entry.name, type: entry.isDirectory() ? "directory" : "file", size: entry.isFile() ? stat.size : null});
  }
  return result;
});

ipcMain.handle("nexus:workspace-read", async (event, relativePath) => {
  assertTrustedSender(event);
  const target = resolveWorkspacePath(relativePath);
  const safeTarget = await assertInsideWorkspace(target);
  const stat = await fs.stat(safeTarget);
  if (!stat.isFile() || stat.size > 1024 * 1024) throw new Error("Файл не является обычным или превышает 1 МБ");
  const data = await fs.readFile(safeTarget);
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
  try {
    const existing = await fs.lstat(safeTarget);
    if (existing.isSymbolicLink() || !existing.isFile()) throw new Error("Запись разрешена только в обычные файлы");
    await assertInsideWorkspace(safeTarget);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  await fs.writeFile(safeTarget, content, {encoding: "utf8", flag: "w"});
  return {saved: true, path: relativePath, bytes: Buffer.byteLength(content, "utf8")};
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

ipcMain.handle("nexus:workspace-status", (event) => {
  assertTrustedSender(event);
  return selectedWorkspace
    ? {state: "selected", name: path.basename(selectedWorkspace)}
    : {state: "not-selected"};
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
        banner.textContent = "Windows preview · настольная оболочка активна. Локальный AI-движок, камера и полный файловый исполнитель будут подключаться отдельными проверенными этапами.";
        document.body.prepend(banner);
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
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
