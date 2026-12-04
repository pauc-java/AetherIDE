const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("installerAPI", {
  minimize: () => ipcRenderer.send("inst:minimize"),
  close: () => ipcRenderer.send("inst:close"),
  openSite: () => ipcRenderer.invoke("inst:openSite"),
  defaults: () => ipcRenderer.invoke("inst:defaults"),
  pickDir: () => ipcRenderer.invoke("inst:pickDir"),
  run: (opts) => ipcRenderer.invoke("inst:run", opts),
  launch: () => ipcRenderer.invoke("inst:launch"),
  onProgress: (cb) => ipcRenderer.on("inst:progress", (_, payload) => cb(payload))
});
