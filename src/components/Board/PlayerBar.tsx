import { ChessPiece } from '../../assets/pieces';
import type { Color, PieceSymbol } from '../../engine/types';

interface PlayerBarProps {
  name: string;
  color: Color;
  elo: number;
  badge?: string;
  badgeTone?: 'green' | 'blue' | 'amber';
  isZ?: boolean;
  thinking?: boolean;
  capturedPieces: PieceSymbol[];
  materialLead: number;
  clockMs: number | null;
  clockActive: boolean;
  withEval?: boolean;
}

function formatClock(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function PlayerBar({
  name,
  color,
  elo,
  badge,
  badgeTone = 'blue',
  isZ = false,
  thinking = false,
  capturedPieces,
  materialLead,
  clockMs,
  clockActive,
  withEval = false,
}: PlayerBarProps) {
  const opponentColor: Color = color === 'w' ? 'b' : 'w';

  return (
    <div className={`player-bar ${withEval ? 'with-eval' : ''}`}>
      <div className="player-meta">
        <div className={`avatar ${isZ ? 'z-avatar' : 'user-avatar'}`}>
          {isZ ? 'Z' : name.slice(0, 1).toUpperCase()}
        </div>
        <div className="player-name-block">
          <div className="player-name-row">
            <strong>{name}</strong>
            <span className="pill">{elo}</span>
            {badge && <span className={`pill ${badgeTone}`}>{badge}</span>}
            {thinking && (
              <span className="pill blue">
                <span className="spinner" /> Thinking
              </span>
            )}
          </div>
          <div className="captured-row">
            {capturedPieces.map((p, idx) => (
              <span key={`${p}-${idx}`} className="captured-piece-icon">
                <ChessPiece color={opponentColor} type={p} />
              </span>
            ))}
            {materialLead > 0 && (
              <span style={{ marginLeft: 5, fontWeight: 700, color: 'var(--text-secondary)' }}>
                +{materialLead}
              </span>
            )}
          </div>
        </div>
      </div>

      {clockMs !== null && (
        <div className={`clock-box ${clockActive ? 'active' : ''} ${clockMs < 30_000 ? 'low' : ''}`}>
          {formatClock(clockMs)}
        </div>
      )}
    </div>
  );
}
