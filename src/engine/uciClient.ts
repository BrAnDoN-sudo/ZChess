import { Chess } from 'chess.js';
import type {
  EngineSearchOptions,
  EngineStatus,
  ParsedUciLine,
  ZStrengthConfig,
} from './types';
import { selectBeginnerMoveFromMultiPv } from './ratingEstimator';
import { UciMultiPvCollector } from './uciParser';

export interface AnalyzePositionResult {
  bestMove: string | null;
  ponder: string | null;
  lines: ParsedUciLine[];
  elapsedMs: number;
  aborted: boolean;
}

export interface ComputeZMoveResult {
  uciMove: string | null;
  lines: ParsedUciLine[];
  aborted: boolean;
}

export interface AnalysisClient {
  analyzePosition: (
    fen: string,
    options?: { depth?: number; multiPv?: number; movetimeMs?: number; searchId?: string }
  ) => Promise<AnalyzePositionResult>;
}

const PIECE_VALUES: Record<string, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 0,
};

function hasNativeBridge(): boolean {
  return typeof window !== 'undefined' && Boolean(window.zChess?.engine);
}

/**
 * Lightweight pure-TypeScript fallback used ONLY when previewing the UI
 * outside Electron (no native IPC bridge). Inside the Windows desktop app,
 * Stockfish always handles searches.
 */
function fallbackEvaluateBoard(chess: Chess): number {
  if (chess.isCheckmate()) {
    return chess.turn() === 'w' ? -9900 : 9900;
  }
  if (chess.isDraw()) return 0;

  let score = 0;
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const piece = board[r][f];
      if (!piece) continue;
      const base = PIECE_VALUES[piece.type] ?? 0;
      const centerBonus =
        (piece.type === 'p' || piece.type === 'n' || piece.type === 'b') &&
        r >= 2 && r <= 5 && f >= 2 && f <= 5
          ? 14
          : 0;
      score += piece.color === 'w' ? base + centerBonus : -(base + centerBonus);
    }
  }
  return score;
}

function fallbackSearch(fen: string, multiPv = 3): AnalyzePositionResult {
  const start = Date.now();
  const chess = new Chess(fen);
  const turn = chess.turn();
  const moves = chess.moves({ verbose: true });
  if (moves.length === 0) {
    return { bestMove: null, ponder: null, lines: [], elapsedMs: 0, aborted: false };
  }

  const scored: ParsedUciLine[] = moves.map((move) => {
    chess.move(move);
    const whiteScore = fallbackEvaluateBoard(chess);
    const sideScore = turn === 'w' ? whiteScore : -whiteScore;
    chess.undo();
    return {
      depth: 1,
      multipv: 1,
      score: { type: 'cp', value: sideScore },
      pv: [`${move.from}${move.to}${move.promotion ?? ''}`],
    };
  });

  scored.sort((a, b) => b.score.value - a.score.value);
  const lines = scored.slice(0, Math.max(1, multiPv)).map((l, idx) => ({
    ...l,
    multipv: idx + 1,
  }));

  return {
    bestMove: lines[0]?.pv[0] ?? null,
    ponder: null,
    lines,
    elapsedMs: Date.now() - start,
    aborted: false,
  };
}

class UciClient implements AnalysisClient {
  public async getStatus(): Promise<EngineStatus> {
    if (!hasNativeBridge()) {
      return {
        state: 'ready',
        engineName: 'Browser Preview Fallback',
        binaryPath: null,
        message: 'Running in browser preview mode (Stockfish runs inside the Electron desktop app).',
        isFallback: true,
      };
    }
    return window.zChess!.engine.getStatus();
  }

  public async init(): Promise<EngineStatus> {
    if (!hasNativeBridge()) {
      return this.getStatus();
    }
    return window.zChess!.engine.init();
  }

  public async restart(): Promise<EngineStatus> {
    if (!hasNativeBridge()) {
      return this.getStatus();
    }
    return window.zChess!.engine.restart();
  }

  public async stop(): Promise<void> {
    if (!hasNativeBridge()) return;
    await window.zChess!.engine.stop();
  }

  public onStatus(callback: (status: EngineStatus) => void): () => void {
    if (!hasNativeBridge()) {
      return () => {};
    }
    return window.zChess!.engine.onStatus(callback);
  }

  public async analyzePosition(
    fen: string,
    options?: { depth?: number; multiPv?: number; movetimeMs?: number; searchId?: string }
  ): Promise<AnalyzePositionResult> {
    const multiPv = options?.multiPv ?? 2;
    const depth = options?.depth ?? 12;

    if (!hasNativeBridge()) {
      return fallbackSearch(fen, multiPv);
    }

    const request: EngineSearchOptions = {
      fen,
      depth,
      multiPv,
      movetimeMs: options?.movetimeMs,
      limitStrength: false,
      skillLevel: 20,
      searchId: options?.searchId,
    };

    const result = await window.zChess!.engine.search(request);
    const collector = new UciMultiPvCollector();
    for (const raw of result.infoLines) {
      collector.ingest(raw);
    }

    return {
      bestMove: result.bestMove,
      ponder: result.ponder,
      lines: collector.getLines(),
      elapsedMs: result.elapsedMs,
      aborted: result.aborted,
    };
  }

  public async computeZMove(
    fen: string,
    zConfig: ZStrengthConfig,
    rng: () => number = Math.random
  ): Promise<ComputeZMoveResult> {
    if (!hasNativeBridge()) {
      const fallback = fallbackSearch(fen, zConfig.multiPv);
      const picked =
        !zConfig.useLimitStrength && fallback.lines.length > 1
          ? selectBeginnerMoveFromMultiPv(fallback.lines, zConfig, rng)
          : fallback.bestMove;
      return { uciMove: picked || fallback.bestMove, lines: fallback.lines, aborted: false };
    }

    const request: EngineSearchOptions = {
      fen,
      depth: zConfig.depth,
      movetimeMs: zConfig.movetimeMs,
      multiPv: zConfig.multiPv,
      limitStrength: zConfig.useLimitStrength,
      uciElo: zConfig.useLimitStrength ? zConfig.uciElo : undefined,
      skillLevel: zConfig.useLimitStrength ? undefined : zConfig.skillLevel,
      searchId: `z-move-${Date.now()}`,
    };

    const result = await window.zChess!.engine.search(request);
    if (result.aborted) {
      return { uciMove: null, lines: [], aborted: true };
    }

    const collector = new UciMultiPvCollector();
    for (const raw of result.infoLines) {
      collector.ingest(raw);
    }
    const lines = collector.getLines();

    if (!zConfig.useLimitStrength && lines.length > 0) {
      const chosen = selectBeginnerMoveFromMultiPv(lines, zConfig, rng);
      if (chosen) {
        return { uciMove: chosen, lines, aborted: false };
      }
    }

    return { uciMove: result.bestMove, lines, aborted: false };
  }
}

export const uciClient = new UciClient();
