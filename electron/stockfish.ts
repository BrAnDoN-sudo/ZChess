import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export interface EngineStatusPayload {
  state: 'idle' | 'initializing' | 'ready' | 'searching' | 'restarting' | 'error';
  engineName: string | null;
  binaryPath: string | null;
  message?: string;
  isFallback?: boolean;
}

export interface EngineSearchRequest {
  fen: string;
  depth?: number;
  movetimeMs?: number;
  multiPv?: number;
  limitStrength?: boolean;
  uciElo?: number;
  skillLevel?: number;
  searchId?: string;
}

export interface EngineSearchResponse {
  bestMove: string | null;
  ponder: string | null;
  infoLines: string[];
  engineName: string | null;
  elapsedMs: number;
  aborted: boolean;
  searchId?: string;
}

interface ActiveSearch {
  searchId?: string;
  infoLines: string[];
  startedAt: number;
  aborted: boolean;
  timer: NodeJS.Timeout | null;
  resolve: (res: EngineSearchResponse) => void;
  reject: (err: Error) => void;
}

interface Waiter {
  predicate: (line: string) => boolean;
  resolve: (line: string) => void;
  reject: (err: Error) => void;
  timer: NodeJS.Timeout;
}

interface AppliedOptions {
  multiPv?: number;
  limitStrength?: boolean;
  uciElo?: number;
  skillLevel?: number;
}

export class StockfishService {
  private child: ChildProcessWithoutNullStreams | null = null;
  private stdoutBuffer = '';
  private engineName: string | null = null;
  private status: EngineStatusPayload = {
    state: 'idle',
    engineName: null,
    binaryPath: null,
  };
  private readonly customBinaryPath?: string;
  private readonly onStatusChange?: (status: EngineStatusPayload) => void;
  private waiters: Waiter[] = [];
  private activeSearch: ActiveSearch | null = null;
  private searchChain: Promise<void> = Promise.resolve();
  private latestSearchSeq = 0;
  private appliedOptions: AppliedOptions = {};
  private initPromise: Promise<EngineStatusPayload> | null = null;
  private disposing = false;
  private restartCount = 0;
  private readonly maxAutoRestarts = 3;

  constructor(options?: {
    customBinaryPath?: string;
    onStatusChange?: (status: EngineStatusPayload) => void;
  }) {
    this.customBinaryPath = options?.customBinaryPath;
    this.onStatusChange = options?.onStatusChange;
  }

  public getStatus(): EngineStatusPayload {
    return { ...this.status };
  }

  private setStatus(next: Partial<EngineStatusPayload>): EngineStatusPayload {
    this.status = { ...this.status, ...next };
    this.onStatusChange?.(this.getStatus());
    return this.getStatus();
  }

  public resolveBinaryPath(): string | null {
    const candidates: string[] = [];
    if (this.customBinaryPath) {
      candidates.push(this.customBinaryPath);
    }
    const resourcesPath = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
    if (resourcesPath) {
      candidates.push(path.join(resourcesPath, 'stockfish', 'stockfish.exe'));
    }
    // Dev path relative to dist-electron/stockfish.js
    candidates.push(path.resolve(__dirname, '../electron/bin/stockfish/stockfish.exe'));
    candidates.push(path.resolve(process.cwd(), 'electron/bin/stockfish/stockfish.exe'));

    for (const candidate of candidates) {
      if (candidate && fs.existsSync(candidate)) {
        return candidate;
      }
    }
    return null;
  }

  public async init(): Promise<EngineStatusPayload> {
    if (this.child && (this.status.state === 'ready' || this.status.state === 'searching')) {
      return this.getStatus();
    }
    if (this.initPromise) {
      return this.initPromise;
    }

    this.initPromise = this.performInit().finally(() => {
      this.initPromise = null;
    });
    return this.initPromise;
  }

  private async performInit(): Promise<EngineStatusPayload> {
    this.disposing = false;
    const resolved = this.resolveBinaryPath();

    if (!resolved) {
      return this.setStatus({
        state: 'error',
        engineName: null,
        binaryPath: null,
        message: 'Bundled stockfish.exe was not found. Run "npm run setup:stockfish" to download it.',
      });
    }

    this.setStatus({
      state: 'initializing',
      binaryPath: resolved,
      message: 'Starting Stockfish UCI engine...',
    });

    this.killCurrentProcess();
    this.appliedOptions = {};
    this.stdoutBuffer = '';

    try {
      const child = spawn(resolved, [], {
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
      });
      this.child = child;

      child.stdout.on('data', (chunk: Buffer) => {
        this.handleStdout(chunk.toString('utf8'));
      });

      child.stderr.on('data', (chunk: Buffer) => {
        const text = chunk.toString('utf8').trim();
        if (text) {
          // Keep last stderr snippet only if needed for debugging; avoid noisy errors
          console.warn('[Stockfish stderr]', text);
        }
      });

      child.on('error', (err) => {
        this.handleProcessFailure(`Failed to spawn Stockfish: ${err.message}`);
      });

      child.on('exit', (code, signal) => {
        if (this.child !== child) return;
        this.child = null;
        if (!this.disposing) {
          this.handleProcessFailure(
            `Stockfish exited unexpectedly (code: ${code ?? 'null'}, signal: ${signal ?? 'null'})`
          );
        }
      });

      this.sendRaw('uci');
      await this.waitForLine((line) => line === 'uciok', 8000, 'UCI handshake timed out waiting for uciok');

      const threads = Math.min(4, Math.max(1, Math.floor(os.cpus().length / 2)));
      this.sendRaw(`setoption name Threads value ${threads}`);
      this.sendRaw('setoption name Hash value 64');
      await this.waitReady(8000);

      this.restartCount = 0;
      return this.setStatus({
        state: 'ready',
        engineName: this.engineName ?? 'Stockfish',
        binaryPath: resolved,
        message: 'Stockfish ready',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.killCurrentProcess();
      return this.setStatus({
        state: 'error',
        binaryPath: resolved,
        message,
      });
    }
  }

  public async restart(): Promise<EngineStatusPayload> {
    this.restartCount = 0;
    this.abortActiveSearch();
    this.killCurrentProcess();
    return this.init();
  }

  public async stop(): Promise<void> {
    if (!this.activeSearch || !this.child) return;
    this.activeSearch.aborted = true;
    this.sendRaw('stop');
    await new Promise<void>((resolve) => {
      const timeout = setTimeout(resolve, 1000);
      const check = () => {
        if (!this.activeSearch) {
          clearTimeout(timeout);
          resolve();
        } else {
          setTimeout(check, 25);
        }
      };
      check();
    });
  }

  public search(request: EngineSearchRequest): Promise<EngineSearchResponse> {
    return new Promise<EngineSearchResponse>((resolve, reject) => {
      const seq = ++this.latestSearchSeq;

      // Cancel any currently running search immediately so the new request moves to the front
      if (this.activeSearch && this.child) {
        this.activeSearch.aborted = true;
        this.sendRaw('stop');
      }

      const runTask = async () => {
        if (seq !== this.latestSearchSeq) {
          resolve({
            bestMove: null,
            ponder: null,
            infoLines: [],
            engineName: this.engineName,
            elapsedMs: 0,
            aborted: true,
            searchId: request.searchId,
          });
          return;
        }
        try {
          const result = await this.executeSingleSearch(request);
          resolve(result);
        } catch (err) {
          reject(err instanceof Error ? err : new Error(String(err)));
        }
      };

      this.searchChain = this.searchChain.then(runTask, runTask);
    });
  }

  private async executeSingleSearch(request: EngineSearchRequest): Promise<EngineSearchResponse> {
    if (!this.child || this.status.state === 'error' || this.status.state === 'idle') {
      const status = await this.init();
      if (status.state !== 'ready' && status.state !== 'searching') {
        throw new Error(status.message ?? 'Stockfish engine is not ready');
      }
    }

    if (!this.child) {
      throw new Error('Stockfish process is unavailable');
    }

    // Ensure options are applied cleanly
    const multiPv = Math.max(1, Math.min(8, Math.round(request.multiPv ?? 1)));
    const limitStrength = Boolean(request.limitStrength);
    const uciElo =
      request.uciElo !== undefined
        ? Math.max(1320, Math.min(3190, Math.round(request.uciElo)))
        : undefined;
    const skillLevel =
      request.skillLevel !== undefined
        ? Math.max(0, Math.min(20, Math.round(request.skillLevel)))
        : undefined;

    let optionsChanged = false;

    if (this.appliedOptions.multiPv !== multiPv) {
      this.sendRaw(`setoption name MultiPV value ${multiPv}`);
      this.appliedOptions.multiPv = multiPv;
      optionsChanged = true;
    }

    if (this.appliedOptions.limitStrength !== limitStrength) {
      this.sendRaw(`setoption name UCI_LimitStrength value ${limitStrength ? 'true' : 'false'}`);
      this.appliedOptions.limitStrength = limitStrength;
      optionsChanged = true;
    }

    if (limitStrength && uciElo !== undefined && this.appliedOptions.uciElo !== uciElo) {
      this.sendRaw(`setoption name UCI_Elo value ${uciElo}`);
      this.appliedOptions.uciElo = uciElo;
      optionsChanged = true;
    }

    if (!limitStrength && skillLevel !== undefined && this.appliedOptions.skillLevel !== skillLevel) {
      this.sendRaw(`setoption name Skill Level value ${skillLevel}`);
      this.appliedOptions.skillLevel = skillLevel;
      optionsChanged = true;
    }

    if (optionsChanged) {
      await this.waitReady(6000);
    }

    const safeFen = request.fen.replace(/[\r\n]+/g, ' ').trim();
    const goParts: string[] = ['go'];
    if (request.depth !== undefined && request.depth > 0) {
      goParts.push('depth', String(Math.round(request.depth)));
    }
    if (request.movetimeMs !== undefined && request.movetimeMs > 0) {
      goParts.push('movetime', String(Math.round(request.movetimeMs)));
    }
    if (goParts.length === 1) {
      goParts.push('depth', '10');
    }

    const watchdogMs = Math.max(15000, (request.movetimeMs ?? 5000) + 12000);

    this.setStatus({ state: 'searching', message: 'Analyzing position...' });

    return new Promise<EngineSearchResponse>((resolve, reject) => {
      const active: ActiveSearch = {
        searchId: request.searchId,
        infoLines: [],
        startedAt: Date.now(),
        aborted: false,
        timer: null,
        resolve,
        reject,
      };

      active.timer = setTimeout(() => {
        if (this.activeSearch !== active) return;
        active.aborted = true;
        this.sendRaw('stop');
        setTimeout(() => {
          if (this.activeSearch === active) {
            this.activeSearch = null;
            this.handleProcessFailure('Stockfish search timed out and will be restarted');
            active.reject(new Error('Stockfish search timed out'));
          }
        }, 1500);
      }, watchdogMs);

      this.activeSearch = active;

      try {
        this.sendRaw(`position fen ${safeFen}`);
        this.sendRaw(goParts.join(' '));
      } catch (err) {
        if (active.timer) clearTimeout(active.timer);
        this.activeSearch = null;
        this.setStatus({ state: 'error', message: String(err) });
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    });
  }

  public async dispose(): Promise<void> {
    this.disposing = true;
    this.abortActiveSearch();
    this.rejectAllWaiters(new Error('Engine disposed'));

    const child = this.child;
    if (!child) return;

    try {
      if (!child.killed && child.stdin.writable) {
        child.stdin.write('quit\n');
      }
    } catch {
      // ignore
    }

    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        try {
          child.kill('SIGKILL');
        } catch {
          // ignore
        }
        resolve();
      }, 500);

      child.once('exit', () => {
        clearTimeout(timer);
        resolve();
      });
    });

    this.child = null;
    this.setStatus({ state: 'idle', message: 'Engine stopped' });
  }

  private handleStdout(chunk: string): void {
    this.stdoutBuffer += chunk;
    const lines = this.stdoutBuffer.split(/\r?\n/);
    this.stdoutBuffer = lines.pop() ?? '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;

      if (line.startsWith('id name ')) {
        this.engineName = line.slice('id name '.length).trim();
      }

      // Notify waiters first
      for (let i = this.waiters.length - 1; i >= 0; i--) {
        const waiter = this.waiters[i];
        if (waiter.predicate(line)) {
          clearTimeout(waiter.timer);
          this.waiters.splice(i, 1);
          waiter.resolve(line);
        }
      }

      if (this.activeSearch) {
        if (line.startsWith('info ')) {
          this.activeSearch.infoLines.push(line);
        } else if (line.startsWith('bestmove ')) {
          const active = this.activeSearch;
          this.activeSearch = null;
          if (active.timer) clearTimeout(active.timer);

          const tokens = line.split(/\s+/);
          const rawBest = tokens[1] ?? null;
          const ponderIndex = tokens.indexOf('ponder');
          const ponder = ponderIndex !== -1 && tokens[ponderIndex + 1] ? tokens[ponderIndex + 1] : null;
          const bestMove = rawBest && rawBest !== '(none)' ? rawBest : null;

          this.setStatus({ state: 'ready', engineName: this.engineName ?? 'Stockfish', message: 'Stockfish ready' });
          active.resolve({
            bestMove,
            ponder,
            infoLines: active.infoLines,
            engineName: this.engineName,
            elapsedMs: Date.now() - active.startedAt,
            aborted: active.aborted,
            searchId: active.searchId,
          });
        }
      }
    }
  }

  private sendRaw(command: string): void {
    if (!this.child || !this.child.stdin.writable) {
      throw new Error('Stockfish stdin is not writable');
    }
    this.child.stdin.write(`${command}\n`);
  }

  private waitReady(timeoutMs: number): Promise<string> {
    this.sendRaw('isready');
    return this.waitForLine((line) => line === 'readyok', timeoutMs, 'Timed out waiting for readyok');
  }

  private waitForLine(
    predicate: (line: string) => boolean,
    timeoutMs: number,
    timeoutMessage: string
  ): Promise<string> {
    return new Promise<string>((resolve, reject) => {
      const waiter: Waiter = {
        predicate,
        resolve,
        reject,
        timer: setTimeout(() => {
          const idx = this.waiters.indexOf(waiter);
          if (idx !== -1) this.waiters.splice(idx, 1);
          reject(new Error(timeoutMessage));
        }, timeoutMs),
      };
      this.waiters.push(waiter);
    });
  }

  private abortActiveSearch(): void {
    if (!this.activeSearch) return;
    const active = this.activeSearch;
    this.activeSearch = null;
    if (active.timer) clearTimeout(active.timer);
    active.resolve({
      bestMove: null,
      ponder: null,
      infoLines: active.infoLines,
      engineName: this.engineName,
      elapsedMs: Date.now() - active.startedAt,
      aborted: true,
      searchId: active.searchId,
    });
  }

  private rejectAllWaiters(err: Error): void {
    const waiters = this.waiters.splice(0, this.waiters.length);
    for (const waiter of waiters) {
      clearTimeout(waiter.timer);
      waiter.reject(err);
    }
  }

  private killCurrentProcess(): void {
    const child = this.child;
    this.child = null;
    if (!child) return;
    try {
      child.kill();
    } catch {
      // ignore
    }
  }

  private handleProcessFailure(reason: string): void {
    this.rejectAllWaiters(new Error(reason));
    if (this.activeSearch) {
      const active = this.activeSearch;
      this.activeSearch = null;
      if (active.timer) clearTimeout(active.timer);
      active.reject(new Error(reason));
    }

    if (this.disposing) return;

    if (this.restartCount < this.maxAutoRestarts) {
      this.restartCount += 1;
      const attempt = this.restartCount;
      this.setStatus({
        state: 'restarting',
        message: `${reason}. Restarting engine (${attempt}/${this.maxAutoRestarts})...`,
      });
      setTimeout(() => {
        if (!this.disposing) {
          void this.init();
        }
      }, 400 * attempt);
    } else {
      this.setStatus({
        state: 'error',
        message: `${reason}. Automatic restarts exhausted — please click Retry.`,
      });
    }
  }
}
