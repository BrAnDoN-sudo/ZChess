import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Download,
  Upload,
} from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { MoveRecord, PlyReview } from '../../engine/types';
import { CLASSIFICATION_META } from '../../tutor/reviewAnalyzer';

interface MoveHistoryProps {
  moves: MoveRecord[];
  viewPly: number;
  reviewPlies?: PlyReview[];
  onSelectPly: (ply: number) => void;
  onExportPgn: () => void;
  onImportPgn: () => void;
}

export function MoveHistory({
  moves,
  viewPly,
  reviewPlies,
  onSelectPly,
  onExportPgn,
  onImportPgn,
}: MoveHistoryProps) {
  const activeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest' });
  }, [viewPly]);

  const rows: Array<{ moveNumber: number; white?: MoveRecord; black?: MoveRecord }> = [];
  for (let i = 0; i < moves.length; i += 2) {
    rows.push({
      moveNumber: i / 2 + 1,
      white: moves[i],
      black: moves[i + 1],
    });
  }

  const reviewByPly = new Map<number, PlyReview>();
  if (reviewPlies) {
    for (const p of reviewPlies) reviewByPly.set(p.ply, p);
  }

  const renderMoveCell = (move?: MoveRecord) => {
    if (!move) return <div />;
    const isActive = viewPly === move.ply;
    const rev = reviewByPly.get(move.ply);
    const meta = rev ? CLASSIFICATION_META[rev.classification] : null;
    const showMarker = meta && rev?.classification !== 'good' && rev?.classification !== 'best';

    return (
      <button
        key={move.ply}
        ref={isActive ? activeRef : undefined}
        type="button"
        className={`move-cell ${isActive ? 'active' : ''}`}
        onClick={() => onSelectPly(move.ply)}
      >
        <span>{move.san}</span>
        {showMarker && (
          <span style={{ fontSize: 10.5, fontWeight: 900, color: meta.color }}>
            {meta.symbol}
          </span>
        )}
      </button>
    );
  };

  return (
    <div className="panel-card moves-panel">
      <div className="panel-header">
        <span>Moves ({moves.length})</span>
        <div style={{ display: 'flex', gap: 4 }}>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={onImportPgn}
            title="Import PGN file"
          >
            <Upload size={13} /> Import
          </button>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={onExportPgn}
            disabled={moves.length === 0}
            title="Export PGN file"
          >
            <Download size={13} /> PGN
          </button>
        </div>
      </div>

      <div className="move-table-scroll">
        {rows.length === 0 ? (
          <div style={{ color: 'var(--text-muted)', fontSize: 12.5, padding: 12, textAlign: 'center' }}>
            Make your first move on the board to begin!
          </div>
        ) : (
          rows.map((row) => (
            <div key={row.moveNumber} className="move-row">
              <span className="move-num">{row.moveNumber}.</span>
              {renderMoveCell(row.white)}
              {renderMoveCell(row.black)}
            </div>
          ))
        )}
      </div>

      <div className="move-nav-bar">
        <button
          type="button"
          className="btn btn-sm btn-ghost"
          onClick={() => onSelectPly(0)}
          disabled={viewPly <= 0}
          title="Start position (Home)"
        >
          <ChevronsLeft size={16} />
        </button>
        <button
          type="button"
          className="btn btn-sm btn-ghost"
          onClick={() => onSelectPly(viewPly - 1)}
          disabled={viewPly <= 0}
          title="Previous move (Left Arrow)"
        >
          <ChevronLeft size={16} />
        </button>
        <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
          {viewPly}/{moves.length}
        </span>
        <button
          type="button"
          className="btn btn-sm btn-ghost"
          onClick={() => onSelectPly(viewPly + 1)}
          disabled={viewPly >= moves.length}
          title="Next move (Right Arrow)"
        >
          <ChevronRight size={16} />
        </button>
        <button
          type="button"
          className="btn btn-sm btn-ghost"
          onClick={() => onSelectPly(moves.length)}
          disabled={viewPly >= moves.length}
          title="Latest position (End)"
        >
          <ChevronsRight size={16} />
        </button>
      </div>
    </div>
  );
}
