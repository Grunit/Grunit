const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("NexusDesktop", Object.freeze({
  getPlatformInfo: () => ipcRenderer.invoke("nexus:platform-info"),
  getSystemProfile: () => ipcRenderer.invoke("nexus:system-profile"),
  downloadDefaultModel: (modelId) => ipcRenderer.invoke("nexus:model-download-default", modelId),
  cancelModelDownload: () => ipcRenderer.invoke("nexus:model-download-cancel"),
  onModelDownloadProgress: (callback) => {
    if (typeof callback !== "function") return () => {};
    const listener = (_event, status) => callback(status);
    ipcRenderer.on("nexus:model-download-progress", listener);
    return () => ipcRenderer.removeListener("nexus:model-download-progress", listener);
  },
  selectGgufModel: () => ipcRenderer.invoke("nexus:model-select-gguf"),
  selectLlamaRuntime: () => ipcRenderer.invoke("nexus:model-select-runtime"),
  loadLocalModel: () => ipcRenderer.invoke("nexus:model-load"),
  generateLocalModel: (prompt) => ipcRenderer.invoke("nexus:model-generate", prompt),
  cancelLocalGeneration: () => ipcRenderer.invoke("nexus:model-cancel"),
  unloadLocalModel: () => ipcRenderer.invoke("nexus:model-unload"),
  getLocalModelStatus: () => ipcRenderer.invoke("nexus:model-status"),
  chooseWorkspace: () => ipcRenderer.invoke("nexus:select-workspace"),
  getWorkspaceStatus: () => ipcRenderer.invoke("nexus:workspace-status"),
  checkBuildEnvironment: () => ipcRenderer.invoke("nexus:toolchain-check"),
  buildAndroidProject: (proposal, approved) => ipcRenderer.invoke("nexus:android-project-build", proposal, approved),
  prepareAndroidBuilder: () => ipcRenderer.invoke("nexus:android-builder-prepare"),
  onAndroidBuilderProgress: (callback) => {
    if (typeof callback !== "function") return () => {};
    const listener = (_event, status) => callback(status);
    ipcRenderer.on("nexus:android-builder-progress", listener);
    return () => ipcRenderer.removeListener("nexus:android-builder-progress", listener);
  },
  preflightWorkspace: () => ipcRenderer.invoke("nexus:workspace-preflight"),
  checkSandboxCapability: () => ipcRenderer.invoke("nexus:sandbox-capability"),
  checkBuildPolicy: (confirmed = false) => ipcRenderer.invoke("nexus:build-policy-check", confirmed),
  createWorkspaceSnapshot: () => ipcRenderer.invoke("nexus:workspace-snapshot"),
  cleanupWorkspaceSnapshot: () => ipcRenderer.invoke("nexus:workspace-snapshot-cleanup"),
  listWorkspace: (relativePath = ".") => ipcRenderer.invoke("nexus:workspace-list", relativePath),
  readWorkspaceFile: (relativePath) => ipcRenderer.invoke("nexus:workspace-read", relativePath),
  writeWorkspaceFile: (relativePath, content) => ipcRenderer.invoke("nexus:workspace-write", relativePath, content)
}));
