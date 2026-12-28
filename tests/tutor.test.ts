import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import type { ParsedUciLine, Square, PieceSymbol } from '../src/engine/types';
import { CHESS_CONCEPTS } from '../src/tutor/concepts';
import { generateProgressiveHint } from '../src/tutor/hintGenerator';
import { classifyMove } from '../src/tutor/reviewAnalyzer';

describe('classifyMove', () => {
  it('classifies best, good, inaccuracy, mistake, and blunder accurately', () => {
    expect(
      classifyMove({ cpLoss: 0, winChanceLoss: 0, isBestMove: true, evalBeforeMoverCp: 30, evalAfterMoverCp: 30 })
    ).toBe('best');
    expect(
      classifyMove({ cpLoss: 30, winChanceLoss: 3.2, isBestMove: false, evalBeforeMoverCp: 30, evalAfterMoverCp: 0 })
    ).toBe('good');
    expect(
      classifyMove({ cpLoss: 90, winChanceLoss: 7.5, isBestMove: false, evalBeforeMoverCp: 50, evalAfterMoverCp: -40 })
    ).toBe('inaccuracy');
    expect(
      classifyMove({ cpLoss: 190, winChanceLoss: 15, isBestMove: false, evalBeforeMoverCp: 60, evalAfterMoverCp: -130 })
    ).toBe('mistake');
    expect(
      classifyMove({ cpLoss: 420, winChanceLoss: 28, isBestMove: false, evalBeforeMoverCp: 100, evalAfterMoverCp: -320 })
    ).toBe('blunder');
  });

  it('recognizes great and brilliant moves', () => {
    expect(
      classifyMove({
        cpLoss: 0,
        winChanceLoss: 0,
        isBestMove: true,
        secondBestGapCp: 220,
        evalBeforeMoverCp: 120,
        evalAfterMoverCp: 120,
      })
    ).toBe('great');

    expect(
      classifyMove({
        cpLoss: 10,
        winChanceLoss: 0.8,
        isBestMove: true,
        isSacrifice: true,
        evalBeforeMoverCp: 180,
        evalAfterMoverCp: 240,
      })
    ).toBe('brilliant');
  });
});

describe('generateProgressiveHint', () => {
  it('produces distinct nudge, focus, and move levels without spoiling level 1', () => {
    const fen = '2q1k3/8/8/5N2/8/8/8/4K3 w - - 0 1';
    const lines: ParsedUciLine[] = [
      {
        depth: 10,
        multipv: 1,
        score: { type: 'cp', value: 850 },
        pv: ['f5d6', 'e8d7', 'd6c8'],
      },
    ];
    const hint = generateProgressiveHint(fen, lines);
    expect(hint).not.toBeNull();
    expect(hint!.level1Nudge.toLowerCase()).not.toContain('nd6');
    expect(hint!.level1Nudge.toLowerCase()).not.toContain('f5d6');
    expect(hint!.level2Focus.focusSquare).toBe('f5');
    expect(hint!.level3Move.san).toBe('Nd6+');
    expect(hint!.level3Move.pvSan).toEqual(['Nd6+', 'Kd7', 'Nxc8']);
    expect(hint!.conceptId).toBe('forks');
  });
});

describe('CHESS_CONCEPTS validation', () => {
  it('has valid exampleFen and strictly legal drill solutions for every concept', () => {
    expect(CHESS_CONCEPTS.length).toBeGreaterThanOrEqual(12);

    for (const concept of CHESS_CONCEPTS) {
      expect(() => new Chess(concept.exampleFen)).not.toThrow();
      expect(concept.drill.acceptedMovesUci.length).toBeGreaterThan(0);

      for (const uci of concept.drill.acceptedMovesUci) {
        const chess = new Chess(concept.drill.fen);
        expect(chess.turn()).toBe(concept.drill.playerColor);
        const from = uci.slice(0, 2) as Square;
        const to = uci.slice(2, 4) as Square;
        const promotion = uci.length === 5 ? (uci[4] as PieceSymbol) : undefined;
        const moved = chess.move({ from, to, promotion });
        expect(moved, `Expected ${uci} to be legal in concept ${concept.id}`).toBeTruthy();
      }
    }
  });
});
