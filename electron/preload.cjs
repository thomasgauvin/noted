const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("noted", {
  fs: {
    selectDirectory: () => ipcRenderer.invoke("fs:selectDirectory"),
    openLastDirectory: () => ipcRenderer.invoke("fs:openLastDirectory"),
    readFile: (filePath) => ipcRenderer.invoke("fs:readFile", filePath),
    writeFile: (filePath, content) => ipcRenderer.invoke("fs:writeFile", filePath, content),
    writeBinaryFile: (parentPath, fileName, bytes) => ipcRenderer.invoke("fs:writeBinaryFile", parentPath, fileName, bytes),
    createFile: (parentPath, fileName) => ipcRenderer.invoke("fs:createFile", parentPath, fileName),
    createFolder: (parentPath, folderName) => ipcRenderer.invoke("fs:createFolder", parentPath, folderName),
    renameFile: (filePath, newName) => ipcRenderer.invoke("fs:renameFile", filePath, newName),
    renameFolder: (folderPath, newName, newParentPath) => ipcRenderer.invoke("fs:renameFolder", folderPath, newName, newParentPath),
    move: (sourcePath, destinationParentPath, name) => ipcRenderer.invoke("fs:move", sourcePath, destinationParentPath, name),
    delete: (targetPath) => ipcRenderer.invoke("fs:delete", targetPath),
  },
  shell: {
    openExternal: (url) => ipcRenderer.invoke("shell:openExternal", url),
  },
  dialog: {
    confirmDelete: (name) => ipcRenderer.invoke("dialog:confirmDelete", name),
    showError: (message) => ipcRenderer.invoke("dialog:showError", message),
  },
  menu: {
    onAction: (callback) => {
      const listener = (_event, action) => callback(action);
      ipcRenderer.on("menu:action", listener);
      return () => ipcRenderer.removeListener("menu:action", listener);
    },
  },
  settings: {
    get: (key) => ipcRenderer.invoke("settings:get", key),
    set: (key, value) => ipcRenderer.invoke("settings:set", key, value),
    delete: (key) => ipcRenderer.invoke("settings:delete", key),
  },
  google: {
    authenticate: (clientId) => ipcRenderer.invoke("google:authenticate", clientId),
  },
});
