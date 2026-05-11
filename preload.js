const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  notify: (title, body) => ipcRenderer.send('notify', { title, body }),
  setAlwaysOnTop: (value) => ipcRenderer.send('set-always-on-top', value),
  updateTray: (label, tooltip) => ipcRenderer.send('update-tray', { label, tooltip }),
  minimizeWindow: () => ipcRenderer.send('minimize-window'),
  quitApp: () => ipcRenderer.send('quit-app'),
  onTrayAction: (cb) => ipcRenderer.on('tray-action', (_event, action) => cb(action)),
  platform: process.platform,
});
