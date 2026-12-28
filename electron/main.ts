import { app, BrowserWindow, ipcMain } from 'electron';
import path from 'node:path';
import { StockfishService, type EngineSearchRequest } from './stockfish';
import { exportPgnDialog, importPgnDialog, loadAppData, saveAppData } from './storage';

let mainWindow: BrowserWindow | null = null;

const stockfish = new StockfishService({
  onStatusChange: (status) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('engine:status', status);
    }
  },
});

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1080,
    minHeight: 700,
    backgroundColor: '#161512',
    autoHideMenuBar: true,
    show: false,
    title: 'Z Chess',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  const devServerUrl = process.env.VITE_DEV_SERVER_URL;
  if (devServerUrl) {
    void mainWindow.loadURL(devServerUrl);
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

function registerIpcHandlers(): void {
  ipcMain.handle('engine:getStatus', () => stockfish.getStatus());
  ipcMain.handle('engine:init', () => stockfish.init());
  ipcMain.handle('engine:restart', () => stockfish.restart());
  ipcMain.handle('engine:search', (_event, request: EngineSearchRequest) => stockfish.search(request));
  ipcMain.handle('engine:stop', () => stockfish.stop());

  ipcMain.handle('storage:load', () => loadAppData());
  ipcMain.handle('storage:save', (_event, data: unknown) => saveAppData(data));
  ipcMain.handle('storage:exportPgn', (_event, pgn: string, defaultFileName?: string) =>
    exportPgnDialog(mainWindow, pgn, defaultFileName)
  );
  ipcMain.handle('storage:importPgn', () => importPgnDialog(mainWindow));
}

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

app.whenReady().then(() => {
  registerIpcHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

let quitting = false;
app.on('before-quit', (event) => {
  if (!quitting) {
    quitting = true;
    event.preventDefault();
    void stockfish.dispose().finally(() => {
      app.quit();
    });
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
