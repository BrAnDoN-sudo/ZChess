import { uciLineToSan } from '../engine/gameManager';
import type { ParsedUciLine, ProgressiveHint, Square } from '../engine/types';
import { formatEvalScore, normalizeScoreToWhite } from '../engine/uciParser';
import { Chess } from 'chess.js';
import { analyzeMoveImpact, extractPositionFeatures, PIECE_NAMES } from './boardFeatures';
import { mapThemeToConceptId } from './concepts';

function describeNudge(
  impact: ReturnType<typeof analyzeMoveImpact>,
  features: ReturnType<typeof extractPositionFeatures>,
  isForcedMate: boolean
): { nudge: string; conceptId?: string } {
  if (isForcedMate) {
    return {
      nudge: 'There is a forcing checkmate sequence on the board — calculate checks first!',
      conceptId: 'basic-mates',
    };
  }
  if (!impact) {
    return { nudge: 'Pause and scan checks, captures, and threats before moving.' };
  }
  if (impact.createsBackRankThreat) {
    return {
      nudge: 'Look at the enemy back rank — their king may be short on breathing room.',
      conceptId: 'back-rank',
    };
  }
  if (impact.isFork) {
    return {
      nudge: 'Look for a tactical double attack that hits two enemy targets at once.',
      conceptId: 'forks',
    };
  }
  if (impact.isDiscoveredCheck) {
    return {
      nudge: 'Two of your pieces line up toward the enemy king — consider uncovering a check!',
      conceptId: 'discovered-attacks',
    };
  }
  if (impact.isPin) {
    return {
      nudge: 'See if you can freeze an enemy piece along a line against a more valuable target behind it.',
      conceptId: 'pins',
    };
  }
  if (impact.isSkewer) {
    return {
      nudge: 'Look for a line attack that forces a valuable piece aside to win what sits behind it.',
      conceptId: 'skewers',
    };
  }
  if (impact.captured && features.hangingSquares[features.turn === 'w' ? 'b' : 'w'].includes(impact.to)) {
    return {
      nudge: 'Scan the board for a loose, undefended enemy piece you can pick up.',
      conceptId: 'hanging-pieces',
    };
  }
  if (features.hangingSquares[features.turn].length > 0 && !impact.givesCheck) {
    return {
      nudge: 'One of your pieces is under threat — check what’s undefended before launching an attack.',
      conceptId: 'hanging-pieces',
    };
  }
  if (impact.isCastle) {
    return {
      nudge: 'Now is a great moment to secure your king and bring a rook into the game.',
      conceptId: 'king-safety',
    };
  }
  if (impact.isDevelopment) {
    return {
      nudge: 'Focus on bringing an undeveloped minor piece off the back rank toward active squares.',
      conceptId: 'piece-development',
    };
  }
  if (impact.improvesCenter && features.phase === 'opening') {
    return {
      nudge: 'Fight for the four central squares (d4, e4, d5, e5) to gain space and activity.',
      conceptId: 'center-control',
    };
  }
  if (impact.pushesPassedPawn) {
    return {
      nudge: 'Look at your pawn majority — advancing a passed pawn puts real pressure on your opponent.',
      conceptId: 'pawn-structure',
    };
  }
  if (features.phase === 'endgame' && impact.piece === 'k') {
    return {
      nudge: 'In the endgame your king is a fighting piece — think about activating it toward the center.',
      conceptId: 'endgame-king',
    };
  }
  return {
    nudge: 'Look for your least active piece and improve its coordination toward the center or enemy king.',
    conceptId: 'piece-activity',
  };
}

function describeDetailedExplanation(
  impact: ReturnType<typeof analyzeMoveImpact>,
  pvSan: string[],
  isForcedMate: boolean
): string {
  const bestSan = pvSan[0] ?? 'this move';
  if (!impact) {
    return `${bestSan} keeps the position well coordinated according to engine calculation.`;
  }

  const parts: string[] = [];
  if (isForcedMate) {
    parts.push(`${bestSan} starts a forced checkmate attack.`);
  } else if (impact.createsBackRankThreat) {
    parts.push(`${bestSan} exploits your opponent’s vulnerable back rank.`);
  } else if (impact.isFork) {
    parts.push(`${bestSan} creates a double attack on ${impact.forkTargets.join(' and ')}.`);
  } else if (impact.isDiscoveredCheck) {
    parts.push(`${bestSan} unleashes a discovered check while staying active.`);
  } else if (impact.isPin) {
    parts.push(`${bestSan} pins the piece on ${impact.pinTarget} against a more valuable target behind it.`);
  } else if (impact.isSkewer) {
    parts.push(`${bestSan} skewers the piece on ${impact.skewerTarget} to expose what lies behind it.`);
  } else if (impact.isCastle) {
    parts.push(`Castling (${bestSan}) secures your king behind pawns and activates your rook.`);
  } else if (impact.captured) {
    parts.push(`${bestSan} captures a ${PIECE_NAMES[impact.captured]} on ${impact.to} cleanly.`);
  } else if (impact.isDevelopment) {
    parts.push(`${bestSan} develops your ${PIECE_NAMES[impact.piece]} into an active square.`);
  } else if (impact.improvesCenter && impact.phase === 'opening') {
    parts.push(`${bestSan} stakes a stronger claim in the center.`);
  } else if (impact.pushesPassedPawn) {
    parts.push(`${bestSan} pushes your passed pawn closer to promotion.`);
  } else {
    parts.push(`${bestSan} improves piece activity and keeps your structure solid.`);
  }

  if (pvSan.length > 1) {
    parts.push(`Sample continuation: ${pvSan.slice(0, 4).join(' ')}.`);
  }
  return parts.join(' ');
}

export function generateProgressiveHint(
  fen: string,
  lines: ParsedUciLine[]
): ProgressiveHint | null {
  const topLine = lines.find((l) => l.pv.length > 0);
  if (!topLine) return null;

  const bestUci = topLine.pv[0];
  if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(bestUci)) return null;

  const chess = new Chess(fen);
  const sideToMove = chess.turn();
  const from = bestUci.slice(0, 2) as Square;
  const to = bestUci.slice(2, 4) as Square;

  const features = extractPositionFeatures(fen);
  const impact = analyzeMoveImpact(fen, bestUci);
  const pvSan = uciLineToSan(fen, topLine.pv, 4);
  if (pvSan.length === 0) return null;

  const whiteScore = normalizeScoreToWhite(topLine.score, sideToMove);
  const evalLabel = formatEvalScore(whiteScore);
  const isForcedMate = topLine.score.type === 'mate' && topLine.score.value > 0;

  const { nudge, conceptId } = describeNudge(impact, features, isForcedMate);

  const pieceName = impact ? PIECE_NAMES[impact.piece] : 'piece';
  const ownThreatSquare = features.hangingSquares[sideToMove][0];
  const threatSquare: Square | undefined =
    ownThreatSquare && ownThreatSquare !== from ? ownThreatSquare : undefined;

  let focusMessage = `Focus on your ${pieceName} on ${from}`;
  if (threatSquare) {
    focusMessage = `Watch the threat on ${threatSquare} — your ${pieceName} on ${from} helps solve it.`;
  } else if (impact?.isCastle) {
    focusMessage = `Focus on your king on ${from} — think about getting it out of the center.`;
  } else if (impact?.captured) {
    focusMessage += ` — check what tactical capture is available.`;
  } else if (impact?.givesCheck) {
    focusMessage += ` — it has a forcing check!`;
  } else {
    focusMessage += ` — it has a strong, active move right now.`;
  }

  const mappedConcept =
    conceptId ?? (impact?.themes[0] ? mapThemeToConceptId(impact.themes[0]) : undefined);

  return {
    fen,
    level1Nudge: nudge,
    level2Focus: {
      message: focusMessage,
      focusSquare: from,
      threatSquare,
    },
    level3Move: {
      from,
      to,
      uci: bestUci,
      san: pvSan[0],
      pvSan,
      explanation: describeDetailedExplanation(impact, pvSan, isForcedMate),
      evalLabel,
    },
    conceptId: mappedConcept,
  };
}
