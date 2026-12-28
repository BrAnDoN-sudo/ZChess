import { Chess } from 'chess.js';
import type { AnalysisClient } from '../engine/uciClient';
import { uciLineToSan } from '../engine/gameManager';
import { computeMoveAccuracy } from '../engine/ratingEstimator';
import type {
  Color,
  GameRecord,
  GameResult,
  GameReviewSummary,
  MoveClassification,
  MoveRecord,
  ParsedUciLine,
  PlyReview,
  ReviewCounts,
  ReviewStrength,
  UciScore,
} from '../engine/types';
import {
  centipawnsToWinChance,
  normalizeScoreToWhite,
  scoreToCentipawns,
} from '../engine/uciParser';
import { analyzeMoveImpact, extractPositionFeatures, PIECE_NAMES } from './boardFeatures';
import { mapThemeToConceptId, THEME_LABELS } from './concepts';

export interface ClassifyMoveInput {
  cpLoss: number;
  winChanceLoss: number;
  isBestMove: boolean;
  isBookMove?: boolean;
  secondBestGapCp?: number;
  evalBeforeMoverCp: number;
  evalAfterMoverCp: number;
  isSacrifice?: boolean;
  missedForcedMate?: boolean;
  allowedForcedMate?: boolean;
}

export function classifyMove(input: ClassifyMoveInput): MoveClassification {
  const {
    cpLoss,
    winChanceLoss,
    isBestMove,
    isBookMove = false,
    secondBestGapCp = 0,
    evalAfterMoverCp,
    isSacrifice = false,
    missedForcedMate = false,
    allowedForcedMate = false,
  } = input;

  if (allowedForcedMate) {
    return 'blunder';
  }
  if (missedForcedMate && evalAfterMoverCp < 200) {
    return 'blunder';
  }
  if (isBookMove && winChanceLoss <= 4) {
    return 'book';
  }
  if (isSacrifice && winChanceLoss <= 3.5 && cpLoss <= 35 && evalAfterMoverCp >= 150) {
    return 'brilliant';
  }
  if ((isBestMove || winChanceLoss <= 1.2) && secondBestGapCp >= 150 && evalAfterMoverCp >= -50) {
    return 'great';
  }
  if (isBestMove || (winChanceLoss <= 1.5 && cpLoss <= 15)) {
    return 'best';
  }
  if (winChanceLoss <= 5 && cpLoss <= 50) {
    return 'good';
  }
  if (winChanceLoss <= 10) {
    return 'inaccuracy';
  }
  if (winChanceLoss <= 20) {
    return 'mistake';
  }
  return 'blunder';
}

export const CLASSIFICATION_META: Record<
  MoveClassification,
  { label: string; symbol: string; color: string; bg: string }
> = {
  brilliant: { label: 'Brilliant', symbol: '!!', color: '#22d3ee', bg: 'rgba(34,211,238,0.18)' },
  great: { label: 'Great', symbol: '!', color: '#60a5fa', bg: 'rgba(96,165,250,0.18)' },
  best: { label: 'Best', symbol: '★', color: '#4ade80', bg: 'rgba(74,222,128,0.18)' },
  good: { label: 'Good', symbol: '✓', color: '#86efac', bg: 'rgba(134,239,172,0.14)' },
  book: { label: 'Book', symbol: 'B', color: '#c4b5fd', bg: 'rgba(196,181,253,0.16)' },
  inaccuracy: { label: 'Inaccuracy', symbol: '?!', color: '#facc15', bg: 'rgba(250,204,21,0.18)' },
  mistake: { label: 'Mistake', symbol: '?', color: '#fb923c', bg: 'rgba(251,146,60,0.2)' },
  blunder: { label: 'Blunder', symbol: '??', color: '#f87171', bg: 'rgba(248,113,113,0.22)' },
};

function createEmptyCounts(): ReviewCounts {
  return {
    brilliant: 0,
    great: 0,
    best: 0,
    good: 0,
    book: 0,
    inaccuracy: 0,
    mistake: 0,
    blunder: 0,
  };
}

function explainReviewedMove(params: {
  move: MoveRecord;
  classification: MoveClassification;
  bestMoveSan: string | null;
  bestMoveUci: string | null;
  bestLineSan: string[];
  cpLoss: number;
  missedForcedMate: boolean;
  allowedForcedMate: boolean;
}): { title: string; explanation: string; themes: string[]; relatedConceptId?: string } {
  const {
    move,
    classification,
    bestMoveSan,
    bestMoveUci,
    bestLineSan,
    cpLoss,
    missedForcedMate,
    allowedForcedMate,
  } = params;

  const playedImpact = analyzeMoveImpact(move.fenBefore, move.uci);
  const bestImpact =
    bestMoveUci && bestMoveUci !== move.uci ? analyzeMoveImpact(move.fenBefore, bestMoveUci) : null;
  const beforeFeatures = extractPositionFeatures(move.fenBefore);

  const themes: string[] = [];
  if (allowedForcedMate) themes.push('blundered-mate');
  if (missedForcedMate) themes.push('missed-mate');

  const isPositive =
    classification === 'brilliant' ||
    classification === 'great' ||
    classification === 'best' ||
    classification === 'good' ||
    classification === 'book';

  if (isPositive) {
    if (playedImpact) {
      for (const t of playedImpact.themes) {
        if (t !== 'hanging-piece') themes.push(t);
      }
    }

    if (classification === 'brilliant') {
      return {
        title: `Brilliant sacrifice: ${move.san}`,
        explanation: `${move.san} gives up material to seize a decisive initiative or tactical breakthrough${bestLineSan.length > 1 ? ` (continuing ${bestLineSan.slice(0, 3).join(' ')})` : ''}.`,
        themes: themes.length > 0 ? themes : ['piece-activity'],
        relatedConceptId: mapThemeToConceptId(themes[0] ?? 'piece-activity'),
      };
    }
    if (classification === 'great') {
      return {
        title: `Great find: ${move.san}`,
        explanation: `Only move that holds the edge! ${move.san} stood far ahead of the alternatives in a sharp position.`,
        themes,
        relatedConceptId: mapThemeToConceptId(themes[0] ?? 'piece-activity'),
      };
    }
    if (classification === 'book') {
      return {
        title: `Sound opening move: ${move.san}`,
        explanation: `${move.san} follows healthy opening principles and keeps your position balanced.`,
        themes: themes.length > 0 ? themes : ['center-control'],
        relatedConceptId: 'center-control',
      };
    }
    if (playedImpact?.isFork) {
      return {
        title: `Sharp double attack: ${move.san}`,
        explanation: `${move.san} forks ${playedImpact.forkTargets.join(' and ')}, putting multiple targets under pressure.`,
        themes,
        relatedConceptId: 'forks',
      };
    }
    if (playedImpact?.isPin) {
      return {
        title: `Strong pin: ${move.san}`,
        explanation: `${move.san} pins the piece on ${playedImpact.pinTarget}, restricting Black’s coordination.`,
        themes,
        relatedConceptId: 'pins',
      };
    }
    if (playedImpact?.isCastle) {
      return {
        title: `Smart castling: ${move.san}`,
        explanation: `Castling improves king safety right on time and connects your rooks.`,
        themes,
        relatedConceptId: 'king-safety',
      };
    }
    if (playedImpact?.isDevelopment) {
      return {
        title: `Solid development: ${move.san}`,
        explanation: `Bringing your ${PIECE_NAMES[move.piece]} into play improves coordination and fights for space.`,
        themes,
        relatedConceptId: 'piece-development',
      };
    }
    return {
      title: `${CLASSIFICATION_META[classification].label} move: ${move.san}`,
      explanation: `${move.san} keeps your position healthy${cpLoss > 0 ? ` (only ${cpLoss} cp off top engine choice)` : ' and matches the engine’s top choice'}.`,
      themes,
      relatedConceptId: mapThemeToConceptId(themes[0] ?? ''),
    };
  }

  // Error explanations (inaccuracy, mistake, blunder)
  const reasons: string[] = [];

  if (allowedForcedMate) {
    reasons.push(`${move.san} allows a forced checkmate attack.`);
  } else if (missedForcedMate) {
    reasons.push(`You had a forced checkmate with ${bestMoveSan ?? 'another move'}.`);
  }

  if (playedImpact?.leavesOwnPieceHanging.length) {
    const hanging = playedImpact.leavesOwnPieceHanging;
    reasons.push(
      `It left your piece on ${hanging[0]} undefended or tactically vulnerable.`
    );
    themes.push('hanging-piece');
  }

  if (bestImpact) {
    if (bestImpact.isFork && !playedImpact?.isFork) {
      reasons.push(`Stronger was ${bestMoveSan}, setting up a double attack on ${bestImpact.forkTargets.join(' and ')}.`);
      themes.push('fork');
    } else if (bestImpact.isPin && !playedImpact?.isPin) {
      reasons.push(`Playing ${bestMoveSan} would have pinned the piece on ${bestImpact.pinTarget}.`);
      themes.push('pin');
    } else if (bestImpact.isSkewer && !playedImpact?.isSkewer) {
      reasons.push(`${bestMoveSan} created a winning skewer against ${bestImpact.skewerTarget}.`);
      themes.push('skewer');
    } else if (bestImpact.isDiscoveredCheck) {
      reasons.push(`${bestMoveSan} unleashed a strong discovered check.`);
      themes.push('discovered-attack');
    } else if (bestImpact.createsBackRankThreat) {
      reasons.push(`${bestMoveSan} exploited the weak enemy back rank.`);
      themes.push('back-rank');
    } else if (bestImpact.isCastle) {
      reasons.push(`Castling (${bestMoveSan}) was safer to protect your king.`);
      themes.push('king-safety');
    } else if (bestImpact.captured) {
      reasons.push(`You missed capturing the ${PIECE_NAMES[bestImpact.captured]} on ${bestImpact.to} with ${bestMoveSan}.`);
      if (!themes.includes('hanging-piece')) themes.push('hanging-piece');
    } else if (beforeFeatures.phase === 'opening' && bestImpact.isDevelopment) {
      reasons.push(`Developing your ${PIECE_NAMES[bestImpact.piece]} with ${bestMoveSan} was more urgent.`);
      themes.push('piece-development');
    } else if (beforeFeatures.phase === 'endgame' && bestImpact.piece === 'k') {
      reasons.push(`Activating your king with ${bestMoveSan} was stronger in the endgame.`);
      themes.push('endgame-king');
    }
  }

  if (reasons.length === 0) {
    const label = CLASSIFICATION_META[classification].label.toLowerCase();
    reasons.push(
      `${move.san} is a ${label} (about ${(cpLoss / 100).toFixed(1)} pawns worse).`
    );
    if (bestMoveSan) {
      reasons.push(`${bestMoveSan} kept much better control of the position.`);
    }
  }

  if (bestMoveSan && bestLineSan.length > 1) {
    reasons.push(`Better line: ${bestLineSan.slice(0, 4).join(' ')}.`);
  }

  if (themes.length === 0) {
    themes.push(beforeFeatures.phase === 'opening' ? 'piece-development' : beforeFeatures.phase === 'endgame' ? 'endgame-king' : 'piece-activity');
  }

  const primaryConcept = mapThemeToConceptId(themes[0]);

  return {
    title: `${CLASSIFICATION_META[classification].label}: ${move.san}${bestMoveSan ? ` → prefer ${bestMoveSan}` : ''}`,
    explanation: reasons.join(' '),
    themes: Array.from(new Set(themes)),
    relatedConceptId: primaryConcept,
  };
}

function buildCoachVerdict(params: {
  result: GameResult;
  accuracy: number;
  acpl: number;
  counts: ReviewCounts;
  topThemes: string[];
}): { verdict: string; nextFocusGoal: string } {
  const { result, accuracy, acpl, counts, topThemes } = params;
  const totalErrors = counts.blunder + counts.mistake;

  let verdict = '';
  if (result === 'win' && accuracy >= 82) {
    verdict = `Crisp win at ${accuracy.toFixed(0)}% accuracy (${acpl} ACPL)! You converted opportunities reliably.`;
  } else if (result === 'win') {
    verdict = `Nice victory (${accuracy.toFixed(0)}% accuracy), though ${totalErrors} bigger swings left counterplay on the table.`;
  } else if (result === 'draw') {
    verdict = `Hard-fought draw at ${accuracy.toFixed(0)}% accuracy (${acpl} ACPL). Solid defense and balance!`;
  } else if (accuracy >= 78) {
    verdict = `Tough loss despite strong play (${accuracy.toFixed(0)}% accuracy). One or two critical moments tilted the game.`;
  } else {
    verdict = `Valuable learning game (${accuracy.toFixed(0)}% accuracy, ${counts.blunder} blunder${counts.blunder === 1 ? '' : 's'}). Review the turning points below to lock in the ideas.`;
  }

  const primaryTheme = topThemes[0];
  const nextFocusGoal = primaryTheme
    ? `Next game goal: focus on ${THEME_LABELS[primaryTheme] ?? primaryTheme} — pause 3 seconds before each move to double-check threats.`
    : 'Next game goal: keep developing smoothly and look for one tactic on every move.';

  return { verdict, nextFocusGoal };
}

export interface AnalyzeGameOptions {
  game: GameRecord;
  uciClient: AnalysisClient;
  depth?: number;
  onProgress?: (current: number, total: number, message: string) => void;
  signal?: AbortSignal;
}

function getTerminalScoreWhite(fen: string): UciScore | null {
  try {
    const chess = new Chess(fen);
    if (chess.isCheckmate()) {
      // Side to move is checkmated
      return { type: 'mate', value: chess.turn() === 'w' ? -0 : 0 };
    }
    if (chess.isDraw()) {
      return { type: 'cp', value: 0 };
    }
    return null;
  } catch {
    return null;
  }
}

function pickEvaluationForPosition(
  fen: string,
  lines: ParsedUciLine[]
): { evalWhite: UciScore; bestMoveUci: string | null; bestLineUci: string[]; secondBestGapCp: number } {
  const turn = new Chess(fen).turn();
  const topLine = lines[0];
  if (!topLine) {
    const terminal = getTerminalScoreWhite(fen);
    if (terminal) {
      return { evalWhite: terminal, bestMoveUci: null, bestLineUci: [], secondBestGapCp: 0 };
    }
    return {
      evalWhite: { type: 'cp', value: 0 },
      bestMoveUci: null,
      bestLineUci: [],
      secondBestGapCp: 0,
    };
  }

  const evalWhite = normalizeScoreToWhite(topLine.score, turn);
  const topCpMover = scoreToCentipawns(topLine.score);
  const secondLine = lines[1];
  const secondBestGapCp = secondLine
    ? Math.max(0, topCpMover - scoreToCentipawns(secondLine.score))
    : 0;

  return {
    evalWhite,
    bestMoveUci: topLine.pv[0] ?? null,
    bestLineUci: topLine.pv,
    secondBestGapCp,
  };
}

export async function analyzeGameWithEngine(
  options: AnalyzeGameOptions
): Promise<GameReviewSummary> {
  const { game, uciClient, depth = 12, onProgress, signal } = options;
  const moves = game.moves;
  const totalPositions = moves.length + 1;

  // Evaluate each position FEN once (saves ~50% engine work compared to before+after pairs!)
  const positionEvals: Array<{
    evalWhite: UciScore;
    bestMoveUci: string | null;
    bestLineUci: string[];
    secondBestGapCp: number;
  }> = [];

  for (let i = 0; i < totalPositions; i++) {
    if (signal?.aborted) {
      throw new Error('Review cancelled');
    }
    const fen = i === 0 ? game.startFen : moves[i - 1].fenAfter;
    onProgress?.(i + 1, totalPositions, `Analyzing position ${i + 1} of ${totalPositions}...`);

    const terminal = getTerminalScoreWhite(fen);
    if (terminal) {
      const chess = new Chess(fen);
      const mateScore: UciScore = chess.isCheckmate()
        ? { type: 'mate', value: chess.turn() === 'w' ? -1 : 1 }
        : { type: 'cp', value: 0 };
      positionEvals.push({
        evalWhite: mateScore,
        bestMoveUci: null,
        bestLineUci: [],
        secondBestGapCp: 0,
      });
      continue;
    }

    const res = await uciClient.analyzePosition(fen, {
      depth,
      multiPv: 2,
      movetimeMs: depth <= 10 ? 700 : depth <= 12 ? 1200 : 2000,
      searchId: `review-${game.id}-${i}`,
    });

    if (res.aborted || signal?.aborted) {
      throw new Error('Review cancelled');
    }

    positionEvals.push(pickEvaluationForPosition(fen, res.lines));
  }

  const plies: PlyReview[] = [];
  const playerCounts = createEmptyCounts();
  const opponentCounts = createEmptyCounts();
  const playerAccs: number[] = [];
  const oppAccs: number[] = [];
  const playerCpLosses: number[] = [];
  const oppCpLosses: number[] = [];
  const tacticalAccs: number[] = [];
  const endgameAccs: number[] = [];
  const mistakeThemes: Record<string, number> = {};
  const strengths: ReviewStrength[] = [];

  for (let i = 0; i < moves.length; i++) {
    const move = moves[i];
    const before = positionEvals[i];
    const after = positionEvals[i + 1];

    const moverColor: Color = move.color;
    const isPlayerMove = moverColor === game.playerColor;

    const evalBeforeMoverCp =
      moverColor === 'w'
        ? scoreToCentipawns(before.evalWhite)
        : -scoreToCentipawns(before.evalWhite);
    const evalAfterMoverCp =
      moverColor === 'w'
        ? scoreToCentipawns(after.evalWhite)
        : -scoreToCentipawns(after.evalWhite);

    const isBestMove = Boolean(before.bestMoveUci && before.bestMoveUci === move.uci);
    const cpLoss = isBestMove ? 0 : Math.max(0, evalBeforeMoverCp - evalAfterMoverCp);
    const winBefore = centipawnsToWinChance(evalBeforeMoverCp);
    const winAfter = centipawnsToWinChance(evalAfterMoverCp);
    const winChanceLoss = isBestMove ? 0 : Math.max(0, winBefore - winAfter);
    const accuracy = computeMoveAccuracy(winBefore, winAfter);

    const beforeMoverScore = normalizeScoreToWhite(before.evalWhite, moverColor);
    const afterMoverScore = normalizeScoreToWhite(after.evalWhite, moverColor);
    const missedForcedMate =
      beforeMoverScore.type === 'mate' &&
      beforeMoverScore.value > 0 &&
      !(afterMoverScore.type === 'mate' && afterMoverScore.value > 0);
    const allowedForcedMate =
      !(beforeMoverScore.type === 'mate' && beforeMoverScore.value < 0) &&
      afterMoverScore.type === 'mate' &&
      afterMoverScore.value < 0;

    const impact = analyzeMoveImpact(move.fenBefore, move.uci);
    const isBookMove = i < 6 && cpLoss <= 30;
    const classification = classifyMove({
      cpLoss,
      winChanceLoss,
      isBestMove,
      isBookMove,
      secondBestGapCp: before.secondBestGapCp,
      evalBeforeMoverCp,
      evalAfterMoverCp,
      isSacrifice: impact?.isSacrifice,
      missedForcedMate,
      allowedForcedMate,
    });

    const bestLineSan = uciLineToSan(move.fenBefore, before.bestLineUci, 6);
    const bestMoveSan = bestLineSan[0] ?? null;

    const explained = explainReviewedMove({
      move,
      classification,
      bestMoveSan,
      bestMoveUci: before.bestMoveUci,
      bestLineSan,
      cpLoss,
      missedForcedMate,
      allowedForcedMate,
    });

    if (isPlayerMove) {
      playerCounts[classification] += 1;
      playerAccs.push(accuracy);
      playerCpLosses.push(Math.min(1000, cpLoss));

      if (before.secondBestGapCp >= 100 || impact?.isFork || impact?.isPin || impact?.isSkewer) {
        tacticalAccs.push(accuracy);
      }
      if (impact?.phase === 'endgame') {
        endgameAccs.push(accuracy);
      }

      if (classification === 'inaccuracy' || classification === 'mistake' || classification === 'blunder') {
        for (const theme of explained.themes) {
          mistakeThemes[theme] = (mistakeThemes[theme] ?? 0) + 1;
        }
      }

      if (
        classification === 'brilliant' ||
        classification === 'great' ||
        (classification === 'best' &&
          (impact?.isFork || impact?.isPin || impact?.isCastle || impact?.isDevelopment || before.secondBestGapCp >= 80))
      ) {
        strengths.push({
          ply: move.ply,
          san: move.san,
          title: explained.title,
          detail: explained.explanation,
        });
      }
    } else {
      opponentCounts[classification] += 1;
      oppAccs.push(accuracy);
      oppCpLosses.push(Math.min(1000, cpLoss));
    }

    plies.push({
      ply: move.ply,
      moveNumber: Math.ceil(move.ply / 2),
      color: moverColor,
      san: move.san,
      uci: move.uci,
      from: move.from,
      to: move.to,
      fenBefore: move.fenBefore,
      fenAfter: move.fenAfter,
      bestMoveUci: before.bestMoveUci,
      bestMoveSan,
      bestLineUci: before.bestLineUci,
      bestLineSan,
      evalBeforeWhite: before.evalWhite,
      evalAfterWhite: after.evalWhite,
      cpLoss,
      winChanceLoss,
      classification,
      title: explained.title,
      explanation: explained.explanation,
      themes: explained.themes,
      relatedConceptId: explained.relatedConceptId,
    });
  }

  const avg = (arr: number[], fallback = 70) =>
    arr.length === 0 ? fallback : Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10;

  const playerMoveCount = Math.max(1, playerAccs.length);
  const playerAccuracy = avg(playerAccs, 75);
  const opponentAccuracy = avg(oppAccs, 75);
  const playerAcpl = Math.round(avg(playerCpLosses, 45));
  const opponentAcpl = Math.round(avg(oppCpLosses, 45));
  const tacticalAccuracy = avg(tacticalAccs, playerAccuracy);
  const endgameAccuracy = avg(endgameAccs, playerAccuracy);

  const blunderRate = playerCounts.blunder / playerMoveCount;
  const mistakeRate = playerCounts.mistake / playerMoveCount;
  const inaccuracyRate = playerCounts.inaccuracy / playerMoveCount;

  // Pick top 5 turning points (largest win-chance swings on player moves or biggest overall)
  const turningPointPlies = [...plies]
    .sort((a, b) => {
      const aBoost = a.color === game.playerColor ? 1.2 : 1;
      const bBoost = b.color === game.playerColor ? 1.2 : 1;
      return b.winChanceLoss * bBoost - a.winChanceLoss * aBoost;
    })
    .filter((p) => p.winChanceLoss >= 5 || p.classification === 'brilliant' || p.classification === 'great')
    .slice(0, 5)
    .sort((a, b) => a.ply - b.ply)
    .map((p) => p.ply);

  // If no special strengths were flagged yet, recognize the cleanest player moves
  if (strengths.length === 0) {
    const cleanMoves = plies
      .filter((p) => p.color === game.playerColor && (p.classification === 'best' || p.classification === 'good'))
      .slice(0, 3);
    for (const cm of cleanMoves) {
      strengths.push({
        ply: cm.ply,
        san: cm.san,
        title: cm.title,
        detail: cm.explanation,
      });
    }
  }

  const topThemes = Object.entries(mistakeThemes)
    .sort((a, b) => b[1] - a[1])
    .map(([theme]) => theme);

  const { verdict, nextFocusGoal } = buildCoachVerdict({
    result: game.result,
    accuracy: playerAccuracy,
    acpl: playerAcpl,
    counts: playerCounts,
    topThemes,
  });

  return {
    gameId: game.id,
    analyzedAt: Date.now(),
    depth,
    playerColor: game.playerColor,
    playerAccuracy,
    opponentAccuracy,
    playerAcpl,
    opponentAcpl,
    playerCounts,
    opponentCounts,
    blunderRate,
    mistakeRate,
    inaccuracyRate,
    tacticalAccuracy,
    endgameAccuracy,
    plies,
    strengths: strengths.slice(0, 4),
    turningPointPlies,
    mistakeThemes,
    coachVerdict: verdict,
    nextFocusGoal,
  };
}
