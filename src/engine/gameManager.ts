import { Chess, type Move } from 'chess.js';
import type { Color, GameTermination, MoveRecord, PieceSymbol, Square } from './types';

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const CAPTURE_ORDER: PieceSymbol[] = ['q', 'r', 'b', 'n', 'p'];

const STARTING_COUNTS: Record<PieceSymbol, number> = {
  p: 8,
  n: 2,
  b: 2,
  r: 2,
  q: 1,
  k: 1,
};

export interface TryMoveResult {
  ok: boolean;
  move?: MoveRecord;
  reason?: string;
}

export interface LegalTarget {
  to: Square;
  isCapture: boolean;
  isPromotion: boolean;
}

export interface CapturedMaterial {
  capturedByWhite: PieceSymbol[];
  capturedByBlack: PieceSymbol[];
  whiteMaterialLead: number;
}

export class GameManager {
  private chess: Chess;
  private startFen: string;
  private moveRecords: MoveRecord[] = [];

  constructor(initialFen?: string) {
    this.startFen = initialFen ?? START_FEN;
    this.chess = initialFen ? new Chess(initialFen) : new Chess();
  }

  public reset(fen?: string): void {
    this.startFen = fen ?? START_FEN;
    this.chess = fen ? new Chess(fen) : new Chess();
    this.moveRecords = [];
  }

  public getStartFen(): string {
    return this.startFen;
  }

  public getFen(): string {
    return this.chess.fen();
  }

  public getTurn(): Color {
    return this.chess.turn();
  }

  public getBoard() {
    return this.chess.board();
  }

  public getPiece(square: Square) {
    return this.chess.get(square);
  }

  public getHistory(): MoveRecord[] {
    return [...this.moveRecords];
  }

  public getPlyCount(): number {
    return this.moveRecords.length;
  }

  public isCheck(): boolean {
    return this.chess.isCheck();
  }

  public isCheckmate(): boolean {
    return this.chess.isCheckmate();
  }

  public isStalemate(): boolean {
    return this.chess.isStalemate();
  }

  public isThreefoldRepetition(): boolean {
    return this.chess.isThreefoldRepetition();
  }

  public isInsufficientMaterial(): boolean {
    return this.chess.isInsufficientMaterial();
  }

  public isFiftyMoveDraw(): boolean {
    const maybeMethod = (this.chess as unknown as { isDrawByFiftyMoves?: () => boolean })
      .isDrawByFiftyMoves;
    if (typeof maybeMethod === 'function' && maybeMethod.call(this.chess)) {
      return true;
    }
    const parts = this.chess.fen().split(' ');
    const halfmoveClock = Number.parseInt(parts[4] ?? '0', 10);
    return Number.isFinite(halfmoveClock) && halfmoveClock >= 100;
  }

  public isDraw(): boolean {
    return (
      this.isStalemate() ||
      this.isThreefoldRepetition() ||
      this.isInsufficientMaterial() ||
      this.isFiftyMoveDraw() ||
      this.chess.isDraw()
    );
  }

  public isGameOver(): boolean {
    return this.isCheckmate() || this.isDraw();
  }

  public getTermination(): GameTermination | null {
    if (this.isCheckmate()) {
      const loser = this.getTurn();
      const winner: Color = loser === 'w' ? 'b' : 'w';
      return {
        reason: 'checkmate',
        winner,
        message: `Checkmate — ${winner === 'w' ? 'White' : 'Black'} wins`,
      };
    }
    if (this.isStalemate()) {
      return {
        reason: 'stalemate',
        winner: null,
        message: 'Draw by stalemate',
      };
    }
    if (this.isThreefoldRepetition()) {
      return {
        reason: 'threefold_repetition',
        winner: null,
        message: 'Draw by threefold repetition',
      };
    }
    if (this.isInsufficientMaterial()) {
      return {
        reason: 'insufficient_material',
        winner: null,
        message: 'Draw by insufficient material',
      };
    }
    if (this.isFiftyMoveDraw()) {
      return {
        reason: 'fifty_move_rule',
        winner: null,
        message: 'Draw by the 50-move rule',
      };
    }
    if (this.chess.isDraw()) {
      return {
        reason: 'draw_agreement',
        winner: null,
        message: 'Draw',
      };
    }
    return null;
  }

  public getCheckedKingSquare(): Square | null {
    if (!this.isCheck()) return null;
    const turn = this.getTurn();
    const board = this.chess.board();
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const piece = board[r][f];
        if (piece && piece.type === 'k' && piece.color === turn) {
          return piece.square;
        }
      }
    }
    return null;
  }

  public getLegalTargets(square: Square): LegalTarget[] {
    try {
      const moves = this.chess.moves({ square, verbose: true });
      const seen = new Map<Square, LegalTarget>();
      for (const m of moves) {
        const existing = seen.get(m.to);
        if (!existing) {
          seen.set(m.to, {
            to: m.to,
            isCapture: Boolean(m.captured) || m.flags.includes('e'),
            isPromotion: Boolean(m.promotion),
          });
        }
      }
      return Array.from(seen.values());
    } catch {
      return [];
    }
  }

  public needsPromotion(from: Square, to: Square): boolean {
    const piece = this.chess.get(from);
    if (!piece || piece.type !== 'p') return false;
    const targetRank = to[1];
    if (piece.color === 'w' && targetRank !== '8') return false;
    if (piece.color === 'b' && targetRank !== '1') return false;
    const targets = this.getLegalTargets(from);
    return targets.some((t) => t.to === to && t.isPromotion);
  }

  public tryMove(input: { from: Square; to: Square; promotion?: PieceSymbol }): TryMoveResult {
    const fenBefore = this.chess.fen();
    let executed: Move;
    try {
      executed = this.chess.move({
        from: input.from,
        to: input.to,
        promotion: input.promotion,
      });
    } catch {
      return { ok: false, reason: 'Illegal move' };
    }

    const fenAfter = this.chess.fen();
    const record: MoveRecord = {
      ply: this.moveRecords.length + 1,
      san: executed.san,
      uci: `${executed.from}${executed.to}${executed.promotion ?? ''}`,
      from: executed.from,
      to: executed.to,
      piece: executed.piece,
      color: executed.color,
      captured: executed.captured,
      promotion: executed.promotion,
      fenBefore,
      fenAfter,
    };
    this.moveRecords.push(record);
    return { ok: true, move: record };
  }

  public tryUciMove(uci: string): TryMoveResult {
    const trimmed = uci.trim().toLowerCase();
    if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(trimmed)) {
      return { ok: false, reason: `Invalid UCI move: ${uci}` };
    }
    const from = trimmed.slice(0, 2) as Square;
    const to = trimmed.slice(2, 4) as Square;
    const promotion = trimmed.length === 5 ? (trimmed[4] as PieceSymbol) : undefined;
    return this.tryMove({ from, to, promotion });
  }

  public undo(): MoveRecord | null {
    const undone = this.chess.undo();
    if (!undone) return null;
    return this.moveRecords.pop() ?? null;
  }

  public getFenAtPly(ply: number): string {
    if (ply <= 0) return this.startFen;
    const clamped = Math.min(ply, this.moveRecords.length);
    return this.moveRecords[clamped - 1]?.fenAfter ?? this.startFen;
  }

  public exportPgn(headers?: Record<string, string>): string {
    const temp = new Chess(this.startFen === START_FEN ? undefined : this.startFen);
    if (headers) {
      for (const [k, v] of Object.entries(headers)) {
        temp.header(k, v);
      }
    }
    for (const move of this.moveRecords) {
      temp.move(move.san);
    }
    return temp.pgn({ maxWidth: 80 });
  }

  public loadFenSafe(fen: string): { ok: boolean; error?: string } {
    try {
      const next = new Chess(fen);
      this.chess = next;
      this.startFen = next.fen();
      this.moveRecords = [];
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Invalid FEN string' };
    }
  }

  public loadPgnSafe(pgn: string): {
    ok: boolean;
    error?: string;
    headers?: Record<string, string | null>;
    moves?: MoveRecord[];
    startFen?: string;
  } {
    const cleaned = pgn.trim();
    if (!cleaned) {
      return { ok: false, error: 'PGN text is empty' };
    }
    try {
      const temp = new Chess();
      temp.loadPgn(cleaned);
      const headers = temp.header();
      const rawStart = headers['FEN'] ?? START_FEN;
      const replay = new Chess(rawStart === START_FEN ? undefined : rawStart);
      const verboseMoves = temp.history({ verbose: true });
      const records: MoveRecord[] = [];
      for (let i = 0; i < verboseMoves.length; i++) {
        const vm = verboseMoves[i];
        const fenBefore = replay.fen();
        const applied = replay.move(vm.san);
        const fenAfter = replay.fen();
        records.push({
          ply: i + 1,
          san: applied.san,
          uci: `${applied.from}${applied.to}${applied.promotion ?? ''}`,
          from: applied.from,
          to: applied.to,
          piece: applied.piece,
          color: applied.color,
          captured: applied.captured,
          promotion: applied.promotion,
          fenBefore,
          fenAfter,
        });
      }

      this.chess = replay;
      this.startFen = rawStart;
      this.moveRecords = records;
      return { ok: true, headers, moves: records, startFen: rawStart };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Could not parse PGN' };
    }
  }

  public getCapturedMaterial(fen?: string): CapturedMaterial {
    return computeCapturedMaterial(fen ?? this.chess.fen());
  }
}

export function computeCapturedMaterial(fen: string): CapturedMaterial {
  const chess = new Chess(fen);
  const counts: Record<Color, Record<PieceSymbol, number>> = {
    w: { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 },
    b: { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 },
  };

  for (const row of chess.board()) {
    for (const cell of row) {
      if (cell) {
        counts[cell.color][cell.type] += 1;
      }
    }
  }

  const capturedByWhite: PieceSymbol[] = [];
  const capturedByBlack: PieceSymbol[] = [];

  for (const piece of CAPTURE_ORDER) {
    const missingBlack = Math.max(0, STARTING_COUNTS[piece] - counts.b[piece]);
    const missingWhite = Math.max(0, STARTING_COUNTS[piece] - counts.w[piece]);
    for (let i = 0; i < missingBlack; i++) capturedByWhite.push(piece);
    for (let i = 0; i < missingWhite; i++) capturedByBlack.push(piece);
  }

  let whiteMaterial = 0;
  let blackMaterial = 0;
  for (const piece of CAPTURE_ORDER) {
    whiteMaterial += counts.w[piece] * PIECE_VALUES[piece];
    blackMaterial += counts.b[piece] * PIECE_VALUES[piece];
  }

  return {
    capturedByWhite,
    capturedByBlack,
    whiteMaterialLead: whiteMaterial - blackMaterial,
  };
}

export function uciLineToSan(fen: string, uciMoves: string[], maxMoves = 5): string[] {
  try {
    const replay = new Chess(fen);
    const out: string[] = [];
    for (const uci of uciMoves.slice(0, maxMoves)) {
      if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) break;
      const move = replay.move({
        from: uci.slice(0, 2) as Square,
        to: uci.slice(2, 4) as Square,
        promotion: uci.length === 5 ? (uci[4] as PieceSymbol) : undefined,
      });
      if (!move) break;
      out.push(move.san);
    }
    return out;
  } catch {
    return [];
  }
}
