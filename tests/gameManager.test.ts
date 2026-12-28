import { describe, expect, it } from 'vitest';
import { GameManager } from '../src/engine/gameManager';

describe('GameManager', () => {
  it('rejects illegal moves without corrupting board state', () => {
    const gm = new GameManager();
    const initialFen = gm.getFen();
    const res = gm.tryMove({ from: 'e2', to: 'e5' });
    expect(res.ok).toBe(false);
    expect(gm.getFen()).toBe(initialFen);
    expect(gm.getPlyCount()).toBe(0);
  });

  it('detects Fool’s Mate checkmate', () => {
    const gm = new GameManager();
    expect(gm.tryMove({ from: 'f2', to: 'f3' }).ok).toBe(true);
    expect(gm.tryMove({ from: 'e7', to: 'e5' }).ok).toBe(true);
    expect(gm.tryMove({ from: 'g2', to: 'g4' }).ok).toBe(true);
    expect(gm.tryMove({ from: 'd8', to: 'h4' }).ok).toBe(true);

    expect(gm.isCheckmate()).toBe(true);
    expect(gm.isGameOver()).toBe(true);
    expect(gm.getTermination()?.reason).toBe('checkmate');
    expect(gm.getTermination()?.winner).toBe('b');
  });

  it('detects stalemate', () => {
    const gm = new GameManager('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
    expect(gm.isStalemate()).toBe(true);
    expect(gm.isDraw()).toBe(true);
    expect(gm.getTermination()?.reason).toBe('stalemate');
  });

  it('detects insufficient material draws', () => {
    expect(new GameManager('4k3/8/8/8/8/8/8/4K3 w - - 0 1').isInsufficientMaterial()).toBe(true);
    expect(new GameManager('4k3/8/8/8/8/8/5B2/4K3 w - - 0 1').isInsufficientMaterial()).toBe(true);
    expect(new GameManager('4k3/8/8/8/8/8/5N2/4K3 w - - 0 1').isInsufficientMaterial()).toBe(true);
  });

  it('detects threefold repetition', () => {
    const gm = new GameManager();
    for (let i = 0; i < 2; i++) {
      gm.tryMove({ from: 'g1', to: 'f3' });
      gm.tryMove({ from: 'g8', to: 'f6' });
      gm.tryMove({ from: 'f3', to: 'g1' });
      gm.tryMove({ from: 'f6', to: 'g8' });
    }
    expect(gm.isThreefoldRepetition()).toBe(true);
    expect(gm.getTermination()?.reason).toBe('threefold_repetition');
  });

  it('detects 50-move rule draw', () => {
    const gm = new GameManager('4k3/8/8/8/8/8/4R3/4K3 w - - 100 60');
    expect(gm.isFiftyMoveDraw()).toBe(true);
    expect(gm.isDraw()).toBe(true);
  });

  it('detects promotion requirements and executes promotions', () => {
    const gm = new GameManager('4k3/P7/8/8/8/8/8/4K3 w - - 0 1');
    expect(gm.needsPromotion('a7', 'a8')).toBe(true);
    const res = gm.tryMove({ from: 'a7', to: 'a8', promotion: 'r' });
    expect(res.ok).toBe(true);
    expect(gm.getPiece('a8')?.type).toBe('r');
  });

  it('round-trips PGN export/import and rejects invalid PGN', () => {
    const gm = new GameManager();
    gm.tryMove({ from: 'e2', to: 'e4' });
    gm.tryMove({ from: 'e7', to: 'e5' });
    gm.tryMove({ from: 'g1', to: 'f3' });
    const pgn = gm.exportPgn({ White: 'Alice', Black: 'Z' });

    const reader = new GameManager();
    const loaded = reader.loadPgnSafe(pgn);
    expect(loaded.ok).toBe(true);
    expect(loaded.moves?.map((m) => m.san)).toEqual(['e4', 'e5', 'Nf3']);

    expect(reader.loadPgnSafe('not a valid pgn @@@').ok).toBe(false);
  });
});
