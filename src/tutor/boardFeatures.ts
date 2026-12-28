import { Chess } from 'chess.js';
import type { Color, PieceSymbol, Square } from '../engine/types';

export type GamePhase = 'opening' | 'middlegame' | 'endgame';

export const PIECE_VALUE: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

export const PIECE_NAMES: Record<PieceSymbol, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
};

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const CENTER_SQUARES = new Set<Square>(['d4', 'e4', 'd5', 'e5']);

export interface BoardPiece {
  square: Square;
  type: PieceSymbol;
  color: Color;
  file: number;
  rank: number;
}

export interface AttackEntry {
  from: Square;
  piece: PieceSymbol;
  color: Color;
}

export interface PositionFeatures {
  fen: string;
  turn: Color;
  phase: GamePhase;
  fullMoveNumber: number;
  inCheck: boolean;
  pieces: BoardPiece[];
  attackMap: Record<Color, Map<Square, AttackEntry[]>>;
  hangingSquares: Record<Color, Square[]>;
  kingSquare: Record<Color, Square | null>;
  materialByColor: Record<Color, number>;
  centerControl: Record<Color, number>;
  undevelopedMinors: Record<Color, Square[]>;
}

export interface MoveImpact {
  san: string;
  uci: string;
  from: Square;
  to: Square;
  piece: PieceSymbol;
  color: Color;
  captured?: PieceSymbol;
  isCastle: boolean;
  isPromotion: boolean;
  givesCheck: boolean;
  givesCheckmate: boolean;
  isFork: boolean;
  forkTargets: Square[];
  isPin: boolean;
  pinTarget?: Square;
  isSkewer: boolean;
  skewerTarget?: Square;
  isDiscoveredCheck: boolean;
  isDevelopment: boolean;
  improvesCenter: boolean;
  isSacrifice: boolean;
  leavesOwnPieceHanging: Square[];
  createsBackRankThreat: boolean;
  pushesPassedPawn: boolean;
  phase: GamePhase;
  themes: string[];
}

function coordsToSquare(file: number, rank: number): Square | null {
  if (file < 0 || file > 7 || rank < 0 || rank > 7) return null;
  return `${FILES[file]}${rank + 1}` as Square;
}

function squareToCoords(sq: Square): { file: number; rank: number } {
  return {
    file: FILES.indexOf(sq[0]),
    rank: Number.parseInt(sq[1], 10) - 1,
  };
}

function computeAttackMap(grid: (BoardPiece | null)[][]): Record<Color, Map<Square, AttackEntry[]>> {
  const maps: Record<Color, Map<Square, AttackEntry[]>> = {
    w: new Map(),
    b: new Map(),
  };

  const addAttack = (color: Color, from: Square, piece: PieceSymbol, toFile: number, toRank: number) => {
    const sq = coordsToSquare(toFile, toRank);
    if (!sq) return;
    const targetMap = maps[color];
    const list = targetMap.get(sq);
    const entry: AttackEntry = { from, piece, color };
    if (list) {
      list.push(entry);
    } else {
      targetMap.set(sq, [entry]);
    }
  };

  const knightOffsets = [
    [-2, -1], [-2, 1], [-1, -2], [-1, 2],
    [1, -2], [1, 2], [2, -1], [2, 1],
  ];
  const kingOffsets = [
    [-1, -1], [-1, 0], [-1, 1],
    [0, -1], [0, 1],
    [1, -1], [1, 0], [1, 1],
  ];
  const bishopDirs = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  const rookDirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];

  const traceSlider = (p: BoardPiece, dirs: number[][]) => {
    for (const [df, dr] of dirs) {
      let f = p.file + df;
      let r = p.rank + dr;
      while (f >= 0 && f <= 7 && r >= 0 && r <= 7) {
        addAttack(p.color, p.square, p.type, f, r);
        if (grid[r][f] !== null) break;
        f += df;
        r += dr;
      }
    }
  };

  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const p = grid[r][f];
      if (!p) continue;
      if (p.type === 'p') {
        const dir = p.color === 'w' ? 1 : -1;
        addAttack(p.color, p.square, 'p', f - 1, r + dir);
        addAttack(p.color, p.square, 'p', f + 1, r + dir);
      } else if (p.type === 'n') {
        for (const [df, dr] of knightOffsets) {
          addAttack(p.color, p.square, 'n', f + df, r + dr);
        }
      } else if (p.type === 'k') {
        for (const [df, dr] of kingOffsets) {
          addAttack(p.color, p.square, 'k', f + df, r + dr);
        }
      } else if (p.type === 'b') {
        traceSlider(p, bishopDirs);
      } else if (p.type === 'r') {
        traceSlider(p, rookDirs);
      } else if (p.type === 'q') {
        traceSlider(p, [...bishopDirs, ...rookDirs]);
      }
    }
  }

  return maps;
}

function buildGridFromChess(chess: Chess): { grid: (BoardPiece | null)[][]; pieces: BoardPiece[] } {
  const grid: (BoardPiece | null)[][] = Array.from({ length: 8 }, () =>
    Array.from({ length: 8 }, () => null)
  );
  const pieces: BoardPiece[] = [];
  const board = chess.board();
  for (let rowIdx = 0; rowIdx < 8; rowIdx++) {
    for (let colIdx = 0; colIdx < 8; colIdx++) {
      const cell = board[rowIdx][colIdx];
      if (!cell) continue;
      const rank = 7 - rowIdx;
      const file = colIdx;
      const bp: BoardPiece = {
        square: cell.square,
        type: cell.type,
        color: cell.color,
        file,
        rank,
      };
      grid[rank][file] = bp;
      pieces.push(bp);
    }
  }
  return { grid, pieces };
}

function detectPhase(pieces: BoardPiece[]): GamePhase {
  let nonPawnMaterial = 0;
  let queens = 0;
  let homeMinors = 0;

  for (const p of pieces) {
    if (p.type !== 'p' && p.type !== 'k') {
      nonPawnMaterial += PIECE_VALUE[p.type];
    }
    if (p.type === 'q') queens += 1;
    if ((p.type === 'n' || p.type === 'b') && ((p.color === 'w' && p.rank === 0) || (p.color === 'b' && p.rank === 7))) {
      homeMinors += 1;
    }
  }

  if (nonPawnMaterial <= 22 || (queens === 0 && nonPawnMaterial <= 28)) {
    return 'endgame';
  }
  if (homeMinors >= 4 && nonPawnMaterial >= 52) {
    return 'opening';
  }
  return 'middlegame';
}

export function extractPositionFeatures(fen: string): PositionFeatures {
  const chess = new Chess(fen);
  const { grid, pieces } = buildGridFromChess(chess);
  const attackMap = computeAttackMap(grid);

  const kingSquare: Record<Color, Square | null> = { w: null, b: null };
  const materialByColor: Record<Color, number> = { w: 0, b: 0 };
  const undevelopedMinors: Record<Color, Square[]> = { w: [], b: [] };

  for (const p of pieces) {
    if (p.type === 'k') kingSquare[p.color] = p.square;
    materialByColor[p.color] += PIECE_VALUE[p.type];
    if (
      (p.type === 'n' || p.type === 'b') &&
      ((p.color === 'w' && p.rank === 0) || (p.color === 'b' && p.rank === 7))
    ) {
      undevelopedMinors[p.color].push(p.square);
    }
  }

  const hangingSquares: Record<Color, Square[]> = { w: [], b: [] };
  for (const p of pieces) {
    if (p.type === 'k') continue;
    const opp: Color = p.color === 'w' ? 'b' : 'w';
    const attackers = attackMap[opp].get(p.square) ?? [];
    const defenders = attackMap[p.color].get(p.square) ?? [];
    if (attackers.length > 0 && defenders.length === 0) {
      hangingSquares[p.color].push(p.square);
    } else if (attackers.length > 0) {
      const minAttacker = Math.min(...attackers.map((a) => PIECE_VALUE[a.piece]));
      if (minAttacker < PIECE_VALUE[p.type]) {
        hangingSquares[p.color].push(p.square);
      }
    }
  }

  const centerControl: Record<Color, number> = { w: 0, b: 0 };
  for (const sq of CENTER_SQUARES) {
    centerControl.w += (attackMap.w.get(sq)?.length ?? 0) > 0 ? 1 : 0;
    centerControl.b += (attackMap.b.get(sq)?.length ?? 0) > 0 ? 1 : 0;
  }

  const fullMoveNumber = Number.parseInt(fen.split(' ')[5] ?? '1', 10) || 1;

  return {
    fen,
    turn: chess.turn(),
    phase: detectPhase(pieces),
    fullMoveNumber,
    inCheck: chess.isCheck(),
    pieces,
    attackMap,
    hangingSquares,
    kingSquare,
    materialByColor,
    centerControl,
    undevelopedMinors,
  };
}

function detectPinOrSkewerFromSquare(
  grid: (BoardPiece | null)[][],
  attacker: BoardPiece,
  oppColor: Color
): { isPin: boolean; pinTarget?: Square; isSkewer: boolean; skewerTarget?: Square } {
  if (attacker.type !== 'b' && attacker.type !== 'r' && attacker.type !== 'q') {
    return { isPin: false, isSkewer: false };
  }

  const dirs: number[][] = [];
  if (attacker.type === 'b' || attacker.type === 'q') {
    dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
  }
  if (attacker.type === 'r' || attacker.type === 'q') {
    dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
  }

  let foundPin: Square | undefined;
  let foundSkewer: Square | undefined;

  for (const [df, dr] of dirs) {
    let f = attacker.file + df;
    let r = attacker.rank + dr;
    let firstEnemy: BoardPiece | null = null;
    while (f >= 0 && f <= 7 && r >= 0 && r <= 7) {
      const piece = grid[r][f];
      if (piece) {
        if (piece.color !== oppColor) break;
        if (!firstEnemy) {
          firstEnemy = piece;
        } else {
          const v1 = firstEnemy.type === 'k' ? 100 : PIECE_VALUE[firstEnemy.type];
          const v2 = piece.type === 'k' ? 100 : PIECE_VALUE[piece.type];
          if (v2 === 100 && v1 >= 3 && !foundPin) {
            foundPin = firstEnemy.square;
          } else if (v2 > v1 && v1 >= 1 && v2 >= 5 && !foundPin) {
            foundPin = firstEnemy.square;
          } else if (v1 > v2 && v1 >= 5 && v2 >= 3 && !foundSkewer) {
            foundSkewer = firstEnemy.square;
          }
          break;
        }
      }
      f += df;
      r += dr;
    }
  }

  return {
    isPin: Boolean(foundPin),
    pinTarget: foundPin,
    isSkewer: Boolean(foundSkewer),
    skewerTarget: foundSkewer,
  };
}

function isPassedPawnAt(grid: (BoardPiece | null)[][], pawn: BoardPiece): boolean {
  const dir = pawn.color === 'w' ? 1 : -1;
  const opp: Color = pawn.color === 'w' ? 'b' : 'w';
  for (let r = pawn.rank + dir; r >= 0 && r <= 7; r += dir) {
    for (let df = -1; df <= 1; df++) {
      const f = pawn.file + df;
      if (f < 0 || f > 7) continue;
      const cell = grid[r][f];
      if (cell && cell.color === opp && cell.type === 'p') {
        return false;
      }
    }
  }
  return true;
}

export function analyzeMoveImpact(fenBefore: string, moveUci: string): MoveImpact | null {
  if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(moveUci)) return null;

  const beforeChess = new Chess(fenBefore);
  const beforeFeatures = extractPositionFeatures(fenBefore);

  const from = moveUci.slice(0, 2) as Square;
  const to = moveUci.slice(2, 4) as Square;
  const promotion = moveUci.length === 5 ? (moveUci[4] as PieceSymbol) : undefined;

  let executed;
  try {
    executed = beforeChess.move({ from, to, promotion });
  } catch {
    return null;
  }

  const afterFen = beforeChess.fen();
  const afterFeatures = extractPositionFeatures(afterFen);
  const { grid: afterGrid } = buildGridFromChess(beforeChess);

  const color = executed.color;
  const opp: Color = color === 'w' ? 'b' : 'w';
  const movedCoords = squareToCoords(to);
  const movedPiece = afterGrid[movedCoords.rank]?.[movedCoords.file];

  const givesCheck = beforeChess.isCheck();
  const givesCheckmate = beforeChess.isCheckmate();
  const isCastle = executed.flags.includes('k') || executed.flags.includes('q');
  const isPromotion = Boolean(executed.promotion);

  // Detect fork: moved piece attacks >= 2 valuable or undefended enemy pieces (or K + piece)
  const forkTargets: Square[] = [];
  if (movedPiece) {
    for (const enemy of afterFeatures.pieces) {
      if (enemy.color !== opp) continue;
      const attackers = afterFeatures.attackMap[color].get(enemy.square) ?? [];
      if (!attackers.some((a) => a.from === to)) continue;
      const enemyDefenders = afterFeatures.attackMap[opp].get(enemy.square) ?? [];
      const isValuable = enemy.type === 'k' || PIECE_VALUE[enemy.type] >= 5 || PIECE_VALUE[enemy.type] > PIECE_VALUE[movedPiece.type];
      if (isValuable || enemyDefenders.length === 0) {
        if (enemy.type !== 'p' || enemyDefenders.length === 0) {
          forkTargets.push(enemy.square);
        }
      }
    }
  }
  const isFork = forkTargets.length >= 2;

  // Detect pin / skewer created by the moved piece
  const pinSkewer = movedPiece
    ? detectPinOrSkewerFromSquare(afterGrid, movedPiece, opp)
    : { isPin: false, isSkewer: false };

  // Detect discovered check: gives check, but moved piece itself does not directly attack opp king
  const oppKingSq = afterFeatures.kingSquare[opp];
  let isDiscoveredCheck = false;
  if (givesCheck && oppKingSq) {
    const kingAttackers = afterFeatures.attackMap[color].get(oppKingSq) ?? [];
    isDiscoveredCheck = kingAttackers.some((a) => a.from !== to);
  }

  // Development: minor piece moves off home rank
  const fromCoords = squareToCoords(from);
  const isDevelopment =
    (executed.piece === 'n' || executed.piece === 'b') &&
    ((color === 'w' && fromCoords.rank === 0 && movedCoords.rank > 0) ||
      (color === 'b' && fromCoords.rank === 7 && movedCoords.rank < 7));

  const improvesCenter =
    CENTER_SQUARES.has(to) ||
    afterFeatures.centerControl[color] > beforeFeatures.centerControl[color];

  // Sacrifice heuristic: moved piece lands on a square attacked by a cheaper enemy piece or loses net material without immediate capture compensation
  const attackersOnTo = afterFeatures.attackMap[opp].get(to) ?? [];
  const defendersOnTo = afterFeatures.attackMap[color].get(to) ?? [];
  const capturedVal = executed.captured ? PIECE_VALUE[executed.captured] : 0;
  const movedVal = PIECE_VALUE[executed.piece];
  const minAttackerOnTo =
    attackersOnTo.length > 0 ? Math.min(...attackersOnTo.map((a) => PIECE_VALUE[a.piece])) : 99;
  const isSacrifice =
    !isPromotion &&
    movedVal >= 3 &&
    movedVal > capturedVal + 1 &&
    attackersOnTo.length > 0 &&
    (defendersOnTo.length === 0 || minAttackerOnTo < movedVal);

  // Own pieces left hanging (newly hanging or still hanging after move)
  const leavesOwnPieceHanging = afterFeatures.hangingSquares[color].filter(
    (sq) => !beforeFeatures.hangingSquares[color].includes(sq) || sq === to
  );

  // Back-rank threat check
  const oppBackRank = opp === 'w' ? 0 : 7;
  const oppKingCoords = oppKingSq ? squareToCoords(oppKingSq) : null;
  const createsBackRankThreat =
    givesCheck &&
    Boolean(oppKingCoords && oppKingCoords.rank === oppBackRank) &&
    (executed.piece === 'r' || executed.piece === 'q') &&
    movedCoords.rank === oppBackRank;

  const pushesPassedPawn = Boolean(
    executed.piece === 'p' &&
      movedPiece &&
      isPassedPawnAt(afterGrid, movedPiece) &&
      ((color === 'w' && movedCoords.rank >= 4) || (color === 'b' && movedCoords.rank <= 3))
  );

  const themes: string[] = [];
  if (isFork) themes.push('fork');
  if (pinSkewer.isPin) themes.push('pin');
  if (pinSkewer.isSkewer) themes.push('skewer');
  if (isDiscoveredCheck) themes.push('discovered-attack');
  if (createsBackRankThreat) themes.push('back-rank');
  if (leavesOwnPieceHanging.length > 0) themes.push('hanging-piece');
  if (isCastle) themes.push('king-safety');
  if (isDevelopment) themes.push('piece-development');
  if (improvesCenter && beforeFeatures.phase === 'opening') themes.push('center-control');
  if (pushesPassedPawn) themes.push('pawn-structure');
  if (afterFeatures.phase === 'endgame' && executed.piece === 'k') themes.push('endgame-king');

  return {
    san: executed.san,
    uci: moveUci,
    from,
    to,
    piece: executed.piece,
    color,
    captured: executed.captured,
    isCastle,
    isPromotion,
    givesCheck,
    givesCheckmate,
    isFork,
    forkTargets,
    isPin: pinSkewer.isPin,
    pinTarget: pinSkewer.pinTarget,
    isSkewer: pinSkewer.isSkewer,
    skewerTarget: pinSkewer.skewerTarget,
    isDiscoveredCheck,
    isDevelopment,
    improvesCenter,
    isSacrifice,
    leavesOwnPieceHanging,
    createsBackRankThreat,
    pushesPassedPawn,
    phase: afterFeatures.phase,
    themes,
  };
}
