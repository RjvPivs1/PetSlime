const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktopPet', {
  getManifest: () => ipcRenderer.invoke('pet:manifest'),
  getWindowBounds: () => ipcRenderer.invoke('pet:bounds'),
  getWorkArea: () => ipcRenderer.invoke('pet:work-area'),
  setPosition: (position) => ipcRenderer.invoke('pet:position', position),
  showMenu: () => ipcRenderer.invoke('pet:menu'),
  reportError: (message) => ipcRenderer.invoke('pet:error', message)
});
