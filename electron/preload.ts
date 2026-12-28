import { contextBridge, ipcRenderer } from 'electron';
import type { EngineSearchRequest, EngineStatusPayload } from './stockfish';

const api = {
  platform: process.platform,
  engine: {
    getStatus: () => ipcRenderer.invoke('engine:getStatus'),
    init: () => ipcRenderer.invoke('engine:init'),
    restart: () => ipcRenderer.invoke('engine:restart'),
    search: (request: EngineSearchRequest) => ipcRenderer.invoke('engine:search', request),
    stop: () => ipcRenderer.invoke('engine:stop'),
    onStatus: (callback: (status: EngineStatusPayload) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, status: EngineStatusPayload) => {
        callback(status);
      };
      ipcRenderer.on('engine:status', listener);
      return () => {
        ipcRenderer.removeListener('engine:status', listener);
      };
    },
  },
  storage: {
    load: () => ipcRenderer.invoke('storage:load'),
    save: (data: unknown) => ipcRenderer.invoke('storage:save', data),
    exportPgn: (pgn: string, defaultFileName?: string) =>
      ipcRenderer.invoke('storage:exportPgn', pgn, defaultFileName),
    importPgn: () => ipcRenderer.invoke('storage:importPgn'),
  },
};

contextBridge.exposeInMainWorld('zChess', api);
