import type { UciScore } from '../../engine/types';
import { centipawnsToWinChance, formatEvalScore, scoreToCentipawns } from '../../engine/uciParser';

interface EvalBarProps {
  scoreWhite: UciScore;
  flipped?: boolean;
}

export function EvalBar({ scoreWhite, flipped = false }: EvalBarProps) {
  const cp = scoreToCentipawns(scoreWhite);
  const whitePct = Math.max(4, Math.min(96, centipawnsToWinChance(cp)));
  const label = formatEvalScore(scoreWhite);
  const whiteWinning = cp >= 0;

  return (
    <div
      className={`eval-bar ${flipped ? 'flipped' : ''}`}
      title={`Position evaluation: ${label} (White perspective)`}
    >
      <div className="eval-fill-white" style={{ height: `${whitePct}%` }} />
      <span
        className={`eval-label ${
          flipped
            ? whiteWinning
              ? 'top'
              : 'bottom'
            : whiteWinning
              ? 'bottom'
              : 'top'
        }`}
      >
        {label}
      </span>
    </div>
  );
}
