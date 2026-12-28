import type { Color, ParsedUciEvent, ParsedUciLine, UciScore } from './types';

export function parseUciLine(raw: string): ParsedUciEvent | null {
  if (typeof raw !== 'string') return null;
  const line = raw.trim();
  if (!line) return null;

  if (line === 'uciok') {
    return { kind: 'uciok' };
  }
  if (line === 'readyok') {
    return { kind: 'readyok' };
  }
  if (line.startsWith('id name ')) {
    const value = line.slice('id name '.length).trim();
    return value ? { kind: 'id', key: 'name', value } : null;
  }
  if (line.startsWith('id author ')) {
    const value = line.slice('id author '.length).trim();
    return value ? { kind: 'id', key: 'author', value } : null;
  }
  if (line.startsWith('bestmove ')) {
    const tokens = line.split(/\s+/);
    const rawMove = tokens[1];
    if (!rawMove) return null;
    const bestMove = rawMove === '(none)' || rawMove === '0000' ? null : rawMove;
    const ponderIdx = tokens.indexOf('ponder');
    const rawPonder = ponderIdx !== -1 ? tokens[ponderIdx + 1] : undefined;
    const ponder =
      rawPonder && rawPonder !== '(none)' && rawPonder !== '0000' ? rawPonder : null;
    return { kind: 'bestmove', bestMove, ponder };
  }
  if (line.startsWith('info ')) {
    return parseInfoLine(line);
  }
  return null;
}

function parseInfoLine(line: string): ParsedUciEvent | null {
  const tokens = line.split(/\s+/);
  let depth: number | undefined;
  let seldepth: number | undefined;
  let multipv = 1;
  let score: UciScore | undefined;
  let nodes: number | undefined;
  let nps: number | undefined;
  let timeMs: number | undefined;
  let pv: string[] = [];

  for (let i = 1; i < tokens.length; i++) {
    const tok = tokens[i];
    switch (tok) {
      case 'depth': {
        const val = Number.parseInt(tokens[++i] ?? '', 10);
        if (Number.isFinite(val)) depth = val;
        break;
      }
      case 'seldepth': {
        const val = Number.parseInt(tokens[++i] ?? '', 10);
        if (Number.isFinite(val)) seldepth = val;
        break;
      }
      case 'multipv': {
        const val = Number.parseInt(tokens[++i] ?? '', 10);
        if (Number.isFinite(val) && val >= 1) multipv = val;
        break;
      }
      case 'nodes': {
        const val = Number.parseInt(tokens[++i] ?? '', 10);
        if (Number.isFinite(val)) nodes = val;
        break;
      }
      case 'nps': {
        const val = Number.parseInt(tokens[++i] ?? '', 10);
        if (Number.isFinite(val)) nps = val;
        break;
      }
      case 'time': {
        const val = Number.parseInt(tokens[++i] ?? '', 10);
        if (Number.isFinite(val)) timeMs = val;
        break;
      }
      case 'score': {
        const scoreType = tokens[++i];
        const rawVal = tokens[++i];
        const val = Number.parseInt(rawVal ?? '', 10);
        if ((scoreType === 'cp' || scoreType === 'mate') && Number.isFinite(val)) {
          let bound: UciScore['bound'];
          const next = tokens[i + 1];
          if (next === 'lowerbound' || next === 'upperbound') {
            bound = next;
            i += 1;
          }
          score = { type: scoreType, value: val, bound };
        }
        break;
      }
      case 'pv': {
        pv = tokens
          .slice(i + 1)
          .filter((move) => /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move));
        i = tokens.length;
        break;
      }
      case 'string': {
        // Ignore informational string messages
        return null;
      }
      case 'currmove': {
        // Ignore currmove progress lines
        return null;
      }
      default:
        break;
    }
  }

  if (depth === undefined || !score) {
    return null;
  }

  return {
    kind: 'info',
    line: {
      depth,
      seldepth,
      multipv,
      score,
      nodes,
      nps,
      timeMs,
      pv,
    },
  };
}

export class UciMultiPvCollector {
  private readonly linesByPv = new Map<number, ParsedUciLine>();

  public ingest(rawLine: string): void {
    const event = parseUciLine(rawLine);
    if (!event || event.kind !== 'info') return;
    this.ingestLine(event.line);
  }

  public ingestLine(line: ParsedUciLine): void {
    // Prefer exact (unbounded) evaluations over lower/upper bounds at equal depth
    const existing = this.linesByPv.get(line.multipv);
    if (!existing) {
      this.linesByPv.set(line.multipv, line);
      return;
    }
    if (line.depth > existing.depth) {
      this.linesByPv.set(line.multipv, line);
      return;
    }
    if (line.depth === existing.depth) {
      const existingBounded = Boolean(existing.score.bound);
      const nextBounded = Boolean(line.score.bound);
      if (existingBounded && !nextBounded) {
        this.linesByPv.set(line.multipv, line);
      } else if (existingBounded === nextBounded && line.pv.length >= existing.pv.length) {
        this.linesByPv.set(line.multipv, line);
      }
    }
  }

  public getLines(): ParsedUciLine[] {
    return Array.from(this.linesByPv.values()).sort((a, b) => a.multipv - b.multipv);
  }

  public clear(): void {
    this.linesByPv.clear();
  }
}

export function normalizeScoreToWhite(score: UciScore, sideToMove: Color): UciScore {
  if (sideToMove === 'w') {
    return { ...score };
  }
  return {
    ...score,
    value: score.value === 0 ? 0 : -score.value,
    bound:
      score.bound === 'lowerbound'
        ? 'upperbound'
        : score.bound === 'upperbound'
          ? 'lowerbound'
          : undefined,
  };
}

export function scoreToCentipawns(score: UciScore): number {
  if (score.type === 'cp') {
    return score.value;
  }
  const absMoves = Math.min(99, Math.abs(score.value));
  const magnitude = 10000 - absMoves * 100;
  if (score.value === 0) {
    return 0;
  }
  return score.value > 0 ? magnitude : -magnitude;
}

export function centipawnsToWinChance(cp: number): number {
  const clamped = Math.max(-10000, Math.min(10000, cp));
  const chance = 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
  return Math.max(0, Math.min(100, chance));
}

export function formatEvalScore(scoreWhite: UciScore): string {
  if (scoreWhite.type === 'mate') {
    if (scoreWhite.value === 0) return '#';
    const prefix = scoreWhite.value > 0 ? 'M' : '-M';
    return `${prefix}${Math.abs(scoreWhite.value)}`;
  }
  const pawns = scoreWhite.value / 100;
  if (Math.abs(pawns) < 0.05) return '0.0';
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(1)}`;
}
