import { Chess } from 'chess.js';
import { create } from 'zustand';
import {
  playCaptureSound,
  playCastleSound,
  playCheckSound,
  playGameEndSound,
  playIllegalSound,
  playMoveSound,
  playPromoteSound,
} from '../assets/sounds';
import { GameManager, START_FEN } from '../engine/gameManager';
import {
  calibratePlacementRating,
  computeZEngineConfig,
  createDefaultRatingProfile,
  estimateQualityElo,
  getNextPlacementOpponentElo,
  getSeedEloForExperience,
  updateAdaptiveRating,
} from '../engine/ratingEstimator';
import type {
  AppView,
  Color,
  ConceptProgress,
  EloHistoryPoint,
  EngineStatus,
  ExperienceTier,
  GamePerformanceMetrics,
  GameRecord,
  GameResult,
  GameReviewSummary,
  GameTermination,
  MoveRecord,
  PersistedAppData,
  PieceSymbol,
  ProgressiveHint,
  RatingProfile,
  Square,
  TimeControlPreset,
  UciScore,
  UserSettings,
} from '../engine/types';
import { uciClient } from '../engine/uciClient';
import { normalizeScoreToWhite } from '../engine/uciParser';
import { generateProgressiveHint } from '../tutor/hintGenerator';
import { analyzeGameWithEngine } from '../tutor/reviewAnalyzer';

export const TIME_CONTROLS: Record<
  TimeControlPreset,
  { label: string; shortLabel: string; initialMs: number | null; incrementMs: number }
> = {
  untimed: { label: 'Untimed (Relaxed)', shortLabel: 'Untimed', initialMs: null, incrementMs: 0 },
  'blitz-5-3': { label: 'Blitz 5 + 3', shortLabel: '5+3', initialMs: 5 * 60_000, incrementMs: 3_000 },
  'rapid-10-0': { label: 'Rapid 10 + 0', shortLabel: '10+0', initialMs: 10 * 60_000, incrementMs: 0 },
  'rapid-15-10': { label: 'Rapid 15 + 10', shortLabel: '15+10', initialMs: 15 * 60_000, incrementMs: 10_000 },
  'classical-30-0': { label: 'Classical 30 + 0', shortLabel: '30+0', initialMs: 30 * 60_000, incrementMs: 0 },
};

const DEFAULT_SETTINGS: UserSettings = {
  playerName: 'Player',
  experienceTier: 'casual',
  preferredColor: 'w',
  timeControl: 'untimed',
  liveHintsEnabled: true,
  showEvalBar: true,
  soundEnabled: true,
  boardTheme: 'classic-green',
  analysisDepth: 12,
};

const LOCAL_STORAGE_KEY = 'z-chess-data-v1';

const liveGame = new GameManager();
let reviewAbortController: AbortController | null = null;
let zMoveToken = 0;
let evalToken = 0;
let saveTimer: ReturnType<typeof setTimeout> | null = null;

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function buildBaselineMetrics(
  result: GameResult,
  opponentElo: number,
  moveCount: number
): GamePerformanceMetrics {
  // Neutral interim estimate prior to full Stockfish post-game review
  const acpl = result === 'win' ? 48 : result === 'draw' ? 62 : 85;
  const accuracy = result === 'win' ? 78 : result === 'draw' ? 72 : 63;
  return {
    result,
    opponentElo,
    acpl,
    blunderRate: result === 'win' ? 0.04 : result === 'draw' ? 0.07 : 0.14,
    mistakeRate: result === 'win' ? 0.08 : result === 'draw' ? 0.11 : 0.15,
    inaccuracyRate: 0.12,
    accuracy,
    tacticalAccuracy: accuracy,
    endgameAccuracy: accuracy,
    moveCount,
  };
}

function metricsFromReview(game: GameRecord, review: GameReviewSummary): GamePerformanceMetrics {
  const playerMoveCount = game.moves.filter((m) => m.color === game.playerColor).length;
  return {
    result: game.result,
    opponentElo: game.opponentElo,
    acpl: review.playerAcpl,
    blunderRate: review.blunderRate,
    mistakeRate: review.mistakeRate,
    inaccuracyRate: review.inaccuracyRate,
    accuracy: review.playerAccuracy,
    tacticalAccuracy: review.tacticalAccuracy,
    endgameAccuracy: review.endgameAccuracy,
    moveCount: Math.max(1, playerMoveCount),
  };
}

function resolveColor(pref: 'w' | 'b' | 'random'): Color {
  if (pref === 'random') return Math.random() < 0.5 ? 'w' : 'b';
  return pref;
}

function getGameResultForPlayer(termination: GameTermination, playerColor: Color): GameResult {
  if (termination.winner === null) return 'draw';
  return termination.winner === playerColor ? 'win' : 'loss';
}

function playMoveAudio(move: MoveRecord, isCheck: boolean, soundEnabled: boolean): void {
  if (isCheck) {
    playCheckSound(soundEnabled);
    return;
  }
  if (move.promotion) {
    playPromoteSound(soundEnabled);
    return;
  }
  if (move.piece === 'k' && Math.abs(move.from.charCodeAt(0) - move.to.charCodeAt(0)) === 2) {
    playCastleSound(soundEnabled);
    return;
  }
  if (move.captured) {
    playCaptureSound(soundEnabled);
    return;
  }
  playMoveSound(soundEnabled);
}

export interface PvPreviewState {
  active: boolean;
  ply: number;
  step: number;
  fen: string;
}

export interface ToastNotice {
  id: string;
  tone: 'info' | 'warning' | 'error' | 'success';
  message: string;
}

export interface AppState {
  bootstrapped: boolean;
  engineStatus: EngineStatus;
  activeView: AppView;
  showOnboarding: boolean;
  selectedConceptId: string;

  profile: RatingProfile;
  settings: UserSettings;
  eloHistory: EloHistoryPoint[];
  savedGames: GameRecord[];
  conceptProgress: Record<string, ConceptProgress>;
  recurringThemes: Record<string, number>;

  // Live game state
  gameId: string;
  startFen: string;
  fen: string;
  history: MoveRecord[];
  viewPly: number;
  playerColor: Color;
  flipped: boolean;
  isPlacementGame: boolean;
  placementIndex: number; // 0 = not placement, 1..3 = placement match number
  zTargetElo: number;
  zStrengthLabel: string;
  zThinking: boolean;
  checkedKingSquare: Square | null;
  liveEvalWhite: UciScore;
  gameOver: boolean;
  showGameOverModal: boolean;
  termination: GameTermination | null;
  clocks: { w: number | null; b: number | null; active: Color | null };
  lastMove: { from: Square; to: Square } | null;

  // Live coaching hints
  hintLoading: boolean;
  currentHint: ProgressiveHint | null;
  revealedHintLevel: 0 | 1 | 2 | 3;

  // Post-game review state
  activeReviewGameId: string | null;
  activeReview: GameReviewSummary | null;
  reviewRunning: boolean;
  reviewProgress: { current: number; total: number; message: string } | null;
  pvPreview: PvPreviewState | null;

  // Placement summary notice
  placementSummaryBanner: string | null;
  toast: ToastNotice | null;

  // Actions
  bootstrap: () => Promise<void>;
  retryEngine: () => Promise<void>;
  setActiveView: (view: AppView) => void;
  setSelectedConceptId: (id: string) => void;
  dismissToast: () => void;
  showToast: (message: string, tone?: ToastNotice['tone']) => void;
  dismissGameOverModal: () => void;
  dismissPlacementBanner: () => void;

  completeOnboardingWithPlacement: (opts: {
    playerName: string;
    experienceTier: ExperienceTier;
    preferredColor: 'w' | 'b' | 'random';
    timeControl: TimeControlPreset;
    liveHintsEnabled: boolean;
  }) => void;
  skipPlacement: (seedElo: number, opts?: Partial<UserSettings>) => void;
  recalibratePlacement: () => void;

  startNewGame: (opts?: { color?: Color; placementIndex?: number; opponentElo?: number }) => void;
  makePlayerMove: (from: Square, to: Square, promotion?: PieceSymbol) => boolean;
  getLegalTargets: (square: Square) => ReturnType<GameManager['getLegalTargets']>;
  needsPromotion: (from: Square, to: Square) => boolean;
  resignGame: () => void;
  offerDraw: () => void;
  undoMove: () => void;
  tickClock: (deltaMs: number) => void;
  toggleFlipBoard: () => void;
  setViewPly: (ply: number) => void;

  toggleLiveHints: () => void;
  requestNextHint: () => Promise<void>;
  clearHint: () => void;

  runPostGameReview: (gameId?: string) => Promise<void>;
  cancelReview: () => void;
  openGameReview: (gameId: string) => void;
  stepBestLine: (step: number) => void;
  exitBestLinePreview: () => void;

  exportCurrentPgn: () => Promise<void>;
  exportGamePgn: (gameId: string) => Promise<void>;
  importPgnAndReview: () => Promise<void>;

  markConceptViewed: (conceptId: string) => void;
  completeConceptDrill: (conceptId: string) => void;

  setZStrengthMode: (opts: { adaptiveMode?: boolean; lockedElo?: number; challengeOffset?: number }) => void;
  updateSettings: (partial: Partial<UserSettings>) => void;
  resetAllProgress: () => void;
}

function buildPersistPayload(state: AppState): PersistedAppData {
  return {
    version: 1,
    onboardingCompleted: !state.showOnboarding,
    profile: state.profile,
    settings: state.settings,
    eloHistory: state.eloHistory,
    savedGames: state.savedGames.slice(0, 100),
    conceptProgress: state.conceptProgress,
    recurringThemes: state.recurringThemes,
  };
}

function schedulePersist(get: () => AppState, immediate = false): void {
  const flush = () => {
    const payload = buildPersistPayload(get());
    if (window.zChess?.storage) {
      void window.zChess.storage.save(payload);
    } else {
      try {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(payload));
      } catch {
        // ignore quota errors
      }
    }
  };

  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  if (immediate) {
    flush();
  } else {
    saveTimer = setTimeout(flush, 250);
  }
}

async function loadPersisted(): Promise<PersistedAppData | null> {
  if (window.zChess?.storage) {
    const data = await window.zChess.storage.load();
    return data ?? null;
  }
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as PersistedAppData) : null;
  } catch {
    return null;
  }
}

let statusUnsubscribe: (() => void) | null = null;

export const useAppStore = create<AppState>((set, get) => {
  const triggerZMoveIfNeeded = () => {
    const state = get();
    if (state.gameOver || liveGame.isGameOver()) return;
    if (liveGame.getTurn() === state.playerColor) return;

    const myToken = ++zMoveToken;
    const fen = liveGame.getFen();
    const zConfig = computeZEngineConfig(state.profile, state.zTargetElo);

    set({ zThinking: true });

    // Small human-feeling pause so pieces don't teleport instantaneously
    const minDelay = 280;
    const started = Date.now();

    void uciClient
      .computeZMove(fen, zConfig)
      .then((res) => {
        if (myToken !== zMoveToken || res.aborted) return;
        const waitMs = Math.max(0, minDelay - (Date.now() - started));
        setTimeout(() => {
          if (myToken !== zMoveToken) return;
          const current = get();
          if (current.gameOver || liveGame.getFen() !== fen) {
            set({ zThinking: false });
            return;
          }

          if (!res.uciMove) {
            set({ zThinking: false });
            finishGameIfTerminal();
            return;
          }

          const attempt = liveGame.tryUciMove(res.uciMove);
          if (!attempt.ok || !attempt.move) {
            set({ zThinking: false });
            get().showToast(`Z encountered an unexpected move (${res.uciMove}). Retrying...`, 'warning');
            return;
          }

          const move = attempt.move;
          const nextHistory = liveGame.getHistory();
          const inCheck = liveGame.isCheck();
          playMoveAudio(move, inCheck, current.settings.soundEnabled);

          const tc = TIME_CONTROLS[current.settings.timeControl];
          const nextClocks = { ...current.clocks };
          if (tc.initialMs !== null) {
            const mover = move.color;
            if (nextClocks[mover] !== null) {
              nextClocks[mover] = (nextClocks[mover] ?? 0) + tc.incrementMs;
            }
            nextClocks.active = liveGame.getTurn();
          }

          set({
            fen: liveGame.getFen(),
            history: nextHistory,
            viewPly: nextHistory.length,
            zThinking: false,
            checkedKingSquare: liveGame.getCheckedKingSquare(),
            lastMove: { from: move.from, to: move.to },
            clocks: nextClocks,
            currentHint: null,
            revealedHintLevel: 0,
          });

          if (!finishGameIfTerminal()) {
            triggerLiveEval();
          }
        }, waitMs);
      })
      .catch((err) => {
        if (myToken !== zMoveToken) return;
        set({ zThinking: false });
        get().showToast(
          `Engine error: ${err instanceof Error ? err.message : String(err)}`,
          'error'
        );
      });
  };

  const triggerLiveEval = () => {
    const state = get();
    if (!state.settings.showEvalBar || state.gameOver) return;
    const fen = liveGame.getFen();
    const myToken = ++evalToken;

    void uciClient
      .analyzePosition(fen, { depth: 9, multiPv: 1, movetimeMs: 450, searchId: `eval-${myToken}` })
      .then((res) => {
        if (myToken !== evalToken || res.aborted) return;
        const top = res.lines[0];
        if (!top) return;
        const turn = liveGame.getTurn();
        set({ liveEvalWhite: normalizeScoreToWhite(top.score, turn) });
      })
      .catch(() => {
        // Non-critical eval bar errors stay silent
      });
  };

  const finishGameWithTermination = (termination: GameTermination) => {
    const state = get();
    if (state.gameOver) return;

    zMoveToken += 1;
    evalToken += 1;
    playGameEndSound(state.settings.soundEnabled);

    const result = getGameResultForPlayer(termination, state.playerColor);
    const history = liveGame.getHistory();
    const playerMoves = history.filter((m) => m.color === state.playerColor).length;

    const pgn = liveGame.exportPgn({
      Event: state.isPlacementGame ? `Z Chess Placement ${state.placementIndex}/3` : 'Z Chess Adaptive Match',
      Site: 'Z Chess Desktop',
      Date: new Date().toISOString().slice(0, 10).replace(/-/g, '.'),
      White: state.playerColor === 'w' ? state.settings.playerName : `Z (${state.zTargetElo})`,
      Black: state.playerColor === 'b' ? state.settings.playerName : `Z (${state.zTargetElo})`,
      Result:
        termination.winner === null ? '1/2-1/2' : termination.winner === 'w' ? '1-0' : '0-1',
    });

    const record: GameRecord = {
      id: state.gameId,
      createdAt: Date.now(),
      playerColor: state.playerColor,
      opponentElo: state.zTargetElo,
      result,
      termination,
      isPlacement: state.isPlacementGame,
      pgn,
      startFen: state.startFen,
      moves: history,
      source: 'local',
    };

    const metrics = buildBaselineMetrics(result, state.zTargetElo, Math.max(1, playerMoves));
    let nextProfile: RatingProfile = {
      ...state.profile,
      gamesPlayed: state.profile.gamesPlayed + 1,
      wins: state.profile.wins + (result === 'win' ? 1 : 0),
      draws: state.profile.draws + (result === 'draw' ? 1 : 0),
      losses: state.profile.losses + (result === 'loss' ? 1 : 0),
    };

    let placementSummaryBanner: string | null = state.placementSummaryBanner;
    if (state.isPlacementGame) {
      const nextPlacementGames = [...nextProfile.placementGames, metrics];
      nextProfile.placementGames = nextPlacementGames;
      const seedElo = getSeedEloForExperience(state.settings.experienceTier);
      if (nextPlacementGames.length >= 3) {
        const calibrated = calibratePlacementRating(nextPlacementGames, seedElo);
        nextProfile = {
          ...nextProfile,
          estimatedElo: calibrated.estimatedElo,
          ratingDeviation: calibrated.ratingDeviation,
          placementCompleted: true,
        };
        placementSummaryBanner = calibrated.summary;
      } else {
        const partial = calibratePlacementRating(nextPlacementGames, seedElo);
        nextProfile = {
          ...nextProfile,
          estimatedElo: partial.estimatedElo,
          ratingDeviation: partial.ratingDeviation,
        };
      }
    } else {
      const update = updateAdaptiveRating(nextProfile, metrics);
      nextProfile = {
        ...nextProfile,
        estimatedElo: update.nextElo,
        ratingDeviation: update.nextRd,
      };
    }

    const historyPoint: EloHistoryPoint = {
      id: record.id,
      timestamp: record.createdAt,
      elo: nextProfile.estimatedElo,
      opponentElo: state.zTargetElo,
      result,
      isPlacement: state.isPlacementGame,
    };

    set({
      gameOver: true,
      showGameOverModal: true,
      zThinking: false,
      termination,
      clocks: { ...state.clocks, active: null },
      profile: nextProfile,
      savedGames: [record, ...state.savedGames.filter((g) => g.id !== record.id)].slice(0, 100),
      eloHistory: [...state.eloHistory, historyPoint],
      placementSummaryBanner,
    });

    schedulePersist(get, true);
  };

  const finishGameIfTerminal = (): boolean => {
    const term = liveGame.getTermination();
    if (!term) return false;
    finishGameWithTermination(term);
    return true;
  };

  return {
    bootstrapped: false,
    engineStatus: { state: 'idle', engineName: null, binaryPath: null },
    activeView: 'play',
    showOnboarding: true,
    selectedConceptId: 'center-control',

    profile: createDefaultRatingProfile(950),
    settings: { ...DEFAULT_SETTINGS },
    eloHistory: [],
    savedGames: [],
    conceptProgress: {},
    recurringThemes: {},

    gameId: makeId('game'),
    startFen: START_FEN,
    fen: START_FEN,
    history: [],
    viewPly: 0,
    playerColor: 'w',
    flipped: false,
    isPlacementGame: false,
    placementIndex: 0,
    zTargetElo: 1000,
    zStrengthLabel: '1000 Elo (Coach Adaptive)',
    zThinking: false,
    checkedKingSquare: null,
    liveEvalWhite: { type: 'cp', value: 20 },
    gameOver: false,
    showGameOverModal: false,
    termination: null,
    clocks: { w: null, b: null, active: null },
    lastMove: null,

    hintLoading: false,
    currentHint: null,
    revealedHintLevel: 0,

    activeReviewGameId: null,
    activeReview: null,
    reviewRunning: false,
    reviewProgress: null,
    pvPreview: null,

    placementSummaryBanner: null,
    toast: null,

    bootstrap: async () => {
      if (get().bootstrapped) return;

      if (!statusUnsubscribe) {
        statusUnsubscribe = uciClient.onStatus((status) => {
          set({ engineStatus: status });
        });
      }

      const saved = await loadPersisted();
      if (saved) {
        const mergedSettings: UserSettings = { ...DEFAULT_SETTINGS, ...saved.settings };
        const mergedProfile: RatingProfile = {
          ...createDefaultRatingProfile(getSeedEloForExperience(mergedSettings.experienceTier)),
          ...saved.profile,
        };
        const zConfig = computeZEngineConfig(mergedProfile);
        set({
          profile: mergedProfile,
          settings: mergedSettings,
          eloHistory: saved.eloHistory ?? [],
          savedGames: saved.savedGames ?? [],
          conceptProgress: saved.conceptProgress ?? {},
          recurringThemes: saved.recurringThemes ?? {},
          showOnboarding: !saved.onboardingCompleted,
          zTargetElo: zConfig.targetElo,
          zStrengthLabel: zConfig.label,
        });
      }

      const status = await uciClient.init();
      set({ engineStatus: status, bootstrapped: true });

      const current = get();
      if (!current.showOnboarding && current.history.length === 0) {
        current.startNewGame();
      }
    },

    retryEngine: async () => {
      set({ engineStatus: { ...get().engineStatus, state: 'initializing', message: 'Restarting Stockfish...' } });
      const status = await uciClient.restart();
      set({ engineStatus: status });
      if (status.state === 'ready') {
        get().showToast('Stockfish engine restarted successfully.', 'success');
      }
    },

    setActiveView: (view) => {
      set({ activeView: view, pvPreview: view === 'review' ? get().pvPreview : null });
    },

    setSelectedConceptId: (id) => {
      set({ selectedConceptId: id });
      get().markConceptViewed(id);
    },

    dismissToast: () => set({ toast: null }),

    showToast: (message, tone = 'info') => {
      const id = makeId('toast');
      set({ toast: { id, tone, message } });
      setTimeout(() => {
        if (get().toast?.id === id) {
          set({ toast: null });
        }
      }, 4500);
    },

    dismissGameOverModal: () => set({ showGameOverModal: false }),
    dismissPlacementBanner: () => set({ placementSummaryBanner: null }),

    completeOnboardingWithPlacement: (opts) => {
      const seedElo = getSeedEloForExperience(opts.experienceTier);
      const nextSettings: UserSettings = {
        ...get().settings,
        playerName: opts.playerName.trim() || 'Player',
        experienceTier: opts.experienceTier,
        preferredColor: opts.preferredColor,
        timeControl: opts.timeControl,
        liveHintsEnabled: opts.liveHintsEnabled,
      };
      const freshProfile = createDefaultRatingProfile(seedElo);

      set({
        settings: nextSettings,
        profile: freshProfile,
        showOnboarding: false,
        activeView: 'play',
        placementSummaryBanner: null,
      });

      get().startNewGame({ placementIndex: 1, opponentElo: seedElo });
      schedulePersist(get, true);
    },

    skipPlacement: (seedElo, opts) => {
      const clamped = Math.max(400, Math.min(2400, Math.round(seedElo)));
      const nextSettings: UserSettings = { ...get().settings, ...opts };
      const nextProfile: RatingProfile = {
        ...get().profile,
        estimatedElo: clamped,
        lockedElo: clamped,
        ratingDeviation: 190,
        placementCompleted: true,
        placementGames: [],
      };
      set({
        settings: nextSettings,
        profile: nextProfile,
        showOnboarding: false,
        activeView: 'play',
        placementSummaryBanner: null,
      });
      get().startNewGame();
      schedulePersist(get, true);
    },

    recalibratePlacement: () => {
      const state = get();
      const seedElo = getSeedEloForExperience(state.settings.experienceTier);
      const nextProfile: RatingProfile = {
        ...state.profile,
        estimatedElo: seedElo,
        ratingDeviation: 240,
        placementCompleted: false,
        placementGames: [],
      };
      set({
        profile: nextProfile,
        activeView: 'play',
        placementSummaryBanner: 'Re-calibration started! Play 3 placement matches so Z can tune your estimate.',
      });
      get().startNewGame({ placementIndex: 1, opponentElo: seedElo });
      schedulePersist(get, true);
    },

    startNewGame: (opts) => {
      zMoveToken += 1;
      evalToken += 1;
      void uciClient.stop();

      const state = get();
      const seedElo = getSeedEloForExperience(state.settings.experienceTier);

      let placementIndex = opts?.placementIndex ?? 0;
      if (placementIndex === 0 && !state.profile.placementCompleted && state.profile.placementGames.length < 3) {
        placementIndex = state.profile.placementGames.length + 1;
      }
      const isPlacementGame = placementIndex >= 1 && placementIndex <= 3;

      const opponentElo =
        opts?.opponentElo ??
        (isPlacementGame
          ? getNextPlacementOpponentElo(state.profile.placementGames, seedElo)
          : undefined);

      const zConfig = computeZEngineConfig(state.profile, opponentElo);
      const playerColor = opts?.color ?? resolveColor(state.settings.preferredColor);
      const tc = TIME_CONTROLS[state.settings.timeControl];

      liveGame.reset(START_FEN);

      set({
        gameId: makeId('game'),
        startFen: START_FEN,
        fen: START_FEN,
        history: [],
        viewPly: 0,
        playerColor,
        flipped: playerColor === 'b',
        isPlacementGame,
        placementIndex,
        zTargetElo: zConfig.targetElo,
        zStrengthLabel: zConfig.label,
        zThinking: false,
        checkedKingSquare: null,
        liveEvalWhite: { type: 'cp', value: 20 },
        gameOver: false,
        showGameOverModal: false,
        termination: null,
        lastMove: null,
        clocks: {
          w: tc.initialMs,
          b: tc.initialMs,
          active: tc.initialMs !== null ? 'w' : null,
        },
        currentHint: null,
        revealedHintLevel: 0,
        hintLoading: false,
        pvPreview: null,
        activeView: 'play',
      });

      if (playerColor === 'b') {
        triggerZMoveIfNeeded();
      } else {
        triggerLiveEval();
      }
    },

    getLegalTargets: (square) => liveGame.getLegalTargets(square),
    needsPromotion: (from, to) => liveGame.needsPromotion(from, to),

    makePlayerMove: (from, to, promotion) => {
      const state = get();
      if (state.gameOver || state.zThinking) return false;
      if (state.viewPly !== state.history.length) {
        // Snap back to live position before allowing move
        set({ viewPly: state.history.length });
      }
      if (liveGame.getTurn() !== state.playerColor) {
        playIllegalSound(state.settings.soundEnabled);
        return false;
      }

      const attempt = liveGame.tryMove({ from, to, promotion });
      if (!attempt.ok || !attempt.move) {
        playIllegalSound(state.settings.soundEnabled);
        return false;
      }

      const move = attempt.move;
      const nextHistory = liveGame.getHistory();
      playMoveAudio(move, liveGame.isCheck(), state.settings.soundEnabled);

      const tc = TIME_CONTROLS[state.settings.timeControl];
      const nextClocks = { ...state.clocks };
      if (tc.initialMs !== null) {
        if (nextClocks[state.playerColor] !== null) {
          nextClocks[state.playerColor] = (nextClocks[state.playerColor] ?? 0) + tc.incrementMs;
        }
        nextClocks.active = liveGame.getTurn();
      }

      set({
        fen: liveGame.getFen(),
        history: nextHistory,
        viewPly: nextHistory.length,
        checkedKingSquare: liveGame.getCheckedKingSquare(),
        lastMove: { from: move.from, to: move.to },
        clocks: nextClocks,
        currentHint: null,
        revealedHintLevel: 0,
      });

      if (!finishGameIfTerminal()) {
        triggerZMoveIfNeeded();
      }
      return true;
    },

    resignGame: () => {
      const state = get();
      if (state.gameOver) return;
      const winner: Color = state.playerColor === 'w' ? 'b' : 'w';
      finishGameWithTermination({
        reason: 'resignation',
        winner,
        message: 'You resigned — Z wins',
      });
    },

    offerDraw: () => {
      const state = get();
      if (state.gameOver) return;
      if (state.history.length < 10) {
        get().showToast('Play at least 5 moves before offering a draw.', 'info');
        return;
      }
      const evalCp =
        state.liveEvalWhite.type === 'cp'
          ? state.playerColor === 'w'
            ? state.liveEvalWhite.value
            : -state.liveEvalWhite.value
          : state.liveEvalWhite.value > 0
            ? state.playerColor === 'w'
              ? 1000
              : -1000
            : state.playerColor === 'w'
              ? -1000
              : 1000;

      if (evalCp > -80) {
        finishGameWithTermination({
          reason: 'draw_agreement',
          winner: null,
          message: 'Draw agreed with Z',
        });
      } else {
        get().showToast('Z declined the draw — the position is still worth playing on!', 'info');
      }
    },

    undoMove: () => {
      const state = get();
      if (state.gameOver || state.history.length === 0) return;

      zMoveToken += 1;
      evalToken += 1;
      void uciClient.stop();

      // Take back Z's reply + player's move when it's player's turn
      if (liveGame.getTurn() === state.playerColor && state.history.length >= 2) {
        liveGame.undo();
        liveGame.undo();
      } else {
        liveGame.undo();
      }

      const nextHistory = liveGame.getHistory();
      const last = nextHistory[nextHistory.length - 1];
      set({
        fen: liveGame.getFen(),
        history: nextHistory,
        viewPly: nextHistory.length,
        zThinking: false,
        checkedKingSquare: liveGame.getCheckedKingSquare(),
        lastMove: last ? { from: last.from, to: last.to } : null,
        currentHint: null,
        revealedHintLevel: 0,
      });

      triggerLiveEval();
    },

    tickClock: (deltaMs) => {
      const state = get();
      if (state.gameOver || !state.clocks.active) return;
      const side = state.clocks.active;
      const remaining = state.clocks[side];
      if (remaining === null) return;

      const next = Math.max(0, remaining - deltaMs);
      if (next === 0) {
        const winner: Color = side === 'w' ? 'b' : 'w';
        finishGameWithTermination({
          reason: 'timeout',
          winner,
          message: `${side === 'w' ? 'White' : 'Black'} ran out of time`,
        });
        return;
      }
      set({ clocks: { ...state.clocks, [side]: next } });
    },

    toggleFlipBoard: () => set({ flipped: !get().flipped }),

    setViewPly: (ply) => {
      const state = get();
      const activeGame =
        state.activeView === 'review' && state.activeReviewGameId
          ? state.savedGames.find((g) => g.id === state.activeReviewGameId)
          : null;
      const maxPly = activeGame ? activeGame.moves.length : state.history.length;
      const clamped = Math.max(0, Math.min(maxPly, ply));
      set({ viewPly: clamped, pvPreview: null });
    },

    toggleLiveHints: () => {
      const next = !get().settings.liveHintsEnabled;
      set({
        settings: { ...get().settings, liveHintsEnabled: next },
        currentHint: next ? get().currentHint : null,
        revealedHintLevel: next ? get().revealedHintLevel : 0,
      });
      schedulePersist(get);
    },

    requestNextHint: async () => {
      const state = get();
      if (state.gameOver || state.zThinking || !state.settings.liveHintsEnabled) return;
      if (liveGame.getTurn() !== state.playerColor) return;

      const fen = liveGame.getFen();
      if (state.currentHint && state.currentHint.fen === fen) {
        if (state.revealedHintLevel < 3) {
          set({ revealedHintLevel: (state.revealedHintLevel + 1) as 1 | 2 | 3 });
        }
        return;
      }

      set({ hintLoading: true });
      try {
        const res = await uciClient.analyzePosition(fen, {
          depth: 12,
          multiPv: 2,
          movetimeMs: 1100,
          searchId: `hint-${Date.now()}`,
        });
        if (res.aborted || liveGame.getFen() !== fen) {
          set({ hintLoading: false });
          return;
        }
        const hint = generateProgressiveHint(fen, res.lines);
        if (!hint) {
          set({ hintLoading: false });
          get().showToast('No hint available for this position.', 'info');
          return;
        }
        set({
          hintLoading: false,
          currentHint: hint,
          revealedHintLevel: 1,
        });
      } catch (err) {
        set({ hintLoading: false });
        get().showToast(
          `Could not generate hint: ${err instanceof Error ? err.message : String(err)}`,
          'error'
        );
      }
    },

    clearHint: () => set({ currentHint: null, revealedHintLevel: 0 }),

    runPostGameReview: async (targetGameId) => {
      const state = get();
      const gameId = targetGameId ?? state.savedGames[0]?.id ?? state.gameId;
      const game = state.savedGames.find((g) => g.id === gameId);
      if (!game) {
        get().showToast('Finish or import a game before running a review.', 'info');
        return;
      }
      if (game.moves.length === 0) {
        get().showToast('This game has no moves to analyze.', 'info');
        return;
      }

      reviewAbortController?.abort();
      const controller = new AbortController();
      reviewAbortController = controller;

      set({
        activeView: 'review',
        activeReviewGameId: game.id,
        activeReview: game.review ?? null,
        showGameOverModal: false,
        reviewRunning: true,
        viewPly: 0,
        pvPreview: null,
        reviewProgress: { current: 0, total: game.moves.length + 1, message: 'Preparing Stockfish review...' },
      });

      try {
        const review = await analyzeGameWithEngine({
          game,
          uciClient,
          depth: state.settings.analysisDepth,
          signal: controller.signal,
          onProgress: (current, total, message) => {
            if (reviewAbortController === controller) {
              set({ reviewProgress: { current, total, message } });
            }
          },
        });

        if (reviewAbortController !== controller) return;

        // Update saved game with full Stockfish review + refine recurring mistake themes
        const nextSaved = get().savedGames.map((g) =>
          g.id === game.id
            ? {
                ...g,
                review,
                estimatedAccuracy: review.playerAccuracy,
                estimatedAcpl: review.playerAcpl,
              }
            : g
        );

        const nextThemes = { ...get().recurringThemes };
        if (!game.review) {
          for (const [theme, count] of Object.entries(review.mistakeThemes)) {
            nextThemes[theme] = (nextThemes[theme] ?? 0) + count;
          }
        }

        // Update Elo history point accuracy + refine placement/rating using real Stockfish metrics
        const exactMetrics = metricsFromReview(game, review);
        const nextEloHistory = get().eloHistory.map((pt) =>
          pt.id === game.id
            ? {
                ...pt,
                accuracy: review.playerAccuracy,
                blunders: review.playerCounts.blunder,
                mistakes: review.playerCounts.mistake,
              }
            : pt
        );

        let nextProfile = { ...get().profile };
        if (game.isPlacement && !game.review) {
          const seedElo = getSeedEloForExperience(get().settings.experienceTier);
          const replaced = [...nextProfile.placementGames];
          if (replaced.length > 0) {
            replaced[replaced.length - 1] = exactMetrics;
            const calibrated = calibratePlacementRating(replaced, seedElo);
            nextProfile = {
              ...nextProfile,
              placementGames: replaced,
              estimatedElo: calibrated.estimatedElo,
              ratingDeviation: calibrated.ratingDeviation,
            };
          }
        } else if (!game.review && game.source === 'local') {
          const qualityElo = estimateQualityElo(exactMetrics);
          const subtleCorrection = Math.round(
            Math.max(-35, Math.min(35, (qualityElo - nextProfile.estimatedElo) * 0.08))
          );
          nextProfile = {
            ...nextProfile,
            estimatedElo: Math.max(400, Math.min(2600, nextProfile.estimatedElo + subtleCorrection)),
          };
        }

        const firstTurning = review.turningPointPlies[0] ?? Math.min(1, review.plies.length);
        set({
          savedGames: nextSaved,
          recurringThemes: nextThemes,
          eloHistory: nextEloHistory,
          profile: nextProfile,
          activeReview: review,
          reviewRunning: false,
          reviewProgress: null,
          viewPly: firstTurning,
        });

        schedulePersist(get, true);
        get().showToast(`Review complete — ${review.playerAccuracy.toFixed(0)}% accuracy`, 'success');
      } catch (err) {
        if (controller.signal.aborted) {
          set({ reviewRunning: false, reviewProgress: null });
          return;
        }
        set({ reviewRunning: false, reviewProgress: null });
        get().showToast(
          `Review failed: ${err instanceof Error ? err.message : String(err)}`,
          'error'
        );
      } finally {
        if (reviewAbortController === controller) {
          reviewAbortController = null;
        }
      }
    },

    cancelReview: () => {
      reviewAbortController?.abort();
      reviewAbortController = null;
      void uciClient.stop();
      set({ reviewRunning: false, reviewProgress: null });
    },

    openGameReview: (gameId) => {
      const game = get().savedGames.find((g) => g.id === gameId);
      if (!game) return;
      if (game.review) {
        set({
          activeView: 'review',
          activeReviewGameId: game.id,
          activeReview: game.review,
          viewPly: game.review.turningPointPlies[0] ?? 1,
          pvPreview: null,
        });
      } else {
        void get().runPostGameReview(game.id);
      }
    },

    stepBestLine: (step) => {
      const state = get();
      if (!state.activeReview) return;
      const plyReview = state.activeReview.plies.find((p) => p.ply === state.viewPly);
      if (!plyReview || plyReview.bestLineUci.length === 0) return;

      const clamped = Math.max(0, Math.min(plyReview.bestLineUci.length, step));
      const chess = new Chess(plyReview.fenBefore);
      for (let i = 0; i < clamped; i++) {
        const uci = plyReview.bestLineUci[i];
        try {
          chess.move({
            from: uci.slice(0, 2) as Square,
            to: uci.slice(2, 4) as Square,
            promotion: uci.length === 5 ? (uci[4] as PieceSymbol) : undefined,
          });
        } catch {
          break;
        }
      }

      set({
        pvPreview: {
          active: true,
          ply: plyReview.ply,
          step: clamped,
          fen: chess.fen(),
        },
      });
    },

    exitBestLinePreview: () => set({ pvPreview: null }),

    exportCurrentPgn: async () => {
      const state = get();
      const pgn = liveGame.exportPgn({
        Event: 'Z Chess Match',
        Site: 'Z Chess Desktop',
        Date: new Date().toISOString().slice(0, 10).replace(/-/g, '.'),
        White: state.playerColor === 'w' ? state.settings.playerName : `Z (${state.zTargetElo})`,
        Black: state.playerColor === 'b' ? state.settings.playerName : `Z (${state.zTargetElo})`,
      });
      if (window.zChess?.storage) {
        const res = await window.zChess.storage.exportPgn(pgn, `z-chess-${Date.now()}.pgn`);
        if (res.ok) get().showToast('PGN exported successfully.', 'success');
        else if (!res.canceled) get().showToast(res.error ?? 'Failed to export PGN.', 'error');
      } else {
        await navigator.clipboard?.writeText(pgn).catch(() => {});
        get().showToast('PGN copied to clipboard.', 'success');
      }
    },

    exportGamePgn: async (gameId) => {
      const game = get().savedGames.find((g) => g.id === gameId);
      if (!game) return;
      if (window.zChess?.storage) {
        const res = await window.zChess.storage.exportPgn(game.pgn, `${game.id}.pgn`);
        if (res.ok) get().showToast('PGN exported successfully.', 'success');
        else if (!res.canceled) get().showToast(res.error ?? 'Failed to export PGN.', 'error');
      } else {
        await navigator.clipboard?.writeText(game.pgn).catch(() => {});
        get().showToast('PGN copied to clipboard.', 'success');
      }
    },

    importPgnAndReview: async () => {
      let pgnText: string | undefined;
      if (window.zChess?.storage) {
        const res = await window.zChess.storage.importPgn();
        if (res.canceled) return;
        if (!res.ok || !res.pgn) {
          get().showToast(res.error ?? 'Failed to open PGN file.', 'error');
          return;
        }
        pgnText = res.pgn;
      } else {
        pgnText = window.prompt('Paste PGN text to import and analyze with Z:') ?? undefined;
        if (!pgnText) return;
      }

      const loader = new GameManager();
      const parsed = loader.loadPgnSafe(pgnText);
      if (!parsed.ok || !parsed.moves) {
        get().showToast(`Invalid PGN: ${parsed.error ?? 'Could not parse'}`, 'error');
        return;
      }

      const rawResult = parsed.headers?.['Result'] ?? '*';
      const playerColor: Color = 'w';
      const result: GameResult = rawResult === '1-0' ? 'win' : rawResult === '0-1' ? 'loss' : 'draw';

      const imported: GameRecord = {
        id: makeId('import'),
        createdAt: Date.now(),
        playerColor,
        opponentElo: get().profile.estimatedElo,
        result,
        termination: {
          reason: 'draw_agreement',
          winner: rawResult === '1-0' ? 'w' : rawResult === '0-1' ? 'b' : null,
          message: `Imported PGN (${rawResult})`,
        },
        isPlacement: false,
        pgn: pgnText,
        startFen: parsed.startFen ?? START_FEN,
        moves: parsed.moves,
        source: 'imported',
      };

      set({ savedGames: [imported, ...get().savedGames].slice(0, 100) });
      schedulePersist(get, true);
      await get().runPostGameReview(imported.id);
    },

    markConceptViewed: (conceptId) => {
      const existing = get().conceptProgress[conceptId] ?? {
        viewed: false,
        practicedCount: 0,
        mastered: false,
      };
      if (existing.viewed) return;
      set({
        conceptProgress: {
          ...get().conceptProgress,
          [conceptId]: { ...existing, viewed: true },
        },
      });
      schedulePersist(get);
    },

    completeConceptDrill: (conceptId) => {
      const existing = get().conceptProgress[conceptId] ?? {
        viewed: true,
        practicedCount: 0,
        mastered: false,
      };
      const practicedCount = existing.practicedCount + 1;
      set({
        conceptProgress: {
          ...get().conceptProgress,
          [conceptId]: {
            viewed: true,
            practicedCount,
            mastered: true,
            lastPracticedAt: Date.now(),
          },
        },
      });
      schedulePersist(get, true);
    },

    setZStrengthMode: (opts) => {
      const current = get().profile;
      const nextProfile: RatingProfile = {
        ...current,
        adaptiveMode: opts.adaptiveMode ?? current.adaptiveMode,
        lockedElo:
          opts.lockedElo !== undefined
            ? Math.max(400, Math.min(2800, Math.round(opts.lockedElo)))
            : current.lockedElo,
        challengeOffset:
          opts.challengeOffset !== undefined
            ? Math.max(-300, Math.min(400, Math.round(opts.challengeOffset)))
            : current.challengeOffset,
      };
      const zConfig = computeZEngineConfig(nextProfile);
      set({
        profile: nextProfile,
        zTargetElo: zConfig.targetElo,
        zStrengthLabel: zConfig.label,
      });
      schedulePersist(get, true);
    },

    updateSettings: (partial) => {
      const next = { ...get().settings, ...partial };
      set({ settings: next });
      schedulePersist(get, true);
      if (partial.showEvalBar === true) {
        triggerLiveEval();
      }
    },

    resetAllProgress: () => {
      const freshProfile = createDefaultRatingProfile(
        getSeedEloForExperience(get().settings.experienceTier)
      );
      set({
        profile: freshProfile,
        eloHistory: [],
        savedGames: [],
        conceptProgress: {},
        recurringThemes: {},
        activeReview: null,
        activeReviewGameId: null,
        placementSummaryBanner: null,
        showOnboarding: true,
      });
      schedulePersist(get, true);
    },
  };
});
