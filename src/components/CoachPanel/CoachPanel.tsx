import {
  AlertTriangle,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Eye,
  Lightbulb,
  Lock,
  Sparkles,
  Target,
  Unlock,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useAppStore } from '../../store/useAppStore';
import { getConceptById, THEME_LABELS } from '../../tutor/concepts';
import { CLASSIFICATION_META } from '../../tutor/reviewAnalyzer';

export function CoachPanel() {
  const {
    activeView,
    profile,
    settings,
    recurringThemes,
    isPlacementGame,
    placementIndex,
    zTargetElo,
    zThinking,
    gameOver,
    history,
    viewPly,
    hintLoading,
    currentHint,
    revealedHintLevel,
    toggleLiveHints,
    requestNextHint,
    clearHint,
    setZStrengthMode,
    setActiveView,
    setSelectedConceptId,
    activeReview,
    reviewRunning,
    reviewProgress,
    cancelReview,
    setViewPly,
    pvPreview,
    stepBestLine,
    exitBestLinePreview,
    placementSummaryBanner,
    dismissPlacementBanner,
  } = useAppStore();

  const [showStrengthPopover, setShowStrengthPopover] = useState(false);

  const openConcept = (conceptId: string) => {
    setSelectedConceptId(conceptId);
    setActiveView('learn');
  };

  if (activeView === 'review') {
    const currentPlyReview = activeReview?.plies.find((p) => p.ply === viewPly) ?? null;
    const isPvActive = Boolean(pvPreview?.active && currentPlyReview && pvPreview.ply === currentPlyReview.ply);
    const meta = currentPlyReview ? CLASSIFICATION_META[currentPlyReview.classification] : null;
    const concept = currentPlyReview?.relatedConceptId
      ? getConceptById(currentPlyReview.relatedConceptId)
      : undefined;

    return (
      <div className="panel-card coach-panel">
        <div className="panel-header">
          <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <Sparkles size={15} color="var(--accent)" />
            Z’s Post-Game Review
          </span>
          {activeReview && (
            <span className="pill green">Depth {activeReview.depth}</span>
          )}
        </div>

        <div className="panel-body">
          {reviewRunning && reviewProgress && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '8px 0' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <strong style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className="spinner" /> {reviewProgress.message}
                </strong>
                <button type="button" className="btn btn-sm btn-ghost" onClick={cancelReview}>
                  Cancel
                </button>
              </div>
              <div className="progress-track">
                <div
                  className="progress-fill"
                  style={{
                    width: `${Math.round((reviewProgress.current / Math.max(1, reviewProgress.total)) * 100)}%`,
                  }}
                />
              </div>
              <p style={{ margin: 0, fontSize: 12, color: 'var(--text-muted)' }}>
                Stockfish is scanning each position to classify moves, spot hidden tactics, and highlight your strengths.
              </p>
            </div>
          )}

          {!reviewRunning && !activeReview && (
            <div style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
              Finish a game or import a PGN from the Dashboard to see Z’s move-by-move coaching breakdown.
            </div>
          )}

          {!reviewRunning && activeReview && (
            <>
              <div className="accuracy-grid">
                <div className="accuracy-box">
                  <span>{settings.playerName}</span>
                  <strong style={{ color: 'var(--accent-hover)' }}>
                    {activeReview.playerAccuracy.toFixed(0)}%
                  </strong>
                  <span>{activeReview.playerAcpl} ACPL</span>
                </div>
                <div className="accuracy-box">
                  <span>Z</span>
                  <strong>{activeReview.opponentAccuracy.toFixed(0)}%</strong>
                  <span>{activeReview.opponentAcpl} ACPL</span>
                </div>
              </div>

              <div className="classification-pills">
                {(Object.entries(activeReview.playerCounts) as Array<[keyof typeof activeReview.playerCounts, number]>)
                  .filter(([, count]) => count > 0)
                  .map(([key, count]) => {
                    const cm = CLASSIFICATION_META[key];
                    return (
                      <span
                        key={key}
                        className="pill"
                        style={{ background: cm.bg, color: cm.color, borderColor: 'transparent' }}
                      >
                        {cm.symbol} {count} {cm.label}
                      </span>
                    );
                  })}
              </div>

              {/* Current Ply Explanation */}
              {currentPlyReview && meta ? (
                <div
                  className="hint-card"
                  style={{ borderLeftColor: meta.color }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <span className="hint-level-label" style={{ color: meta.color }}>
                      Move {currentPlyReview.moveNumber}
                      {currentPlyReview.color === 'b' ? '...' : '.'} {currentPlyReview.san} · {meta.symbol} {meta.label}
                    </span>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {currentPlyReview.cpLoss > 0 ? `−${(currentPlyReview.cpLoss / 100).toFixed(1)}` : 'Top choice'}
                    </span>
                  </div>
                  <strong>{currentPlyReview.title}</strong>
                  <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 12.5 }}>
                    {currentPlyReview.explanation}
                  </p>

                  {currentPlyReview.bestLineSan.length > 0 && currentPlyReview.bestMoveUci !== currentPlyReview.uci && (
                    <div className="pv-banner" style={{ marginTop: 4 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <span style={{ fontSize: 11.5, fontWeight: 700, color: '#86efac' }}>
                          Better line: {currentPlyReview.bestLineSan.slice(0, 5).join(' ')}
                        </span>
                        {isPvActive && (
                          <button type="button" className="btn btn-sm btn-ghost" onClick={exitBestLinePreview}>
                            <X size={13} />
                          </button>
                        )}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => stepBestLine(isPvActive ? Math.max(0, pvPreview!.step - 1) : 1)}
                        >
                          <ChevronLeft size={14} /> Prev
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() =>
                            stepBestLine(
                              isPvActive
                                ? Math.min(currentPlyReview.bestLineUci.length, pvPreview!.step + 1)
                                : 1
                            )
                          }
                        >
                          <Eye size={13} /> {isPvActive ? `Step ${pvPreview!.step}/${currentPlyReview.bestLineUci.length}` : 'Preview Line'}
                          <ChevronRight size={14} />
                        </button>
                      </div>
                    </div>
                  )}

                  {concept && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      style={{ alignSelf: 'flex-start', marginTop: 4 }}
                      onClick={() => openConcept(concept.id)}
                    >
                      <BookOpen size={13} /> Learn: {concept.title}
                    </button>
                  )}
                </div>
              ) : (
                <div className="hint-card">
                  <span className="hint-level-label">Z’s Verdict</span>
                  <p style={{ margin: 0, fontSize: 12.5 }}>{activeReview.coachVerdict}</p>
                  <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--accent-hover)' }}>
                    {activeReview.nextFocusGoal}
                  </p>
                </div>
              )}

              {/* Turning Points */}
              {activeReview.turningPointPlies.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  <span className="hint-level-label">Key Turning Points</span>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                    {activeReview.turningPointPlies.map((ply) => {
                      const p = activeReview.plies.find((item) => item.ply === ply);
                      if (!p) return null;
                      const cm = CLASSIFICATION_META[p.classification];
                      return (
                        <button
                          key={ply}
                          type="button"
                          className={`btn btn-sm ${viewPly === ply ? 'btn-primary' : ''}`}
                          onClick={() => setViewPly(ply)}
                        >
                          <span style={{ color: viewPly === ply ? '#111' : cm.color }}>{cm.symbol}</span>
                          {p.moveNumber}
                          {p.color === 'b' ? '...' : '.'}
                          {p.san}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* What You Did Well */}
              {activeReview.strengths.length > 0 && (
                <div className="strength-card">
                  <span className="hint-level-label" style={{ color: 'var(--accent-hover)' }}>
                    What You Did Well
                  </span>
                  {activeReview.strengths.map((s) => (
                    <button
                      key={s.ply}
                      type="button"
                      className="btn-ghost"
                      style={{
                        border: 'none',
                        padding: '3px 4px',
                        textAlign: 'left',
                        cursor: 'pointer',
                        borderRadius: 5,
                      }}
                      onClick={() => setViewPly(s.ply)}
                    >
                      <strong style={{ fontSize: 12.5, color: 'var(--text-primary)' }}>
                        {Math.ceil(s.ply / 2)}. {s.san}
                      </strong>
                      <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>{s.title}</div>
                    </button>
                  ))}
                </div>
              )}

              {/* Coach summary goal */}
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', borderTop: '1px solid var(--border-subtle)', paddingTop: 8 }}>
                <strong>Z’s Takeaway:</strong> {activeReview.coachVerdict}{' '}
                <span style={{ color: 'var(--accent-hover)' }}>{activeReview.nextFocusGoal}</span>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  // Play Mode Coaching Panel
  const hintConcept = currentHint?.conceptId ? getConceptById(currentHint.conceptId) : undefined;
  const topRecurring = Object.entries(recurringThemes)
    .sort((a, b) => b[1] - a[1])[0]?.[0];
  const tipConcept = hintConcept ?? (topRecurring ? getConceptById(topRecurring === 'hanging-piece' ? 'hanging-pieces' : topRecurring) : undefined);

  return (
    <div className="panel-card coach-panel">
      <div className="panel-header">
        <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <Lightbulb size={15} color="var(--accent)" />
          Coach Z
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Live Hints</span>
          <button
            type="button"
            className={`toggle-switch ${settings.liveHintsEnabled ? 'on' : ''}`}
            onClick={toggleLiveHints}
            aria-label="Toggle live coaching hints"
          >
            <span className="toggle-thumb" />
          </button>
        </div>
      </div>

      <div className="panel-body">
        {placementSummaryBanner && (
          <div className="concept-mini-card" style={{ borderColor: 'rgba(129,182,76,0.45)', background: 'var(--accent-soft)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 }}>
              <strong style={{ fontSize: 12.5, color: 'var(--accent-hover)' }}>Calibration Update</strong>
              <button type="button" className="btn-ghost" style={{ border: 'none', cursor: 'pointer', padding: 0 }} onClick={dismissPlacementBanner}>
                <X size={14} />
              </button>
            </div>
            <p style={{ margin: 0, fontSize: 12 }}>{placementSummaryBanner}</p>
          </div>
        )}

        {isPlacementGame && (
          <div className="concept-mini-card" style={{ background: 'rgba(250,204,21,0.1)', borderColor: 'rgba(250,204,21,0.35)' }}>
            <strong style={{ fontSize: 12.5, color: '#fde047', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Target size={14} /> Placement Match {placementIndex} of 3
            </strong>
            <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              Z is measuring your play to calibrate your starting Elo. Play normally — relaxed pace!
            </span>
          </div>
        )}

        {/* Z Strength Badge + Inline Override */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'var(--bg-card)',
            padding: '8px 10px',
            borderRadius: 'var(--radius-sm)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.2 }}>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Z Playing Strength</span>
            <strong style={{ fontSize: 13 }}>
              {zTargetElo} Elo · {profile.adaptiveMode ? 'Adaptive' : 'Locked'}
            </strong>
          </div>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setShowStrengthPopover((s) => !s)}
          >
            {profile.adaptiveMode ? <Unlock size={13} /> : <Lock size={13} />} Adjust
          </button>
        </div>

        {showStrengthPopover && (
          <div className="hint-card" style={{ borderLeftColor: 'var(--accent)', gap: 8 }}>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className={`btn btn-sm ${profile.adaptiveMode ? 'btn-primary' : ''}`}
                style={{ flex: 1 }}
                onClick={() => setZStrengthMode({ adaptiveMode: true })}
              >
                Adaptive
              </button>
              <button
                type="button"
                className={`btn btn-sm ${!profile.adaptiveMode ? 'btn-primary' : ''}`}
                style={{ flex: 1 }}
                onClick={() => setZStrengthMode({ adaptiveMode: false, lockedElo: zTargetElo })}
              >
                Locked
              </button>
            </div>
            {profile.adaptiveMode ? (
              <div className="form-field">
                <label>Challenge Offset vs Your Elo ({profile.challengeOffset >= 0 ? `+${profile.challengeOffset}` : profile.challengeOffset})</label>
                <input
                  type="range"
                  min={-200}
                  max={300}
                  step={25}
                  value={profile.challengeOffset}
                  onChange={(e) => setZStrengthMode({ challengeOffset: Number(e.target.value) })}
                />
              </div>
            ) : (
              <div className="form-field">
                <label>Locked Z Elo ({profile.lockedElo})</label>
                <input
                  type="range"
                  min={400}
                  max={2400}
                  step={50}
                  value={profile.lockedElo}
                  onChange={(e) => setZStrengthMode({ lockedElo: Number(e.target.value) })}
                />
              </div>
            )}
          </div>
        )}

        {/* Progressive Live Hint Controls */}
        {settings.liveHintsEnabled ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="btn btn-primary"
                style={{ flex: 1 }}
                disabled={hintLoading || zThinking || gameOver || revealedHintLevel === 3}
                onClick={() => void requestNextHint()}
              >
                {hintLoading ? (
                  <>
                    <span className="spinner" /> Thinking...
                  </>
                ) : revealedHintLevel === 0 ? (
                  <>
                    <Lightbulb size={14} /> 1. Get Nudge
                  </>
                ) : revealedHintLevel === 1 ? (
                  <>
                    <Target size={14} /> 2. Highlight Piece
                  </>
                ) : revealedHintLevel === 2 ? (
                  <>
                    <Eye size={14} /> 3. Show Move
                  </>
                ) : (
                  'Full Hint Shown'
                )}
              </button>
              {currentHint && (
                <button type="button" className="btn btn-icon" onClick={clearHint} title="Hide hint">
                  <X size={14} />
                </button>
              )}
            </div>

            {currentHint && revealedHintLevel >= 1 && (
              <div className="hint-card">
                <span className="hint-level-label">Level 1 · Idea / Nudge</span>
                <span>{currentHint.level1Nudge}</span>
              </div>
            )}

            {currentHint && revealedHintLevel >= 2 && (
              <div className="hint-card level-2">
                <span className="hint-level-label" style={{ color: 'var(--warning)' }}>
                  Level 2 · Focus & Threat
                </span>
                <span>{currentHint.level2Focus.message}</span>
              </div>
            )}

            {currentHint && revealedHintLevel >= 3 && (
              <div className="hint-card level-3">
                <span className="hint-level-label" style={{ color: 'var(--accent-hover)' }}>
                  Level 3 · Recommended Move ({currentHint.level3Move.evalLabel})
                </span>
                <strong>Play {currentHint.level3Move.san}</strong>
                <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                  {currentHint.level3Move.explanation}
                </span>
              </div>
            )}
          </div>
        ) : (
          <div style={{ fontSize: 12.5, color: 'var(--text-muted)', padding: '6px 2px' }}>
            Live hints are paused for focused play. Flip the switch above anytime to ask Z for a progressive nudge.
          </div>
        )}

        {/* Contextual Concept Callout */}
        {tipConcept ? (
          <div className="concept-mini-card" style={{ marginTop: 'auto' }}>
            <span className="hint-level-label" style={{ color: '#93c5fd', display: 'flex', alignItems: 'center', gap: 5 }}>
              <BookOpen size={12} /> Chess Idea
            </span>
            <strong style={{ fontSize: 13 }}>{tipConcept.title}</strong>
            <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{tipConcept.ruleOfThumb}</span>
            <button
              type="button"
              className="btn btn-sm"
              style={{ alignSelf: 'flex-start' }}
              onClick={() => openConcept(tipConcept.id)}
            >
              Open in Learn with Z
            </button>
          </div>
        ) : topRecurring ? (
          <div className="concept-mini-card" style={{ marginTop: 'auto' }}>
            <span className="hint-level-label" style={{ color: '#93c5fd', display: 'flex', alignItems: 'center', gap: 5 }}>
              <AlertTriangle size={12} /> Focus Theme
            </span>
            <span style={{ fontSize: 12 }}>{THEME_LABELS[topRecurring] ?? topRecurring}</span>
          </div>
        ) : (
          <div className="concept-mini-card" style={{ marginTop: 'auto' }}>
            <span className="hint-level-label" style={{ color: '#93c5fd' }}>Opening Checklist</span>
            <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              {history.length < 16
                ? '1. Fight for the center  2. Develop knights & bishops  3. Castle early to keep your king safe.'
                : 'Before every move, scan checks, captures, threats, and any loose undefended pieces.'}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
