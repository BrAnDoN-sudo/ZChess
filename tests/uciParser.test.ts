import { describe, expect, it } from 'vitest';
import {
  centipawnsToWinChance,
  formatEvalScore,
  normalizeScoreToWhite,
  parseUciLine,
  scoreToCentipawns,
  UciMultiPvCollector,
} from '../src/engine/uciParser';

describe('parseUciLine', () => {
  it('parses handshake identifiers and signals', () => {
    expect(parseUciLine('id name Stockfish 17')).toEqual({
      kind: 'id',
      key: 'name',
      value: 'Stockfish 17',
    });
    expect(parseUciLine('id author the Stockfish developers')).toEqual({
      kind: 'id',
      key: 'author',
      value: 'the Stockfish developers',
    });
    expect(parseUciLine('uciok')).toEqual({ kind: 'uciok' });
    expect(parseUciLine('  readyok  ')).toEqual({ kind: 'readyok' });
  });

  it('parses centipawn info lines with MultiPV, nodes, and PV', () => {
    const parsed = parseUciLine(
      'info depth 14 seldepth 20 multipv 2 score cp -45 nodes 123456 nps 540000 time 228 pv e7e5 g1f3 b8c6'
    );
    expect(parsed).toEqual({
      kind: 'info',
      line: {
        depth: 14,
        seldepth: 20,
        multipv: 2,
        score: { type: 'cp', value: -45, bound: undefined },
        nodes: 123456,
        nps: 540000,
        timeMs: 228,
        pv: ['e7e5', 'g1f3', 'b8c6'],
      },
    });
  });

  it('parses mate scores and bounds', () => {
    const matePos = parseUciLine('info depth 18 score mate 3 pv d1h5 g6h5 f7f8q');
    expect(matePos?.kind).toBe('info');
    if (matePos?.kind === 'info') {
      expect(matePos.line.score).toEqual({ type: 'mate', value: 3, bound: undefined });
      expect(matePos.line.pv).toEqual(['d1h5', 'g6h5', 'f7f8q']);
    }

    const mateNeg = parseUciLine('info depth 12 score mate -2 lowerbound pv a1a2');
    expect(mateNeg?.kind).toBe('info');
    if (mateNeg?.kind === 'info') {
      expect(mateNeg.line.score).toEqual({ type: 'mate', value: -2, bound: 'lowerbound' });
    }
  });

  it('parses bestmove including promotion, ponder, and (none)', () => {
    expect(parseUciLine('bestmove e2e4 ponder e7e5')).toEqual({
      kind: 'bestmove',
      bestMove: 'e2e4',
      ponder: 'e7e5',
    });
    expect(parseUciLine('bestmove e7e8q')).toEqual({
      kind: 'bestmove',
      bestMove: 'e7e8q',
      ponder: null,
    });
    expect(parseUciLine('bestmove (none)')).toEqual({
      kind: 'bestmove',
      bestMove: null,
      ponder: null,
    });
  });

  it('ignores malformed, empty, and currmove lines without throwing', () => {
    expect(parseUciLine('')).toBeNull();
    expect(parseUciLine('info currmove e2e4 currmovenumber 1')).toBeNull();
    expect(parseUciLine('info string NNUE evaluation enabled')).toBeNull();
    expect(parseUciLine('garbage tokens 123')).toBeNull();
    expect(parseUciLine('info depth abc score cp xyz')).toBeNull();
  });
});

describe('UciMultiPvCollector', () => {
  it('keeps the highest completed depth lines sorted by multipv index', () => {
    const collector = new UciMultiPvCollector();
    collector.ingest('info depth 6 multipv 1 score cp 20 pv e2e4');
    collector.ingest('info depth 6 multipv 2 score cp 10 pv d2d4');
    collector.ingest('info depth 8 multipv 2 score cp 5 pv d2d4 d7d5');
    collector.ingest('info depth 8 multipv 1 score cp 35 lowerbound pv e2e4');
    collector.ingest('info depth 8 multipv 1 score cp 32 pv e2e4 e7e5');
    collector.ingest('info depth 8 multipv 3 score cp -15 pv c2c4');

    const lines = collector.getLines();
    expect(lines).toHaveLength(3);
    expect(lines.map((l) => l.multipv)).toEqual([1, 2, 3]);
    expect(lines[0].score).toEqual({ type: 'cp', value: 32, bound: undefined });
    expect(lines[0].pv).toEqual(['e2e4', 'e7e5']);
    expect(lines[1].depth).toBe(8);
  });
});

describe('score utilities', () => {
  it('normalizes scores to White perspective', () => {
    expect(normalizeScoreToWhite({ type: 'cp', value: 120 }, 'w')).toEqual({
      type: 'cp',
      value: 120,
    });
    expect(normalizeScoreToWhite({ type: 'cp', value: 120 }, 'b')).toEqual({
      type: 'cp',
      value: -120,
      bound: undefined,
    });
    expect(normalizeScoreToWhite({ type: 'mate', value: -3, bound: 'lowerbound' }, 'b')).toEqual({
      type: 'mate',
      value: 3,
      bound: 'upperbound',
    });
  });

  it('maintains strict monotonicity across mate and centipawn scores', () => {
    const values = [
      scoreToCentipawns({ type: 'mate', value: 1 }),
      scoreToCentipawns({ type: 'mate', value: 3 }),
      scoreToCentipawns({ type: 'cp', value: 500 }),
      scoreToCentipawns({ type: 'cp', value: 0 }),
      scoreToCentipawns({ type: 'cp', value: -500 }),
      scoreToCentipawns({ type: 'mate', value: -3 }),
      scoreToCentipawns({ type: 'mate', value: -1 }),
    ];
    for (let i = 0; i < values.length - 1; i++) {
      expect(values[i]).toBeGreaterThan(values[i + 1]);
    }
  });

  it('maps centipawns to win chance in [0, 100] centered at 50', () => {
    expect(centipawnsToWinChance(0)).toBeCloseTo(50, 3);
    expect(centipawnsToWinChance(500)).toBeGreaterThan(80);
    expect(centipawnsToWinChance(-500)).toBeLessThan(20);
    expect(centipawnsToWinChance(10000)).toBeLessThanOrEqual(100);
    expect(centipawnsToWinChance(-10000)).toBeGreaterThanOrEqual(0);
  });

  it('formats evaluation labels cleanly', () => {
    expect(formatEvalScore({ type: 'cp', value: 140 })).toBe('+1.4');
    expect(formatEvalScore({ type: 'cp', value: -30 })).toBe('-0.3');
    expect(formatEvalScore({ type: 'cp', value: 2 })).toBe('0.0');
    expect(formatEvalScore({ type: 'mate', value: 3 })).toBe('M3');
    expect(formatEvalScore({ type: 'mate', value: -2 })).toBe('-M2');
  });
});
