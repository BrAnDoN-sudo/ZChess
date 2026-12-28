import {
  Award,
  BookOpen,
  Download,
  Lock,
  Play,
  RefreshCw,
  TrendingUp,
  Unlock,
  Upload,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { CHESS_CONCEPTS, mapThemeToConceptId, THEME_LABELS } from '../../tutor/concepts';

function EloChart({ points }: { points: Array<{ elo: number; isPlacement: boolean; result: string; accuracy?: number }> }) {
  if (points.length === 0) {
    return (
      <div style={{ padding: '36px 16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
        Play a game to start plotting your estimated Elo trajectory.
      </div>
    );
  }

  const width = 480;
  const height = 180;
  const pad = 28;
  const values = points.map((p) => p.elo);
  const minVal = Math.min(...values) - 60;
  const maxVal = Math.max(...values) + 60;
  const range = Math.max(100, maxVal - minVal);

  const toX = (i: number) =>
    points.length === 1 ? width / 2 : pad + (i / (points.length - 1)) * (width - pad * 2);
  const toY = (val: number) => height - pad - ((val - minVal) / range) * (height - pad * 2);

  const path = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(p.elo).toFixed(1)}`)
    .join(' ');

  return (
    <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height: 185 }}>
      <line x1={pad} y1={pad} x2={width - pad} y2={pad} stroke="rgba(255,255,255,0.06)" />
      <line x1={pad} y1={height / 2} x2={width - pad} y2={height / 2} stroke="rgba(255,255,255,0.08)" strokeDasharray="4 4" />
      <line x1={pad} y1={height - pad} x2={width - pad} y2={height - pad} stroke="rgba(255,255,255,0.06)" />

      <text x={4} y={pad + 4} fill="#7f786f" fontSize="10">{Math.round(maxVal)}</text>
      <text x={4} y={height - pad + 4} fill="#7f786f" fontSize="10">{Math.round(minVal)}</text>

      {points.length > 1 && (
        <path d={path} fill="none" stroke="#81b64c" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      )}

      {points.map((p, i) => (
        <circle
          key={i}
          cx={toX(i)}
          cy={toY(p.elo)}
          r={5}
          fill={p.isPlacement ? '#facc15' : '#81b64c'}
          stroke="#161512"
          strokeWidth="2"
        >
          <title>
            Game {i + 1}: {p.elo} Elo ({p.result.toUpperCase()}
            {p.accuracy !== undefined ? `, ${p.accuracy.toFixed(0)}% acc` : ''})
          </title>
        </circle>
      ))}
    </svg>
  );
}

function AccuracyChart({ points }: { points: Array<{ accuracy: number; blunders: number }> }) {
  if (points.length === 0) {
    return (
      <div style={{ padding: '36px 16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
        Run “Analyze with Z” after a game to chart your accuracy and blunder trend.
      </div>
    );
  }

  const recent = points.slice(-12);
  const width = 480;
  const height = 180;
  const pad = 28;
  const barGap = 8;
  const barW = Math.max(14, (width - pad * 2 - barGap * (recent.length - 1)) / recent.length);

  return (
    <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height: 185 }}>
      <text x={4} y={pad + 4} fill="#7f786f" fontSize="10">100%</text>
      <text x={8} y={height - pad + 4} fill="#7f786f" fontSize="10">0%</text>
      {recent.map((pt, i) => {
        const x = pad + i * (barW + barGap);
        const barH = (Math.max(5, Math.min(100, pt.accuracy)) / 100) * (height - pad * 2);
        const y = height - pad - barH;
        const fill = pt.accuracy >= 82 ? '#81b64c' : pt.accuracy >= 68 ? '#60a5fa' : '#fb923c';
        return (
          <g key={i}>
            <rect x={x} y={y} width={barW} height={barH} rx="4" fill={fill} opacity="0.88">
              <title>{`Accuracy: ${pt.accuracy.toFixed(0)}%, Blunders: ${pt.blunders}`}</title>
            </rect>
            <text x={x + barW / 2} y={y - 5} textAnchor="middle" fill="#b5aea4" fontSize="9.5">
              {Math.round(pt.accuracy)}%
            </text>
            {pt.blunders > 0 && (
              <text x={x + barW / 2} y={height - 10} textAnchor="middle" fill="#f87171" fontSize="9.5" fontWeight="700">
                {pt.blunders}??
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

export function DashboardView() {
  const {
    profile,
    eloHistory,
    savedGames,
    conceptProgress,
    recurringThemes,
    recalibratePlacement,
    setZStrengthMode,
    openGameReview,
    exportGamePgn,
    importPgnAndReview,
    setSelectedConceptId,
    setActiveView,
  } = useAppStore();

  const reviewedPoints = eloHistory
    .filter((pt) => pt.accuracy !== undefined)
    .map((pt) => ({ accuracy: pt.accuracy!, blunders: pt.blunders ?? 0 }));

  const avgAccuracy =
    reviewedPoints.length > 0
      ? reviewedPoints.reduce((s, p) => s + p.accuracy, 0) / reviewedPoints.length
      : null;

  const masteredCount = Object.values(conceptProgress).filter((c) => c.mastered).length;
  const topThemes = Object.entries(recurringThemes)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);

  return (
    <div className="page-scroll">
      <div className="page-header">
        <div>
          <h1>Growth Dashboard</h1>
          <p>Track your estimated Elo trajectory, accuracy trends, and recurring coaching themes.</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="btn" onClick={() => void importPgnAndReview()}>
            <Upload size={15} /> Import PGN
          </button>
          <button type="button" className="btn" onClick={recalibratePlacement}>
            <RefreshCw size={15} /> Re-Calibrate
          </button>
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <span className="label">Estimated Elo</span>
          <span className="value" style={{ color: 'var(--accent-hover)' }}>{profile.estimatedElo}</span>
          <span className="sub">
            {profile.placementCompleted
              ? `±${Math.round(profile.ratingDeviation)} confidence`
              : `Placement ${profile.placementGames.length}/3 complete`}
          </span>
        </div>

        <div className="stat-card">
          <span className="label">Record vs Z</span>
          <span className="value">
            {profile.wins}W · {profile.draws}D · {profile.losses}L
          </span>
          <span className="sub">{profile.gamesPlayed} total games played</span>
        </div>

        <div className="stat-card">
          <span className="label">Avg Reviewed Accuracy</span>
          <span className="value">{avgAccuracy !== null ? `${avgAccuracy.toFixed(1)}%` : '—'}</span>
          <span className="sub">{reviewedPoints.length} analyzed game{reviewedPoints.length === 1 ? '' : 's'}</span>
        </div>

        <div className="stat-card">
          <span className="label">Concepts Mastered</span>
          <span className="value">
            {masteredCount}/{CHESS_CONCEPTS.length}
          </span>
          <span className="sub">Interactive drills completed</span>
        </div>
      </div>

      {/* Z Strength Control Bar */}
      <div className="panel-card">
        <div className="panel-body" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <strong>Z Playing Strength Mode</strong>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
              {profile.adaptiveMode
                ? `Adaptive mode active: Z targets your Elo ${profile.challengeOffset >= 0 ? `+${profile.challengeOffset}` : profile.challengeOffset} (${Math.max(400, profile.estimatedElo + profile.challengeOffset)} Elo).`
                : `Locked manually at ${profile.lockedElo} Elo.`}
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`btn btn-sm ${profile.adaptiveMode ? 'btn-primary' : ''}`}
              onClick={() => setZStrengthMode({ adaptiveMode: true })}
            >
              <Unlock size={13} /> Adaptive
            </button>
            <button
              type="button"
              className={`btn btn-sm ${!profile.adaptiveMode ? 'btn-primary' : ''}`}
              onClick={() => setZStrengthMode({ adaptiveMode: false, lockedElo: profile.estimatedElo })}
            >
              <Lock size={13} /> Lock Strength
            </button>
            {!profile.adaptiveMode && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input
                  type="range"
                  min={400}
                  max={2400}
                  step={50}
                  value={profile.lockedElo}
                  onChange={(e) => setZStrengthMode({ lockedElo: Number(e.target.value) })}
                />
                <span className="pill">{profile.lockedElo} Elo</span>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="two-col-grid">
        <div className="panel-card">
          <div className="panel-header">
            <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <TrendingUp size={15} color="var(--accent)" /> Estimated Elo Trend
            </span>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Yellow = Placement · Green = Adaptive</span>
          </div>
          <div className="panel-body">
            <EloChart points={eloHistory} />
          </div>
        </div>

        <div className="panel-card">
          <div className="panel-header">
            <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <Award size={15} color="var(--info)" /> Recent Accuracy & Blunders
            </span>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>?? count shown below</span>
          </div>
          <div className="panel-body">
            <AccuracyChart points={reviewedPoints} />
          </div>
        </div>
      </div>

      <div className="two-col-grid">
        <div className="panel-card">
          <div className="panel-header">Recurring Mistake Themes</div>
          <div className="panel-body">
            {topThemes.length === 0 ? (
              <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>
                No mistake themes logged yet. Run a post-game review after playing to spot patterns!
              </div>
            ) : (
              topThemes.map(([theme, count]) => {
                const conceptId = mapThemeToConceptId(theme);
                return (
                  <div
                    key={theme}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      padding: '6px 0',
                      borderBottom: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div>
                      <strong>{THEME_LABELS[theme] ?? theme}</strong>
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                        Seen {count} time{count === 1 ? '' : 's'} in reviewed games
                      </div>
                    </div>
                    {conceptId && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => {
                          setSelectedConceptId(conceptId);
                          setActiveView('learn');
                        }}
                      >
                        <BookOpen size={13} /> Practice
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="panel-card">
          <div className="panel-header">Concepts Progress</div>
          <div className="panel-body" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {CHESS_CONCEPTS.map((c) => {
              const prog = conceptProgress[c.id];
              return (
                <button
                  key={c.id}
                  type="button"
                  className={`pill ${prog?.mastered ? 'green' : prog?.viewed ? 'blue' : ''}`}
                  style={{ cursor: 'pointer', padding: '5px 10px' }}
                  onClick={() => {
                    setSelectedConceptId(c.id);
                    setActiveView('learn');
                  }}
                >
                  {prog?.mastered ? '✓ ' : ''}
                  {c.title}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Game Archive */}
      <div className="panel-card">
        <div className="panel-header">Game Archive ({savedGames.length})</div>
        <div style={{ overflowX: 'auto' }}>
          {savedGames.length === 0 ? (
            <div style={{ padding: 20, textAlign: 'center', color: 'var(--text-muted)' }}>
              Your finished and imported games will appear here.
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Result</th>
                  <th>Color</th>
                  <th>Opponent Elo</th>
                  <th>Moves</th>
                  <th>Accuracy</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {savedGames.map((g) => (
                  <tr key={g.id}>
                    <td>{new Date(g.createdAt).toLocaleDateString()}</td>
                    <td>
                      <span
                        className={`pill ${g.result === 'win' ? 'green' : g.result === 'draw' ? 'amber' : ''}`}
                      >
                        {g.result.toUpperCase()}
                      </span>
                      {g.isPlacement && <span className="pill blue" style={{ marginLeft: 5 }}>Placement</span>}
                    </td>
                    <td>{g.playerColor === 'w' ? 'White' : 'Black'}</td>
                    <td>{g.opponentElo}</td>
                    <td>{Math.ceil(g.moves.length / 2)}</td>
                    <td>
                      {g.estimatedAccuracy !== undefined ? `${g.estimatedAccuracy.toFixed(0)}%` : '—'}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() => openGameReview(g.id)}
                        >
                          <Play size={12} /> {g.review ? 'Open Review' : 'Analyze'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-ghost"
                          onClick={() => void exportGamePgn(g.id)}
                          title="Export PGN"
                        >
                          <Download size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
