const { app, BrowserWindow, Tray, Menu, ipcMain, shell } = require('electron');
const path = require('path');
const fs = require('fs');

let mainWindow;
let tray;

// File storage path: User Data Directory/muji-notes.json
// On macOS: ~/Library/Application Support/todo-muji/muji-notes.json
const DATA_FILE = path.join(app.getPath('userData'), 'muji-notes.json');

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 380,
    height: 700,
    minWidth: 300,
    minHeight: 400,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false, // Allowed for this local tool
    },
    frame: false,           // Frameless
    transparent: true,      // Transparent for rounded corners/shadows
    resizable: true,        // Allow resizing now!
    hasShadow: false,       // Custom CSS shadow
    icon: path.join(__dirname, '../public/vite.svg')
  });

  // Load App
  const startUrl = process.env.ELECTRON_START_URL || `file://${path.join(__dirname, '../dist/index.html')}`;
  mainWindow.loadURL(startUrl);

  mainWindow.on('close', (event) => {
    if (!app.isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
    return false;
  });
}

function setupIPC() {
  // IPC: Save Data
  ipcMain.handle('save-data', async (event, data) => {
    try {
      fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf-8');
      return { success: true };
    } catch (err) {
      console.error('Save failed:', err);
      return { success: false, error: err.message };
    }
  });

  // IPC: Load Data
  ipcMain.handle('load-data', async () => {
    try {
      if (fs.existsSync(DATA_FILE)) {
        const data = fs.readFileSync(DATA_FILE, 'utf-8');
        return JSON.parse(data);
      }
      return null; // No file yet
    } catch (err) {
      console.error('Load failed:', err);
      return null;
    }
  });
}

function createTray() {
  const iconPath = path.join(__dirname, '../public/vite.svg');
  tray = new Tray(iconPath);
  
  const contextMenu = Menu.buildFromTemplate([
    { label: 'Show Muji Note', click: () => mainWindow.show() },
    { type: 'separator' },
    { label: 'Open Data Folder', click: () => shell.showItemInFolder(DATA_FILE) },
    { type: 'separator' },
    { label: 'Quit', click: () => {
      app.isQuitting = true;
      app.quit();
    }}
  ]);
  
  tray.setToolTip('Muji Note');
  tray.setContextMenu(contextMenu);
  
  tray.on('click', () => mainWindow.show());
}

app.whenReady().then(() => {
  setupIPC(); // Register handlers FIRST
  createWindow();
  createTray();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
    else mainWindow.show();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});