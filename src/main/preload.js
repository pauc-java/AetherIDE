/**
 * AetherIDE v1.4.0 Preload Bridge — Safe Electron IPC API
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
    rescanFolder: (rootDir) => ipcRenderer.invoke("fs:rescanFolder", rootDir),
    saveFile: (payload) => ipcRenderer.invoke("fs:saveFile", payload),
    createPlugin: (options) => ipcRenderer.invoke("fs:createPlugin", options)
  },
  rename: {
    preview: (payload) => ipcRenderer.invoke("rename:preview", payload),
    applyDisk: (payload) => ipcRenderer.invoke("rename:applyDisk", payload)
  },
  build: {
    sdkStatus: (projectDir) => ipcRenderer.invoke("build:sdkStatus", projectDir),
    ensureSdk: () => ipcRenderer.invoke("build:ensureSdk"),
    run: (payload) => ipcRenderer.invoke("build:run", payload),
    showInFolder: (filePath) => ipcRenderer.invoke("build:showInFolder", filePath),
    onLog: (cb) => ipcRenderer.on("build:log", (_, line) => cb(line))
  },
  jar: {
    pickAndInspect: () => ipcRenderer.invoke("jar:pickAndInspect"),
    scanFile: (jarPath) => ipcRenderer.invoke("jar:scanFile", jarPath),
    scanProject: (filesMap) => ipcRenderer.invoke("jar:scanProject", filesMap),
    readEntry: (payload) => ipcRenderer.invoke("jar:readEntry", payload),
    decompileClass: (payload) => ipcRenderer.invoke("jar:decompileClass", payload),
    downloadCfr: () => ipcRenderer.invoke("jar:downloadCfr"),
    exportProject: (payload) => ipcRenderer.invoke("jar:exportProject", payload)
  },
  server: {
    pickAndInspect: () => ipcRenderer.invoke("server:pickAndInspect"),
    inspect: (dir) => ipcRenderer.invoke("server:inspect", dir),
    togglePlugin: (payload) => ipcRenderer.invoke("server:togglePlugin", payload),
    saveSettings: (payload) => ipcRenderer.invoke("server:saveSettings", payload),
    genStartScript: (payload) => ipcRenderer.invoke("server:genStartScript", payload),
    deployJar: (payload) => ipcRenderer.invoke("server:deployJar", payload),
    start: (payload) => ipcRenderer.invoke("server:start", payload),
    cmd: (cmd) => ipcRenderer.invoke("server:cmd", cmd),
    stop: () => ipcRenderer.invoke("server:stop"),
    onLog: (cb) => ipcRenderer.on("server:log", (_, line) => cb(line)),
    onExit: (cb) => ipcRenderer.on("server:exit", (_, code) => cb(code))
  },
  music: {
    search: (query) => ipcRenderer.invoke("music:search", query),
    resolve: (query) => ipcRenderer.invoke("music:resolve", query),
    radio: (tag) => ipcRenderer.invoke("music:radio", tag),
    pickTracks: () => ipcRenderer.invoke("music:pickTracks")
  },
  github: {
    status: () => ipcRenderer.invoke("github:status"),
    connectToken: (token) => ipcRenderer.invoke("github:connectToken", token),
    disconnect: () => ipcRenderer.invoke("github:disconnect"),
    publish: (options) => ipcRenderer.invoke("github:publish", options),
    push: (payload) => ipcRenderer.invoke("github:push", payload)
  },
  update: {
    check: () => ipcRenderer.invoke("update:check"),
    install: (payload) => ipcRenderer.invoke("update:install", payload),
    onProgress: (cb) => ipcRenderer.on("update:progress", (_, prog) => cb(prog))
  },
  openExternal: (url) => ipcRenderer.invoke("shell:openExternal", url)
});
