import {
  BarChart3,
  BookOpen,
  Flag,
  Handshake,
  PlusCircle,
  RefreshCw,
  RotateCcw,
  Settings,
  Sparkles,
  Swords,
  Undo2,
  X,
} from 'lucide-react';
import { useEffect, useMemo } from 'react';
import { ChessBoard, type BoardArrow } from './components/Board/ChessBoard';
import { EvalBar } from './components/Board/EvalBar';
import { PlayerBar } from './components/Board/PlayerBar';
import { CoachPanel } from './components/CoachPanel/CoachPanel';
import { DashboardView } from './components/Dashboard/DashboardView';
import { LearnView } from './components/Learn/LearnView';
import { MoveHistory } from './components/MoveHistory/MoveHistory';
import { OnboardingModal } from './components/Onboarding/OnboardingModal';
import { SettingsView } from './components/Settings/SettingsView';
import { computeCapturedMaterial, START_FEN } from './engine/gameManager';
import type { Square } from './engine/types';
import { useAppStore } from './store/useAppStore';

export function App() {
  const {
    engineStatus,
    activeView,
    setActiveView,
    showOnboarding,
    profile,
    settings,
    savedGames,
    startFen,
    fen,
    history,
    viewPly,
    playerColor,
    flipped,
    isPlacementGame,
    placementIndex,
    zTargetElo,
    zThinking,
    checkedKingSquare,
    liveEvalWhite,
    gameOver,
    showGameOverModal,
    termination,
    clocks,
    currentHint,
    revealedHintLevel,
    activeReviewGameId,
    activeReview,
    pvPreview,
    toast,
    bootstrap,
    retryEngine,
    startNewGame,
    makePlayerMove,
    getLegalTargets,
    needsPromotion,
    resignGame,
    offerDraw,
    undoMove,
    tickClock,
    toggleFlipBoard,
    setViewPly,
    runPostGameReview,
    exportCurrentPgn,
    exportGamePgn,
    importPgnAndReview,
    dismissGameOverModal,
    dismissToast,
  } = useAppStore();

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  // Clock countdown interval
  useEffect(() => {
    if (gameOver || !clocks.active || activeView !== 'play') return;
    let last = Date.now();
    const timer = window.setInterval(() => {
      const now = Date.now();
      const delta = now - last;
      last = now;
      tickClock(delta);
    }, 200);
    return () => window.clearInterval(timer);
  }, [gameOver, clocks.active, activeView, tickClock]);

  // Keyboard navigation for Move History (Play & Review)
  useEffect(() => {
    if (activeView !== 'play' && activeView !== 'review') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const reviewGame =
        activeView === 'review' && activeReviewGameId
          ? savedGames.find((g) => g.id === activeReviewGameId)
          : null;
      const maxPly = reviewGame ? reviewGame.moves.length : history.length;

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setViewPly(viewPly - 1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setViewPly(viewPly + 1);
      } else if (e.key === 'Home') {
        e.preventDefault();
        setViewPly(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        setViewPly(maxPly);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeView, activeReviewGameId, savedGames, history.length, viewPly, setViewPly]);

  // Resolve active game context (Play vs Review)
  const reviewGame = useMemo(() => {
    if (activeView !== 'review' || !activeReviewGameId) return null;
    return savedGames.find((g) => g.id === activeReviewGameId) ?? null;
  }, [activeView, activeReviewGameId, savedGames]);

  const displayedMoves = reviewGame ? reviewGame.moves : history;
  const displayedStartFen = reviewGame ? reviewGame.startFen : startFen;
  const displayedPlayerColor = reviewGame ? reviewGame.playerColor : playerColor;
  const displayedOpponentElo = reviewGame ? reviewGame.opponentElo : zTargetElo;

  const displayedFen = useMemo(() => {
    if (activeView === 'review' && pvPreview?.active) {
      return pvPreview.fen;
    }
    if (viewPly <= 0) return displayedStartFen || START_FEN;
    return displayedMoves[viewPly - 1]?.fenAfter ?? fen;
  }, [activeView, pvPreview, viewPly, displayedStartFen, displayedMoves, fen]);

  const displayedLastMove = useMemo(() => {
    if (activeView === 'review' && pvPreview?.active) return null;
    if (viewPly <= 0) return null;
    const m = displayedMoves[viewPly - 1];
    return m ? { from: m.from, to: m.to } : null;
  }, [activeView, pvPreview, viewPly, displayedMoves]);

  const currentReviewPly = useMemo(() => {
    if (activeView !== 'review' || !activeReview || pvPreview?.active) return null;
    return activeReview.plies.find((p) => p.ply === viewPly) ?? null;
  }, [activeView, activeReview, pvPreview, viewPly]);

  const displayedEval = currentReviewPly
    ? currentReviewPly.evalAfterWhite
    : liveEvalWhite;

  const boardArrows = useMemo<BoardArrow[]>(() => {
    if (activeView === 'review' && currentReviewPly && !pvPreview?.active) {
      if (
        currentReviewPly.bestMoveUci &&
        currentReviewPly.bestMoveUci !== currentReviewPly.uci &&
        ['inaccuracy', 'mistake', 'blunder'].includes(currentReviewPly.classification)
      ) {
        return [
          {
            from: currentReviewPly.bestMoveUci.slice(0, 2) as Square,
            to: currentReviewPly.bestMoveUci.slice(2, 4) as Square,
            color: '#4ade80',
          },
        ];
      }
      return [];
    }
    if (
      activeView === 'play' &&
      currentHint &&
      revealedHintLevel === 3 &&
      viewPly === history.length
    ) {
      return [
        {
          from: currentHint.level3Move.from,
          to: currentHint.level3Move.to,
          color: '#38bdf8',
        },
      ];
    }
    return [];
  }, [activeView, currentReviewPly, pvPreview, currentHint, revealedHintLevel, viewPly, history.length]);

  const material = useMemo(() => computeCapturedMaterial(displayedFen), [displayedFen]);

  const isBoardInteractive =
    activeView === 'play' && !gameOver && !zThinking && viewPly === history.length;

  const boardFlipped = activeView === 'review' ? displayedPlayerColor === 'b' : flipped;

  const renderPlayerBar = (side: 'top' | 'bottom') => {
    const color = boardFlipped
      ? side === 'top'
        ? 'w'
        : 'b'
      : side === 'top'
        ? 'b'
        : 'w';
    const isUser = color === displayedPlayerColor;
    const captured = color === 'w' ? material.capturedByWhite : material.capturedByBlack;
    const lead = color === 'w' ? material.whiteMaterialLead : -material.whiteMaterialLead;

    return (
      <PlayerBar
        name={isUser ? settings.playerName : 'Z'}
        color={color}
        elo={isUser ? profile.estimatedElo : displayedOpponentElo}
        badge={
          isUser
            ? profile.placementCompleted
              ? 'Estimated'
              : `Placement ${Math.min(3, profile.placementGames.length + 1)}/3`
            : isPlacementGame && activeView === 'play'
              ? 'Calibrating'
              : profile.adaptiveMode
                ? 'Adaptive'
                : 'Locked'
        }
        badgeTone={isUser ? 'green' : isPlacementGame && activeView === 'play' ? 'amber' : 'blue'}
        isZ={!isUser}
        thinking={!isUser && activeView === 'play' && zThinking}
        capturedPieces={captured}
        materialLead={Math.max(0, lead)}
        clockMs={activeView === 'play' ? clocks[color] : null}
        clockActive={activeView === 'play' && clocks.active === color}
        withEval={settings.showEvalBar}
      />
    );
  };

  return (
    <div className="app-shell" data-board-theme={settings.boardTheme}>
      {/* Left Navigation Rail */}
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">Z</div>
          <div className="brand-text">
            <strong>Z Chess</strong>
            <span>Adaptive Trainer</span>
          </div>
        </div>

        <nav className="nav-list">
          <button
            type="button"
            className={`nav-btn ${activeView === 'play' ? 'active' : ''}`}
            onClick={() => setActiveView('play')}
          >
            <Swords size={18} /> Play vs Z
          </button>
          <button
            type="button"
            className={`nav-btn ${activeView === 'review' ? 'active' : ''}`}
            onClick={() => setActiveView('review')}
          >
            <Sparkles size={18} /> Game Review
          </button>
          <button
            type="button"
            className={`nav-btn ${activeView === 'learn' ? 'active' : ''}`}
            onClick={() => setActiveView('learn')}
          >
            <BookOpen size={18} /> Learn with Z
          </button>
          <button
            type="button"
            className={`nav-btn ${activeView === 'dashboard' ? 'active' : ''}`}
            onClick={() => setActiveView('dashboard')}
          >
            <BarChart3 size={18} /> Dashboard
          </button>
          <button
            type="button"
            className={`nav-btn ${activeView === 'settings' ? 'active' : ''}`}
            onClick={() => setActiveView('settings')}
          >
            <Settings size={18} /> Settings
          </button>
        </nav>

        <div className="sidebar-footer">
          <div className="elo-chip">
            <div className="elo-chip-values">
              <strong>Est. {profile.estimatedElo} Elo</strong>
              <span>
                {profile.placementCompleted
                  ? `Z target: ${zTargetElo} (${profile.adaptiveMode ? 'Adaptive' : 'Locked'})`
                  : `Placement ${profile.placementGames.length}/3`}
              </span>
            </div>
          </div>

          <div className="engine-chip">
            <span className={`status-dot ${engineStatus.state}`} />
            <span
              style={{
                fontSize: 11.5,
                color: 'var(--text-secondary)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
              title={engineStatus.message ?? engineStatus.state}
            >
              {engineStatus.engineName ?? 'Stockfish'}
            </span>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="main-content">
        {engineStatus.state === 'error' && !showOnboarding && (
          <div className="engine-banner">
            <span>
              <strong>Engine Alert:</strong> {engineStatus.message ?? 'Stockfish stopped unexpectedly.'}
            </span>
            <button type="button" className="btn btn-sm" onClick={() => void retryEngine()}>
              <RefreshCw size={13} /> Retry Engine
            </button>
          </div>
        )}

        {(activeView === 'play' || activeView === 'review') && (
          <div className="workspace">
            <section className="board-column">
              {renderPlayerBar('top')}

              <div className={`board-row ${settings.showEvalBar ? 'with-eval' : ''}`}>
                {settings.showEvalBar && (
                  <EvalBar scoreWhite={displayedEval} flipped={boardFlipped} />
                )}
                <ChessBoard
                  fen={displayedFen}
                  flipped={boardFlipped}
                  interactive={isBoardInteractive}
                  allowedColor={playerColor}
                  lastMove={displayedLastMove}
                  checkedKingSquare={
                    activeView === 'play' && viewPly === history.length ? checkedKingSquare : null
                  }
                  hintFocusSquare={
                    activeView === 'play' && currentHint && revealedHintLevel >= 2 && viewPly === history.length
                      ? currentHint.level2Focus.focusSquare
                      : null
                  }
                  hintThreatSquare={
                    activeView === 'play' && currentHint && revealedHintLevel >= 2 && viewPly === history.length
                      ? currentHint.level2Focus.threatSquare
                      : null
                  }
                  arrows={boardArrows}
                  classificationBadge={
                    currentReviewPly
                      ? {
                          square: currentReviewPly.to,
                          classification: currentReviewPly.classification,
                        }
                      : null
                  }
                  getLegalTargets={getLegalTargets}
                  needsPromotion={needsPromotion}
                  onMove={makePlayerMove}
                />
              </div>

              {renderPlayerBar('bottom')}

              <div className="board-toolbar">
                <button type="button" className="btn btn-sm" onClick={() => startNewGame()}>
                  <PlusCircle size={14} /> New Game
                </button>
                <button type="button" className="btn btn-sm" onClick={toggleFlipBoard}>
                  <RotateCcw size={14} /> Flip Board
                </button>
                {activeView === 'play' && !gameOver && (
                  <>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={undoMove}
                      disabled={history.length === 0}
                    >
                      <Undo2 size={14} /> Undo
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={offerDraw}
                    >
                      <Handshake size={14} /> Offer Draw
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-danger"
                      onClick={resignGame}
                    >
                      <Flag size={14} /> Resign
                    </button>
                  </>
                )}
                {activeView === 'play' && gameOver && savedGames[0] && (
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() => void runPostGameReview(savedGames[0].id)}
                  >
                    <Sparkles size={14} /> Analyze with Z
                  </button>
                )}
              </div>
            </section>

            <aside className="side-column">
              <CoachPanel />
              <MoveHistory
                moves={displayedMoves}
                viewPly={viewPly}
                reviewPlies={activeView === 'review' ? activeReview?.plies : undefined}
                onSelectPly={setViewPly}
                onExportPgn={() =>
                  reviewGame
                    ? void exportGamePgn(reviewGame.id)
                    : void exportCurrentPgn()
                }
                onImportPgn={() => void importPgnAndReview()}
              />
            </aside>
          </div>
        )}

        {activeView === 'learn' && <LearnView />}
        {activeView === 'dashboard' && <DashboardView />}
        {activeView === 'settings' && <SettingsView />}
      </main>

      {/* First-Launch Onboarding Wizard */}
      {showOnboarding && <OnboardingModal />}

      {/* Game Over Modal */}
      {showGameOverModal && termination && (
        <div className="modal-backdrop">
          <div className="modal-card" style={{ maxWidth: 440 }}>
            <div className="modal-header">
              <h2>{termination.message}</h2>
              <p style={{ margin: '4px 0 0', color: 'var(--text-secondary)', fontSize: 13 }}>
                Estimated Elo is now <strong>{profile.estimatedElo}</strong>
                {isPlacementGame && !profile.placementCompleted
                  ? ` · Placement ${profile.placementGames.length}/3 finished`
                  : ''}
              </p>
            </div>
            <div className="modal-body">
              <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 13 }}>
                Let Z inspect every move to show your strengths, spot turning points, and refine your Elo estimate with real Stockfish accuracy data.
              </p>
            </div>
            <div className="modal-footer" style={{ flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-ghost" onClick={dismissGameOverModal}>
                Close
              </button>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    dismissGameOverModal();
                    if (isPlacementGame && !profile.placementCompleted) {
                      startNewGame({ placementIndex: Math.min(3, placementIndex + 1) });
                    } else {
                      startNewGame();
                    }
                  }}
                >
                  {isPlacementGame && !profile.placementCompleted
                    ? `Placement Match ${Math.min(3, placementIndex + 1)}`
                    : 'New Game'}
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => void runPostGameReview(savedGames[0]?.id)}
                >
                  <Sparkles size={14} /> Analyze with Z
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className={`toast ${toast.tone}`}>
          <span style={{ flex: 1 }}>{toast.message}</span>
          <button
            type="button"
            className="btn-ghost"
            style={{ border: 'none', cursor: 'pointer', padding: 2 }}
            onClick={dismissToast}
          >
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  );
}
export default App;
