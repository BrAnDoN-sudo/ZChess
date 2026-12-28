export type Color = 'w' | 'b';

export type PieceSymbol = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

export type Square =
  | 'a1' | 'b1' | 'c1' | 'd1' | 'e1' | 'f1' | 'g1' | 'h1'
  | 'a2' | 'b2' | 'c2' | 'd2' | 'e2' | 'f2' | 'g2' | 'h2'
  | 'a3' | 'b3' | 'c3' | 'd3' | 'e3' | 'f3' | 'g3' | 'h3'
  | 'a4' | 'b4' | 'c4' | 'd4' | 'e4' | 'f4' | 'g4' | 'h4'
  | 'a5' | 'b5' | 'c5' | 'd5' | 'e5' | 'f5' | 'g5' | 'h5'
  | 'a6' | 'b6' | 'c6' | 'd6' | 'e6' | 'f6' | 'g6' | 'h6'
  | 'a7' | 'b7' | 'c7' | 'd7' | 'e7' | 'f7' | 'g7' | 'h7'
  | 'a8' | 'b8' | 'c8' | 'd8' | 'e8' | 'f8' | 'g8' | 'h8';

export type ExperienceTier = 'beginner' | 'casual' | 'intermediate' | 'advanced';

export type GameResult = 'win' | 'draw' | 'loss';

export type MoveClassification =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'good'
  | 'book'
  | 'inaccuracy'
  | 'mistake'
  | 'blunder';

export type BoardTheme = 'classic-green' | 'walnut' | 'lichess-brown' | 'slate-blue';

export type TimeControlPreset =
  | 'untimed'
  | 'blitz-5-3'
  | 'rapid-10-0'
  | 'rapid-15-10'
  | 'classical-30-0';

export type AppView = 'play' | 'review' | 'learn' | 'dashboard' | 'settings';

export type ConceptCategory = 'Opening' | 'Tactics' | 'Strategy' | 'Endgame';

export interface UciScore {
  type: 'cp' | 'mate';
  value: number;
  bound?: 'lowerbound' | 'upperbound';
}

export interface ParsedUciLine {
  depth: number;
  seldepth?: number;
  multipv: number;
  score: UciScore;
  nodes?: number;
  nps?: number;
  timeMs?: number;
  pv: string[];
}

export type ParsedUciEvent =
  | { kind: 'id'; key: 'name' | 'author'; value: string }
  | { kind: 'uciok' }
  | { kind: 'readyok' }
  | { kind: 'bestmove'; bestMove: string | null; ponder: string | null }
  | { kind: 'info'; line: ParsedUciLine };

export interface EngineStatus {
  state: 'idle' | 'initializing' | 'ready' | 'searching' | 'restarting' | 'error';
  engineName: string | null;
  binaryPath: string | null;
  message?: string;
  isFallback?: boolean;
}

export interface EngineSearchOptions {
  fen: string;
  depth?: number;
  movetimeMs?: number;
  multiPv?: number;
  limitStrength?: boolean;
  uciElo?: number;
  skillLevel?: number;
  searchId?: string;
}

export interface EngineSearchResult {
  bestMove: string | null;
  ponder: string | null;
  infoLines: string[];
  engineName: string | null;
  elapsedMs: number;
  aborted: boolean;
  searchId?: string;
}

export interface ZStrengthConfig {
  targetElo: number;
  useLimitStrength: boolean;
  uciElo?: number;
  skillLevel: number;
  depth: number;
  movetimeMs: number;
  multiPv: number;
  beginnerBlendWeight: number;
  maxBlunderCp: number;
  label: string;
}

export type GameTerminationReason =
  | 'checkmate'
  | 'stalemate'
  | 'threefold_repetition'
  | 'insufficient_material'
  | 'fifty_move_rule'
  | 'resignation'
  | 'timeout'
  | 'draw_agreement';

export interface GameTermination {
  reason: GameTerminationReason;
  winner: Color | null;
  message: string;
}

export interface MoveRecord {
  ply: number;
  san: string;
  uci: string;
  from: Square;
  to: Square;
  piece: PieceSymbol;
  color: Color;
  captured?: PieceSymbol;
  promotion?: PieceSymbol;
  fenBefore: string;
  fenAfter: string;
}

export interface GamePerformanceMetrics {
  result: GameResult;
  opponentElo: number;
  acpl: number;
  blunderRate: number;
  mistakeRate: number;
  inaccuracyRate: number;
  accuracy: number;
  tacticalAccuracy: number;
  endgameAccuracy: number;
  moveCount: number;
}

export interface RatingProfile {
  estimatedElo: number;
  ratingDeviation: number;
  placementCompleted: boolean;
  placementGames: GamePerformanceMetrics[];
  adaptiveMode: boolean;
  lockedElo: number;
  challengeOffset: number;
  gamesPlayed: number;
  wins: number;
  draws: number;
  losses: number;
}

export interface EloHistoryPoint {
  id: string;
  timestamp: number;
  elo: number;
  opponentElo: number;
  result: GameResult;
  isPlacement: boolean;
  accuracy?: number;
  blunders?: number;
  mistakes?: number;
}

export interface PlyReview {
  ply: number;
  moveNumber: number;
  color: Color;
  san: string;
  uci: string;
  from: Square;
  to: Square;
  fenBefore: string;
  fenAfter: string;
  bestMoveUci: string | null;
  bestMoveSan: string | null;
  bestLineUci: string[];
  bestLineSan: string[];
  evalBeforeWhite: UciScore;
  evalAfterWhite: UciScore;
  cpLoss: number;
  winChanceLoss: number;
  classification: MoveClassification;
  title: string;
  explanation: string;
  themes: string[];
  relatedConceptId?: string;
}

export interface ReviewStrength {
  ply: number;
  san: string;
  title: string;
  detail: string;
}

export interface ReviewCounts {
  brilliant: number;
  great: number;
  best: number;
  good: number;
  book: number;
  inaccuracy: number;
  mistake: number;
  blunder: number;
}

export interface GameReviewSummary {
  gameId: string;
  analyzedAt: number;
  depth: number;
  playerColor: Color;
  playerAccuracy: number;
  opponentAccuracy: number;
  playerAcpl: number;
  opponentAcpl: number;
  playerCounts: ReviewCounts;
  opponentCounts: ReviewCounts;
  blunderRate: number;
  mistakeRate: number;
  inaccuracyRate: number;
  tacticalAccuracy: number;
  endgameAccuracy: number;
  plies: PlyReview[];
  strengths: ReviewStrength[];
  turningPointPlies: number[];
  mistakeThemes: Record<string, number>;
  coachVerdict: string;
  nextFocusGoal: string;
}

export interface GameRecord {
  id: string;
  createdAt: number;
  playerColor: Color;
  opponentElo: number;
  result: GameResult;
  termination: GameTermination;
  isPlacement: boolean;
  pgn: string;
  startFen: string;
  moves: MoveRecord[];
  source: 'local' | 'imported';
  review?: GameReviewSummary;
  estimatedAccuracy?: number;
  estimatedAcpl?: number;
}

export interface ProgressiveHint {
  fen: string;
  level1Nudge: string;
  level2Focus: {
    message: string;
    focusSquare: Square;
    threatSquare?: Square;
  };
  level3Move: {
    from: Square;
    to: Square;
    uci: string;
    san: string;
    pvSan: string[];
    explanation: string;
    evalLabel: string;
  };
  conceptId?: string;
}

export interface ConceptDrill {
  prompt: string;
  fen: string;
  playerColor: Color;
  acceptedMovesUci: string[];
  hint: string;
  successExplanation: string;
}

export interface ChessConcept {
  id: string;
  title: string;
  category: ConceptCategory;
  difficulty: 'Beginner' | 'Intermediate';
  summary: string;
  ruleOfThumb: string;
  explanation: string[];
  keyTakeaways: string[];
  exampleFen: string;
  exampleHighlights?: Square[];
  exampleArrows?: Array<{ from: Square; to: Square; color?: string }>;
  drill: ConceptDrill;
}

export interface ConceptProgress {
  viewed: boolean;
  practicedCount: number;
  mastered: boolean;
  lastPracticedAt?: number;
}

export interface UserSettings {
  playerName: string;
  experienceTier: ExperienceTier;
  preferredColor: 'w' | 'b' | 'random';
  timeControl: TimeControlPreset;
  liveHintsEnabled: boolean;
  showEvalBar: boolean;
  soundEnabled: boolean;
  boardTheme: BoardTheme;
  analysisDepth: 10 | 12 | 15;
}

export interface PersistedAppData {
  version: 1;
  onboardingCompleted: boolean;
  profile: RatingProfile;
  settings: UserSettings;
  eloHistory: EloHistoryPoint[];
  savedGames: GameRecord[];
  conceptProgress: Record<string, ConceptProgress>;
  recurringThemes: Record<string, number>;
}

export interface WindowZChessApi {
  platform: string;
  engine: {
    getStatus: () => Promise<EngineStatus>;
    init: () => Promise<EngineStatus>;
    restart: () => Promise<EngineStatus>;
    search: (request: EngineSearchOptions) => Promise<EngineSearchResult>;
    stop: () => Promise<void>;
    onStatus: (callback: (status: EngineStatus) => void) => () => void;
  };
  storage: {
    load: () => Promise<PersistedAppData | null>;
    save: (data: PersistedAppData) => Promise<{ ok: boolean; error?: string }>;
    exportPgn: (
      pgn: string,
      defaultFileName?: string
    ) => Promise<{ ok: boolean; filePath?: string; canceled?: boolean; error?: string }>;
    importPgn: () => Promise<{ ok: boolean; pgn?: string; filePath?: string; canceled?: boolean; error?: string }>;
  };
}

declare global {
  interface Window {
    zChess?: WindowZChessApi;
  }
}
