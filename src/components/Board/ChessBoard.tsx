import { Chess } from 'chess.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChessPiece } from '../../assets/pieces';
import type { LegalTarget } from '../../engine/gameManager';
import type { Color, MoveClassification, PieceSymbol, Square } from '../../engine/types';
import { CLASSIFICATION_META } from '../../tutor/reviewAnalyzer';

export interface BoardArrow {
  from: Square;
  to: Square;
  color?: string;
}

interface ChessBoardProps {
  fen: string;
  flipped?: boolean;
  interactive?: boolean;
  allowedColor?: Color | 'both';
  lastMove?: { from: Square; to: Square } | null;
  checkedKingSquare?: Square | null;
  hintFocusSquare?: Square | null;
  hintThreatSquare?: Square | null;
  customHighlights?: Square[];
  arrows?: BoardArrow[];
  classificationBadge?: { square: Square; classification: MoveClassification } | null;
  getLegalTargets?: (square: Square) => LegalTarget[];
  needsPromotion?: (from: Square, to: Square) => boolean;
  onMove?: (from: Square, to: Square, promotion?: PieceSymbol) => boolean;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

function squareCenterPercent(sq: Square, flipped: boolean): { x: number; y: number } {
  const fileIdx = FILES.indexOf(sq[0]);
  const rankIdx = Number.parseInt(sq[1], 10) - 1;
  const col = flipped ? 7 - fileIdx : fileIdx;
  const row = flipped ? rankIdx : 7 - rankIdx;
  return { x: (col + 0.5) * 12.5, y: (row + 0.5) * 12.5 };
}

function pointToSquare(
  clientX: number,
  clientY: number,
  rect: DOMRect,
  flipped: boolean
): Square | null {
  const relX = (clientX - rect.left) / rect.width;
  const relY = (clientY - rect.top) / rect.height;
  if (relX < 0 || relX >= 1 || relY < 0 || relY >= 1) return null;
  const col = Math.floor(relX * 8);
  const row = Math.floor(relY * 8);
  const fileIdx = flipped ? 7 - col : col;
  const rankIdx = flipped ? row : 7 - row;
  return `${FILES[fileIdx]}${rankIdx + 1}` as Square;
}

export function ChessBoard({
  fen,
  flipped = false,
  interactive = true,
  allowedColor = 'both',
  lastMove = null,
  checkedKingSquare = null,
  hintFocusSquare = null,
  hintThreatSquare = null,
  customHighlights = [],
  arrows = [],
  classificationBadge = null,
  getLegalTargets,
  needsPromotion,
  onMove,
}: ChessBoardProps) {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [legalTargets, setLegalTargets] = useState<LegalTarget[]>([]);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: Square;
    to: Square;
    color: Color;
  } | null>(null);

  const [dragState, setDragState] = useState<{
    from: Square;
    color: Color;
    type: PieceSymbol;
    startX: number;
    startY: number;
    x: number;
    y: number;
    moved: boolean;
  } | null>(null);

  const boardInfo = useMemo(() => {
    try {
      const chess = new Chess(fen);
      const map = new Map<Square, { color: Color; type: PieceSymbol }>();
      for (const row of chess.board()) {
        for (const cell of row) {
          if (cell) {
            map.set(cell.square, { color: cell.color, type: cell.type });
          }
        }
      }
      return { pieces: map, turn: chess.turn() };
    } catch {
      return { pieces: new Map<Square, { color: Color; type: PieceSymbol }>(), turn: 'w' as Color };
    }
  }, [fen]);

  // Clear selection whenever position changes
  useEffect(() => {
    setSelectedSquare(null);
    setLegalTargets([]);
    setPendingPromotion(null);
  }, [fen]);

  const canPickPiece = (piece: { color: Color; type: PieceSymbol }): boolean => {
    if (!interactive || !onMove) return false;
    if (allowedColor !== 'both' && piece.color !== allowedColor) return false;
    if (piece.color !== boardInfo.turn) return false;
    return true;
  };

  const computeTargets = (sq: Square): LegalTarget[] => {
    if (getLegalTargets) return getLegalTargets(sq);
    try {
      const chess = new Chess(fen);
      const moves = chess.moves({ square: sq, verbose: true });
      const seen = new Map<Square, LegalTarget>();
      for (const m of moves) {
        if (!seen.has(m.to)) {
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
  };

  const checkNeedsPromo = (from: Square, to: Square): boolean => {
    if (needsPromotion) return needsPromotion(from, to);
    const piece = boardInfo.pieces.get(from);
    if (!piece || piece.type !== 'p') return false;
    if (piece.color === 'w' && to[1] !== '8') return false;
    if (piece.color === 'b' && to[1] !== '1') return false;
    return computeTargets(from).some((t) => t.to === to && t.isPromotion);
  };

  const attemptMove = (from: Square, to: Square) => {
    if (!onMove || from === to) return;
    const piece = boardInfo.pieces.get(from);
    if (!piece) return;

    if (checkNeedsPromo(from, to)) {
      setPendingPromotion({ from, to, color: piece.color });
      setSelectedSquare(null);
      setLegalTargets([]);
      return;
    }

    const ok = onMove(from, to);
    if (ok) {
      setSelectedSquare(null);
      setLegalTargets([]);
    }
  };

  const handleSquareClick = (sq: Square) => {
    if (!interactive || !onMove || pendingPromotion) return;
    const piece = boardInfo.pieces.get(sq);

    if (selectedSquare) {
      if (selectedSquare === sq) {
        setSelectedSquare(null);
        setLegalTargets([]);
        return;
      }
      const isLegalDest = legalTargets.some((t) => t.to === sq);
      if (isLegalDest) {
        attemptMove(selectedSquare, sq);
        return;
      }
      if (piece && canPickPiece(piece)) {
        setSelectedSquare(sq);
        setLegalTargets(computeTargets(sq));
        return;
      }
      setSelectedSquare(null);
      setLegalTargets([]);
      return;
    }

    if (piece && canPickPiece(piece)) {
      setSelectedSquare(sq);
      setLegalTargets(computeTargets(sq));
    }
  };

  useEffect(() => {
    if (!dragState) return;

    const onMoveWin = (e: PointerEvent) => {
      setDragState((prev) => {
        if (!prev) return null;
        const dist = Math.hypot(e.clientX - prev.startX, e.clientY - prev.startY);
        return {
          ...prev,
          x: e.clientX,
          y: e.clientY,
          moved: prev.moved || dist > 6,
        };
      });
    };

    const onUpWin = (e: PointerEvent) => {
      const current = dragState;
      setDragState(null);
      if (!current.moved || !frameRef.current) return;

      const rect = frameRef.current.getBoundingClientRect();
      const targetSq = pointToSquare(e.clientX, e.clientY, rect, flipped);
      if (targetSq && targetSq !== current.from) {
        attemptMove(current.from, targetSq);
      }
    };

    window.addEventListener('pointermove', onMoveWin);
    window.addEventListener('pointerup', onUpWin);
    return () => {
      window.removeEventListener('pointermove', onMoveWin);
      window.removeEventListener('pointerup', onUpWin);
    };
  });

  const handleSquarePointerDown = (e: React.PointerEvent, sq: Square) => {
    if (e.button !== 0 || !interactive || !onMove || pendingPromotion) return;
    const piece = boardInfo.pieces.get(sq);
    if (!piece || !canPickPiece(piece)) return;

    setSelectedSquare(sq);
    setLegalTargets(computeTargets(sq));
    setDragState({
      from: sq,
      color: piece.color,
      type: piece.type,
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      moved: false,
    });
  };

  const displayRanks = flipped ? [...RANKS].reverse() : RANKS;
  const displayFiles = flipped ? [...FILES].reverse() : FILES;

  const legalMap = useMemo(() => {
    const map = new Map<Square, LegalTarget>();
    for (const t of legalTargets) map.set(t.to, t);
    return map;
  }, [legalTargets]);

  const highlightSet = useMemo(() => new Set<Square>(customHighlights), [customHighlights]);

  return (
    <div className="board-frame" ref={frameRef}>
      <div className="board-grid">
        {displayRanks.map((rank, rIdx) =>
          displayFiles.map((file, fIdx) => {
            const sq = `${file}${rank}` as Square;
            const fileNum = FILES.indexOf(file);
            const rankNum = Number.parseInt(rank, 10) - 1;
            const isLight = (fileNum + rankNum) % 2 === 1;
            const piece = boardInfo.pieces.get(sq);
            const isLast = lastMove && (lastMove.from === sq || lastMove.to === sq);
            const isSelected = selectedSquare === sq;
            const isCheck = checkedKingSquare === sq;
            const isHintFocus = hintFocusSquare === sq;
            const isHintThreat = hintThreatSquare === sq;
            const isCustom = highlightSet.has(sq);
            const legal = legalMap.get(sq);
            const isDragSource = dragState?.moved && dragState.from === sq;

            const classNames = [
              'square',
              isLight ? 'light' : 'dark',
              isLast ? 'last-move' : '',
              isSelected ? 'selected' : '',
              isCheck ? 'in-check' : '',
              isHintFocus ? 'hint-focus' : '',
              isHintThreat ? 'hint-threat' : '',
              isCustom ? 'highlight-custom' : '',
            ]
              .filter(Boolean)
              .join(' ');

            const showBadge =
              classificationBadge && classificationBadge.square === sq
                ? CLASSIFICATION_META[classificationBadge.classification]
                : null;

            return (
              <div
                key={sq}
                className={classNames}
                data-square={sq}
                onClick={() => handleSquareClick(sq)}
                onPointerDown={(e) => handleSquarePointerDown(e, sq)}
              >
                {fIdx === 0 && <span className="coord-rank">{rank}</span>}
                {rIdx === 7 && <span className="coord-file">{file}</span>}

                {piece && (
                  <ChessPiece
                    color={piece.color}
                    type={piece.type}
                    className={`piece-svg ${isDragSource ? 'is-dragging-source' : ''}`}
                  />
                )}

                {legal && !legal.isCapture && <span className="legal-dot" />}
                {legal && legal.isCapture && <span className="legal-capture-ring" />}

                {showBadge && (
                  <span
                    className="move-badge"
                    style={{ backgroundColor: showBadge.color }}
                    title={showBadge.label}
                  >
                    {showBadge.symbol}
                  </span>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* SVG Arrow Overlay */}
      {arrows.length > 0 && (
        <svg className="board-arrows-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
          <defs>
            {arrows.map((arrow, i) => {
              const color = arrow.color ?? '#4ade80';
              return (
                <marker
                  key={i}
                  id={`z-arrow-head-${i}`}
                  markerWidth="4.2"
                  markerHeight="4.2"
                  refX="2.7"
                  refY="2.1"
                  orient="auto"
                >
                  <path d="M0,0 L4.2,2.1 L0,4.2 Z" fill={color} />
                </marker>
              );
            })}
          </defs>
          {arrows.map((arrow, i) => {
            const start = squareCenterPercent(arrow.from, flipped);
            const end = squareCenterPercent(arrow.to, flipped);
            const dx = end.x - start.x;
            const dy = end.y - start.y;
            const len = Math.hypot(dx, dy) || 1;
            const trim = 2.6;
            const x2 = end.x - (dx / len) * trim;
            const y2 = end.y - (dy / len) * trim;
            const color = arrow.color ?? '#4ade80';
            return (
              <line
                key={i}
                x1={start.x}
                y1={start.y}
                x2={x2}
                y2={y2}
                stroke={color}
                strokeWidth="2.1"
                strokeOpacity="0.88"
                strokeLinecap="round"
                markerEnd={`url(#z-arrow-head-${i})`}
              />
            );
          })}
        </svg>
      )}

      {/* Promotion Modal */}
      {pendingPromotion && (
        <div
          className="promotion-backdrop"
          onClick={() => setPendingPromotion(null)}
        >
          <div className="promotion-card" onClick={(e) => e.stopPropagation()}>
            <strong>Choose promotion piece</strong>
            <div className="promotion-choices">
              {(['q', 'r', 'b', 'n'] as PieceSymbol[]).map((promo) => (
                <button
                  key={promo}
                  type="button"
                  className="promo-btn"
                  onClick={() => {
                    onMove?.(pendingPromotion.from, pendingPromotion.to, promo);
                    setPendingPromotion(null);
                  }}
                >
                  <ChessPiece color={pendingPromotion.color} type={promo} className="piece-svg" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Dragged floating piece */}
      {dragState && dragState.moved && (
        <div
          className="drag-ghost"
          style={{ left: `${dragState.x}px`, top: `${dragState.y}px` }}
        >
          <ChessPiece color={dragState.color} type={dragState.type} />
        </div>
      )}
    </div>
  );
}
