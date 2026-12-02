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
