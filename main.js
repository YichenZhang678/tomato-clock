const { app, BrowserWindow, Tray, Menu, nativeImage, ipcMain, Notification } = require('electron');
const path = require('path');

let mainWindow;
let tray;

app.isQuitting = false;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 380,
    height: 620,
    minWidth: 360,
    minHeight: 580,
    resizable: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
    },
    frame: false,
    transparent: false,
    alwaysOnTop: false,
    show: false,
    backgroundColor: '#fff5f7',
    titleBarStyle: 'hidden',
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.on('close', (event) => {
    if (!app.isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });
}

function createTray() {
  // Use a 1x1 transparent PNG as placeholder icon; title carries the visual
  const transparentPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVQI12NgAAIABQAABjE+ibYAAAAASUVORK5CYII=';
  let icon;
  try {
    icon = nativeImage.createFromDataURL(transparentPng);
  } catch {
    icon = nativeImage.createEmpty();
  }

  tray = new Tray(icon);

  if (process.platform === 'darwin') {
    tray.setTitle('🍅 --:--');
  }
  tray.setToolTip('Pomodoro Timer');

  const menu = Menu.buildFromTemplate([
    {
      label: 'Show App',
      click: () => { if (mainWindow) { mainWindow.show(); mainWindow.focus(); } },
    },
    { type: 'separator' },
    {
      label: 'Start / Pause',
      click: () => {
        if (mainWindow) {
          mainWindow.show();
          mainWindow.webContents.send('tray-action', 'toggle');
        }
      },
    },
    {
      label: 'Reset',
      click: () => {
        if (mainWindow) mainWindow.webContents.send('tray-action', 'reset');
      },
    },
    { type: 'separator' },
    {
      label: 'Quit',
      click: () => { app.isQuitting = true; app.quit(); },
    },
  ]);

  tray.setContextMenu(menu);

  tray.on('click', () => {
    if (!mainWindow) return;
    if (mainWindow.isVisible()) {
      mainWindow.focus();
    } else {
      mainWindow.show();
    }
  });
}

app.whenReady().then(() => {
  createWindow();
  createTray();
});

app.on('activate', () => {
  if (mainWindow) mainWindow.show();
});

app.on('window-all-closed', () => {
  // Keep running in tray
});

ipcMain.on('notify', (_event, { title, body }) => {
  if (Notification.isSupported()) {
    new Notification({ title, body }).show();
  }
});

ipcMain.on('set-always-on-top', (_event, value) => {
  if (mainWindow) mainWindow.setAlwaysOnTop(value);
});

ipcMain.on('update-tray', (_event, { label, tooltip }) => {
  if (!tray) return;
  if (process.platform === 'darwin' && label) tray.setTitle(label);
  if (tooltip) tray.setToolTip(tooltip);
});

ipcMain.on('minimize-window', () => {
  if (mainWindow) mainWindow.hide();
});

ipcMain.on('quit-app', () => {
  app.isQuitting = true;
  app.quit();
});
