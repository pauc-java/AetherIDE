/**
 * AetherIDE Preload Bridge — Safe Electron IPC API for Renderer
 */
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("aetherAPI", {
  isDesktop: true,
  platform: process.platform,
  window: {
    minimize: () => ipcRenderer.send("win:minimize"),
    maximize: () => ipcRenderer.send("win:maximize"),
    close: () => ipcRenderer.send("win:close")
  },
  system: {
    getJdks: () => ipcRenderer.invoke("system:jdks")
  },
  fs: {
    pickFolder: () => ipcRenderer.invoke("fs:pickFolder"),
    openFolder: () => ipcRenderer.invoke("fs:openFolder"),
    saveFile: (payload) => ipcRenderer.invoke("fs:saveFile", payload),
    createPlugin: (options) => ipcRenderer.invoke("fs:createPlugin", options)
  },
  build: {
    run: (payload) => ipcRenderer.invoke("build:run", payload)
  },
  jar: {
    pickAndInspect: () => ipcRenderer.invoke("jar:pickAndInspect")
  },
  github: {
    status: () => ipcRenderer.invoke("github:status"),
    connectToken: (token) => ipcRenderer.invoke("github:connectToken", token),
    disconnect: () => ipcRenderer.invoke("github:disconnect"),
    publish: (options) => ipcRenderer.invoke("github:publish", options),
    push: (payload) => ipcRenderer.invoke("github:push", payload)
  },
  update: {
    check: () => ipcRenderer.invoke("update:check")
  },
  openExternal: (url) => ipcRenderer.invoke("shell:openExternal", url)
});
