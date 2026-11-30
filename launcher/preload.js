const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("launcher", {
  launch: opts => ipcRenderer.invoke("game:launch", opts),
  info: () => ipcRenderer.invoke("app:info"),
  open: w => ipcRenderer.invoke("app:open", w),
  checkUpdate: () => ipcRenderer.invoke("update:check"),
  ping: () => ipcRenderer.invoke("net:ping"),
  onGameClosed: cb => ipcRenderer.on("game-closed", cb)
});
