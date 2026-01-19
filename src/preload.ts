import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("webvsp", {
  electronVersion: process.versions.electron,
  nodeVersion: process.versions.node,
  windowControls: {
    minimize: () => ipcRenderer.send("window:minimize"),
    maximize: () => ipcRenderer.send("window:maximize"),
    close: () => ipcRenderer.send("window:close")
  },
  file: {
    saveWvsp: (data: string) => ipcRenderer.invoke("file:save-wvsp", data),
    loadWvsp: () => ipcRenderer.invoke("file:load-wvsp"),
    exportStl: (data: ArrayBuffer) => ipcRenderer.invoke("file:export-stl", data),
    exportGlb: (data: ArrayBuffer) => ipcRenderer.invoke("file:export-glb", data)
  },
  getAppInfo: () => ipcRenderer.invoke("app:get-info"),
  openExternal: (url: string) => ipcRenderer.invoke("open:external", url)
});
