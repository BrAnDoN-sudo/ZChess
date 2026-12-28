import { describe, expect, it } from 'vitest';
import {
  calibratePlacementRating,
  computeMoveAccuracy,
  computeZEngineConfig,
  createDefaultRatingProfile,
  estimateQualityElo,
  getNextPlacementOpponentElo,
  selectBeginnerMoveFromMultiPv,
  updateAdaptiveRating,
} from '../src/engine/ratingEstimator';
import type { GamePerformanceMetrics, ParsedUciLine } from '../src/engine/types';

function makeMetrics(overrides: Partial<GamePerformanceMetrics>): GamePerformanceMetrics {
  return {
    result: 'draw',
    opponentElo: 1200,
    acpl: 55,
    blunderRate: 0.06,
    mistakeRate: 0.1,
    inaccuracyRate: 0.12,
    accuracy: 75,
    tacticalAccuracy: 74,
    endgameAccuracy: 72,
    moveCount: 28,
    ...overrides,
  };
}

describe('ratingEstimator', () => {
  it('computes realistic move accuracy bounds', () => {
    expect(computeMoveAccuracy(55, 55)).toBe(100);
    expect(computeMoveAccuracy(60, 50)).toBeGreaterThan(computeMoveAccuracy(60, 35));
    expect(computeMoveAccuracy(95, 5)).toBeGreaterThanOrEqual(0);
    expect(computeMoveAccuracy(95, 5)).toBeLessThan(15);
  });

  it('scales estimated quality Elo monotonically with ACPL and blunder rate', () => {
    const elite = estimateQualityElo(makeMetrics({ acpl: 15, blunderRate: 0.0, mistakeRate: 0.03, tacticalAccuracy: 92, endgameAccuracy: 90 }));
    const inter = estimateQualityElo(makeMetrics({ acpl: 55, blunderRate: 0.06, mistakeRate: 0.1, tacticalAccuracy: 74, endgameAccuracy: 72 }));
    const beginner = estimateQualityElo(makeMetrics({ acpl: 145, blunderRate: 0.22, mistakeRate: 0.2, tacticalAccuracy: 42, endgameAccuracy: 45 }));

    expect(elite).toBeGreaterThan(inter);
    expect(inter).toBeGreaterThan(beginner);
  });

  it('calibrates 3-game placement accurately for beginner, intermediate, and strong profiles', () => {
    const beginnerGames = [
      makeMetrics({ result: 'loss', opponentElo: 950, acpl: 165, blunderRate: 0.25, accuracy: 48, tacticalAccuracy: 40, endgameAccuracy: 40 }),
      makeMetrics({ result: 'loss', opponentElo: 760, acpl: 140, blunderRate: 0.2, accuracy: 52, tacticalAccuracy: 44, endgameAccuracy: 45 }),
      makeMetrics({ result: 'draw', opponentElo: 650, acpl: 120, blunderRate: 0.15, accuracy: 58, tacticalAccuracy: 50, endgameAccuracy: 52 }),
    ];
    const interGames = [
      makeMetrics({ result: 'win', opponentElo: 950, acpl: 65, blunderRate: 0.08, accuracy: 74, tacticalAccuracy: 72, endgameAccuracy: 70 }),
      makeMetrics({ result: 'loss', opponentElo: 1220, acpl: 70, blunderRate: 0.1, accuracy: 71, tacticalAccuracy: 68, endgameAccuracy: 68 }),
      makeMetrics({ result: 'win', opponentElo: 1120, acpl: 58, blunderRate: 0.05, accuracy: 78, tacticalAccuracy: 76, endgameAccuracy: 75 }),
    ];
    const strongGames = [
      makeMetrics({ result: 'win', opponentElo: 1350, acpl: 22, blunderRate: 0.0, accuracy: 91, tacticalAccuracy: 90, endgameAccuracy: 88 }),
      makeMetrics({ result: 'win', opponentElo: 1680, acpl: 28, blunderRate: 0.02, accuracy: 88, tacticalAccuracy: 86, endgameAccuracy: 85 }),
      makeMetrics({ result: 'draw', opponentElo: 1850, acpl: 25, blunderRate: 0.0, accuracy: 90, tacticalAccuracy: 89, endgameAccuracy: 87 }),
    ];

    const bCal = calibratePlacementRating(beginnerGames, 950);
    const iCal = calibratePlacementRating(interGames, 950);
    const sCal = calibratePlacementRating(strongGames, 1350);

    expect(bCal.estimatedElo).toBeLessThan(900);
    expect(iCal.estimatedElo).toBeGreaterThan(1000);
    expect(iCal.estimatedElo).toBeLessThan(1500);
    expect(sCal.estimatedElo).toBeGreaterThan(1650);
    expect(bCal.ratingDeviation).toBeLessThan(200);
  });

  it('adjusts next placement opponent Elo upward after a strong win and downward after a loss', () => {
    const startElo = 1000;
    const afterWin = getNextPlacementOpponentElo(
      [makeMetrics({ result: 'win', opponentElo: startElo, acpl: 35, blunderRate: 0.02 })],
      startElo
    );
    const afterLoss = getNextPlacementOpponentElo(
      [makeMetrics({ result: 'loss', opponentElo: startElo, acpl: 150, blunderRate: 0.25 })],
      startElo
    );
    expect(afterWin).toBeGreaterThan(startElo);
    expect(afterLoss).toBeLessThan(startElo);
  });

  it('updates adaptive Elo more for beating a stronger opponent and reduces RD', () => {
    const base = { ...createDefaultRatingProfile(1200), ratingDeviation: 140 };
    const beatStrong = updateAdaptiveRating(base, makeMetrics({ result: 'win', opponentElo: 1500, acpl: 40 }));
    const beatWeak = updateAdaptiveRating(base, makeMetrics({ result: 'win', opponentElo: 950, acpl: 40 }));

    expect(beatStrong.delta).toBeGreaterThan(beatWeak.delta);
    expect(beatStrong.nextRd).toBeLessThan(base.ratingDeviation);
    expect(beatStrong.nextElo).toBeGreaterThan(base.estimatedElo);
  });

  it('configures Stockfish UCI_Elo above 1320 and Skill Level + MultiPV below 1320', () => {
    const lowProfile = { ...createDefaultRatingProfile(800), adaptiveMode: true, challengeOffset: 50 };
    const lowConfig = computeZEngineConfig(lowProfile);
    expect(lowConfig.useLimitStrength).toBe(false);
    expect(lowConfig.multiPv).toBe(5);
    expect(lowConfig.skillLevel).toBeGreaterThanOrEqual(0);
    expect(lowConfig.skillLevel).toBeLessThanOrEqual(4);

    const highProfile = { ...createDefaultRatingProfile(1650), adaptiveMode: true, challengeOffset: 50 };
    const highConfig = computeZEngineConfig(highProfile);
    expect(highConfig.useLimitStrength).toBe(true);
    expect(highConfig.uciElo).toBe(1700);
    expect(highConfig.multiPv).toBe(1);

    const lockedProfile = { ...highProfile, adaptiveMode: false, lockedElo: 1400 };
    const lockedConfig = computeZEngineConfig(lockedProfile);
    expect(lockedConfig.targetElo).toBe(1400);
    expect(lockedConfig.uciElo).toBe(1400);
  });

  it('selects legal beginner candidate moves deterministically with seeded rng', () => {
    const lines: ParsedUciLine[] = [
      { depth: 4, multipv: 1, score: { type: 'cp', value: 100 }, pv: ['e2e4'] },
      { depth: 4, multipv: 2, score: { type: 'cp', value: 60 }, pv: ['d2d4'] },
      { depth: 4, multipv: 3, score: { type: 'cp', value: -400 }, pv: ['h2h4'] },
    ];
    const config = computeZEngineConfig(createDefaultRatingProfile(700));
    const pickFirst = selectBeginnerMoveFromMultiPv(lines, config, () => 0.01);
    const pickSecond = selectBeginnerMoveFromMultiPv(lines, config, () => 0.99);
    expect(['e2e4', 'd2d4']).toContain(pickFirst);
    expect(['e2e4', 'd2d4']).toContain(pickSecond);
    expect(pickFirst).not.toBe('h2h4');
  });
});
