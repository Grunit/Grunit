const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("NexusDesktop", Object.freeze({
  getPlatformInfo: () => ipcRenderer.invoke("nexus:platform-info"),
  chooseWorkspace: () => ipcRenderer.invoke("nexus:select-workspace"),
  getWorkspaceStatus: () => ipcRenderer.invoke("nexus:workspace-status")
}));
