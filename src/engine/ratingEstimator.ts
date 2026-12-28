import type {
  ExperienceTier,
  GamePerformanceMetrics,
  GameResult,
  ParsedUciLine,
  RatingProfile,
  ZStrengthConfig,
} from './types';
import { scoreToCentipawns } from './uciParser';

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function computeMoveAccuracy(winChanceBefore: number, winChanceAfter: number): number {
  const drop = Math.max(0, winChanceBefore - winChanceAfter);
  const accuracy = 103.1668 * Math.exp(-0.04354 * drop) - 3.1669;
  return clamp(Math.round(accuracy * 10) / 10, 0, 100);
}

export function getSeedEloForExperience(tier: ExperienceTier): number {
  switch (tier) {
    case 'beginner':
      return 600;
    case 'casual':
      return 950;
    case 'intermediate':
      return 1350;
    case 'advanced':
      return 1700;
  }
}

export function estimateQualityElo(metrics: GamePerformanceMetrics): number {
  const acpl = Math.max(0, metrics.acpl);
  // Realistic mapping aligned with online rapid Elo bands:
  // ~15 ACPL -> ~2200, ~25 -> ~1950, ~55 -> ~1480, ~120 -> ~830, ~165 -> ~520
  const acplBase = 2550 - 760 * Math.log(1 + acpl / 18);

  const blunderPenalty = clamp(metrics.blunderRate, 0, 0.6) * 520;
  const mistakePenalty = clamp(metrics.mistakeRate, 0, 0.6) * 180;
  const tacticalAdjust = (clamp(metrics.tacticalAccuracy, 0, 100) - 65) * 3.0;
  const endgameAdjust = (clamp(metrics.endgameAccuracy, 0, 100) - 65) * 1.8;

  const raw = acplBase - blunderPenalty - mistakePenalty + tacticalAdjust + endgameAdjust;
  return Math.round(clamp(raw, 400, 2600));
}

export function estimateOutcomePerformance(result: GameResult, opponentElo: number): number {
  if (result === 'win') return opponentElo + 320;
  if (result === 'loss') return opponentElo - 320;
  return opponentElo;
}

export function computeBlendedGamePerformance(metrics: GamePerformanceMetrics): number {
  const qualityElo = estimateQualityElo(metrics);
  const outcomeElo = estimateOutcomePerformance(metrics.result, metrics.opponentElo);
  // Short games (< 14 moves) rely more on quality than noisy early outcomes
  const qualityWeight = metrics.moveCount < 14 ? 0.72 : 0.62;
  const blended = qualityElo * qualityWeight + outcomeElo * (1 - qualityWeight);
  return Math.round(clamp(blended, 400, 2600));
}

export function getNextPlacementOpponentElo(
  placementGames: GamePerformanceMetrics[],
  seedElo: number
): number {
  if (placementGames.length === 0) {
    return Math.round(clamp(seedElo, 450, 2200));
  }
  const latest = placementGames[placementGames.length - 1];
  const blended = computeBlendedGamePerformance(latest);
  const resultNudge = latest.result === 'win' ? 140 : latest.result === 'loss' ? -130 : 20;
  const stepTarget = latest.opponentElo * 0.45 + blended * 0.55 + resultNudge * 0.4;
  return Math.round(clamp(stepTarget, 400, 2400));
}

export function calibratePlacementRating(
  placementGames: GamePerformanceMetrics[],
  seedElo: number
): { estimatedElo: number; ratingDeviation: number; summary: string } {
  if (placementGames.length === 0) {
    return {
      estimatedElo: Math.round(clamp(seedElo, 400, 2400)),
      ratingDeviation: 240,
      summary: `Starting at ${Math.round(clamp(seedElo, 400, 2400))} Elo. Play more games to sharpen your estimate.`,
    };
  }

  let weightedSum = seedElo * 0.35;
  let totalWeight = 0.35;

  for (let i = 0; i < placementGames.length; i++) {
    const g = placementGames[i];
    const gamePerf = computeBlendedGamePerformance(g);
    // Later placement games are slightly better calibrated
    const weight = 1 + i * 0.2;
    weightedSum += gamePerf * weight;
    totalWeight += weight;
  }

  const estimatedElo = Math.round(clamp(weightedSum / totalWeight, 400, 2500));
  const ratingDeviation = Math.round(clamp(250 - placementGames.length * 42, 110, 250));

  const avgAccuracy =
    placementGames.reduce((sum, g) => sum + g.accuracy, 0) / placementGames.length;
  const wins = placementGames.filter((g) => g.result === 'win').length;
  const draws = placementGames.filter((g) => g.result === 'draw').length;
  const losses = placementGames.filter((g) => g.result === 'loss').length;

  const summary = `Placement complete (${wins}W–${draws}D–${losses}L, ${avgAccuracy.toFixed(0)}% avg accuracy). Z calibrated you around ${estimatedElo} Elo and will adapt from here.`;

  return { estimatedElo, ratingDeviation, summary };
}

export function expectedScore(playerElo: number, opponentElo: number): number {
  return 1 / (1 + Math.pow(10, (opponentElo - playerElo) / 400));
}

export function updateAdaptiveRating(
  profile: RatingProfile,
  metrics: GamePerformanceMetrics
): { nextElo: number; nextRd: number; delta: number } {
  const actualScore = metrics.result === 'win' ? 1 : metrics.result === 'draw' ? 0.5 : 0;
  const exp = expectedScore(profile.estimatedElo, metrics.opponentElo);

  // K-factor scales smoothly with Rating Deviation (faster early, steadier later)
  const kOutcome = clamp(profile.ratingDeviation * 0.32, 18, 64);
  const outcomeDelta = kOutcome * (actualScore - exp);

  // Small quality nudge pulls Elo toward demonstrated play quality (ACPL/tactics/blunders)
  const qualityElo = estimateQualityElo(metrics);
  const qualityGap = clamp(qualityElo - profile.estimatedElo, -450, 450);
  const qualityDelta = qualityGap * clamp(profile.ratingDeviation / 1100, 0.06, 0.16);

  const rawDelta = outcomeDelta + qualityDelta;
  const delta = Math.round(clamp(rawDelta, -90, 90));
  const nextElo = Math.round(clamp(profile.estimatedElo + delta, 400, 2600));
  const nextRd = Math.round(clamp(profile.ratingDeviation * 0.92, 65, 250));

  return { nextElo, nextRd, delta };
}

export function computeZEngineConfig(
  profile: RatingProfile,
  overrideElo?: number
): ZStrengthConfig {
  const baseTarget =
    overrideElo !== undefined
      ? overrideElo
      : profile.adaptiveMode
        ? profile.estimatedElo + profile.challengeOffset
        : profile.lockedElo;

  const targetElo = Math.round(clamp(baseTarget, 400, 2800));

  // Stockfish native UCI_Elo supports 1320..3190
  if (targetElo >= 1320) {
    const uciElo = clamp(targetElo, 1320, 3190);
    const depth = uciElo >= 2100 ? 15 : uciElo >= 1700 ? 13 : 11;
    const movetimeMs = uciElo >= 2100 ? 1600 : 1200;
    return {
      targetElo,
      useLimitStrength: true,
      uciElo,
      skillLevel: 20,
      depth,
      movetimeMs,
      multiPv: 1,
      beginnerBlendWeight: 0,
      maxBlunderCp: 0,
      label: `${uciElo} Elo (UCI Calibrated)`,
    };
  }

  // Below 1320: Stockfish Skill Level 0..4 + MultiPV + calibrated human-like move sampling
  const t = clamp((targetElo - 400) / (1320 - 400), 0, 1);
  const skillLevel = Math.round(t * 4);
  const depth = Math.round(2 + t * 4);
  const movetimeMs = Math.round(350 + t * 450);
  const beginnerBlendWeight = Math.round((1 - t * 0.72) * 100) / 100;
  const maxBlunderCp = Math.round(420 - t * 290);

  return {
    targetElo,
    useLimitStrength: false,
    skillLevel,
    depth,
    movetimeMs,
    multiPv: 5,
    beginnerBlendWeight,
    maxBlunderCp,
    label: `${targetElo} Elo (Coach Adaptive)`,
  };
}

export function selectBeginnerMoveFromMultiPv(
  lines: ParsedUciLine[],
  config: ZStrengthConfig,
  rng: () => number = Math.random
): string {
  const validLines = lines
    .filter((l) => l.pv.length > 0)
    .sort((a, b) => scoreToCentipawns(b.score) - scoreToCentipawns(a.score));

  if (validLines.length === 0) {
    return '';
  }
  if (validLines.length === 1 || config.beginnerBlendWeight <= 0) {
    return validLines[0].pv[0];
  }

  const bestCp = scoreToCentipawns(validLines[0].score);
  const withinBudget = validLines.filter((line) => {
    const loss = bestCp - scoreToCentipawns(line.score);
    return loss <= config.maxBlunderCp;
  });

  const pool = withinBudget.length > 0 ? withinBudget : validLines;
  const r = clamp(rng(), 0, 0.999999);

  // Softmax temperature decreases as player improves toward 1320
  const temperature = 95 + config.beginnerBlendWeight * 170;
  const weights = pool.map((line) => {
    const loss = Math.max(0, bestCp - scoreToCentipawns(line.score));
    return Math.exp(-loss / temperature);
  });

  const totalWeight = weights.reduce((a, b) => a + b, 0);
  let cumulative = 0;
  for (let i = 0; i < pool.length; i++) {
    cumulative += weights[i] / totalWeight;
    if (r <= cumulative) {
      return pool[i].pv[0];
    }
  }
  return pool[0].pv[0];
}

export function createDefaultRatingProfile(seedElo = 950): RatingProfile {
  return {
    estimatedElo: seedElo,
    ratingDeviation: 240,
    placementCompleted: false,
    placementGames: [],
    adaptiveMode: true,
    lockedElo: seedElo,
    challengeOffset: 50,
    gamesPlayed: 0,
    wins: 0,
    draws: 0,
    losses: 0,
  };
}
