import { app, dialog, type BrowserWindow } from 'electron';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';

const DATA_FILENAME = 'z-chess-data.json';

function getDataFilePath(): string {
  return path.join(app.getPath('userData'), DATA_FILENAME);
}

export async function loadAppData(): Promise<unknown | null> {
  const filePath = getDataFilePath();
  if (!fs.existsSync(filePath)) {
    return null;
  }

  try {
    const raw = await fsp.readFile(filePath, 'utf8');
    if (!raw.trim()) return null;
    return JSON.parse(raw) as unknown;
  } catch (err) {
    console.warn('[Storage] Failed to parse saved data, backing up corrupt file:', err);
    const backupPath = `${filePath}.bak-${Date.now()}`;
    try {
      await fsp.rename(filePath, backupPath);
    } catch {
      // ignore backup failure
    }
    return null;
  }
}

export async function saveAppData(data: unknown): Promise<{ ok: boolean; error?: string }> {
  const filePath = getDataFilePath();
  const tempPath = `${filePath}.tmp`;
  const payload = JSON.stringify(data, null, 2);

  try {
    await fsp.mkdir(path.dirname(filePath), { recursive: true });
    await fsp.writeFile(tempPath, payload, 'utf8');
    try {
      await fsp.rename(tempPath, filePath);
    } catch {
      // Windows fallback if rename briefly hits EPERM / antivirus lock
      await fsp.writeFile(filePath, payload, 'utf8');
      await fsp.unlink(tempPath).catch(() => {});
    }
    return { ok: true };
  } catch (err) {
    await fsp.unlink(tempPath).catch(() => {});
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export async function exportPgnDialog(
  win: BrowserWindow | null,
  pgn: string,
  defaultFileName = 'z-chess-game.pgn'
): Promise<{ ok: boolean; filePath?: string; canceled?: boolean; error?: string }> {
  const options = {
    title: 'Export PGN Game',
    defaultPath: defaultFileName,
    filters: [
      { name: 'PGN Chess Games', extensions: ['pgn'] },
      { name: 'All Files', extensions: ['*'] },
    ],
  };

  const result = win
    ? await dialog.showSaveDialog(win, options)
    : await dialog.showSaveDialog(options);

  if (result.canceled || !result.filePath) {
    return { ok: false, canceled: true };
  }

  try {
    await fsp.writeFile(result.filePath, pgn, 'utf8');
    return { ok: true, filePath: result.filePath };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export async function importPgnDialog(
  win: BrowserWindow | null
): Promise<{ ok: boolean; pgn?: string; filePath?: string; canceled?: boolean; error?: string }> {
  const options: Electron.OpenDialogOptions = {
    title: 'Import PGN Game',
    properties: ['openFile'],
    filters: [
      { name: 'PGN Chess Games', extensions: ['pgn', 'txt'] },
      { name: 'All Files', extensions: ['*'] },
    ],
  };

  const result = win
    ? await dialog.showOpenDialog(win, options)
    : await dialog.showOpenDialog(options);

  if (result.canceled || result.filePaths.length === 0) {
    return { ok: false, canceled: true };
  }

  const filePath = result.filePaths[0];
  try {
    const pgn = await fsp.readFile(filePath, 'utf8');
    return { ok: true, pgn, filePath };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}
