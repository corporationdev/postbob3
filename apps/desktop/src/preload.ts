import { contextBridge, ipcRenderer } from "electron";

const bridge = {
  getConnection: () => ipcRenderer.invoke("postbob:connection"),
  openExternal: (url: string) =>
    ipcRenderer.invoke("postbob:open-external", url),
};

contextBridge.exposeInMainWorld("postbobDesktop", bridge);
