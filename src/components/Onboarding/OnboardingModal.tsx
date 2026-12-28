import { CheckCircle2, Cpu, RefreshCw, Sparkles, Target, AlertCircle } from 'lucide-react';
import { useState } from 'react';
import { getSeedEloForExperience } from '../../engine/ratingEstimator';
import type { ExperienceTier, TimeControlPreset } from '../../engine/types';
import { TIME_CONTROLS, useAppStore } from '../../store/useAppStore';

const TIERS: Array<{ id: ExperienceTier; label: string; desc: string }> = [
  { id: 'beginner', label: 'New to Chess', desc: 'Learning piece safety & tactics (~600 Elo)' },
  { id: 'casual', label: 'Casual Player', desc: 'Knows openings & basic patterns (~950 Elo)' },
  { id: 'intermediate', label: 'Club Learner', desc: 'Plays regularly, spots tactics (~1350 Elo)' },
  { id: 'advanced', label: 'Experienced', desc: 'Solid fundamentals & strategy (~1700 Elo)' },
];

export function OnboardingModal() {
  const {
    engineStatus,
    settings,
    retryEngine,
    completeOnboardingWithPlacement,
    skipPlacement,
  } = useAppStore();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [playerName, setPlayerName] = useState(settings.playerName || 'Player');
  const [experienceTier, setExperienceTier] = useState<ExperienceTier>(settings.experienceTier);
  const [preferredColor, setPreferredColor] = useState<'w' | 'b' | 'random'>(settings.preferredColor);
  const [timeControl, setTimeControl] = useState<TimeControlPreset>(settings.timeControl);
  const [liveHintsEnabled, setLiveHintsEnabled] = useState<boolean>(settings.liveHintsEnabled);

  const isEngineReady = engineStatus.state === 'ready' || engineStatus.state === 'searching';
  const seedElo = getSeedEloForExperience(experienceTier);

  return (
    <div className="modal-backdrop">
      <div className="modal-card">
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
            <div className="brand-mark" style={{ width: 28, height: 28, fontSize: 15 }}>Z</div>
            <h2>Welcome to Z Chess</h2>
          </div>
          <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 13 }}>
            Step {step} of 3 — {step === 1 ? 'Automatic Engine Check' : step === 2 ? 'Personalize Your Training' : 'Meet Your Rival & Tutor'}
          </p>
        </div>

        <div className="modal-body">
          {step === 1 && (
            <>
              <p style={{ margin: 0, color: 'var(--text-secondary)' }}>
                Z Chess bundles Stockfish right inside the app — no PATH edits or manual setup required. Checking your engine now:
              </p>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: '14px 16px',
                  background: 'var(--bg-card)',
                  borderRadius: 'var(--radius-md)',
                  border: `1px solid ${
                    isEngineReady
                      ? 'rgba(129, 182, 76, 0.5)'
                      : engineStatus.state === 'error'
                        ? 'rgba(248, 113, 113, 0.5)'
                        : 'var(--border-subtle)'
                  }`,
                }}
              >
                {isEngineReady ? (
                  <CheckCircle2 size={24} color="var(--accent)" />
                ) : engineStatus.state === 'error' ? (
                  <AlertCircle size={24} color="var(--danger)" />
                ) : (
                  <span className="spinner" style={{ width: 20, height: 20 }} />
                )}
                <div style={{ flex: 1 }}>
                  <strong style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Cpu size={14} />
                    {engineStatus.engineName ?? 'Stockfish Engine'}
                  </strong>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    {isEngineReady
                      ? engineStatus.isFallback
                        ? 'Browser preview fallback active.'
                        : 'Bundled UCI binary verified (uciok / readyok).'
                      : engineStatus.message ?? 'Initializing...'}
                  </div>
                </div>
                {engineStatus.state === 'error' && (
                  <button type="button" className="btn btn-sm" onClick={() => void retryEngine()}>
                    <RefreshCw size={13} /> Retry
                  </button>
                )}
              </div>

              <p style={{ margin: 0, fontSize: 12, color: 'var(--text-muted)' }}>
                Everything runs locally and offline on Windows. Your games, Elo history, and coaching progress stay saved on your machine.
              </p>
            </>
          )}

          {step === 2 && (
            <>
              <div className="form-field">
                <label>Your Name</label>
                <input
                  className="text-input"
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  placeholder="Enter your name"
                />
              </div>

              <div className="form-field">
                <label>Current Chess Comfort Level (Starting Anchor)</label>
                <div className="option-grid">
                  {TIERS.map((tier) => (
                    <button
                      key={tier.id}
                      type="button"
                      className={`option-card ${experienceTier === tier.id ? 'selected' : ''}`}
                      onClick={() => setExperienceTier(tier.id)}
                    >
                      <strong style={{ fontSize: 13 }}>{tier.label}</strong>
                      <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>{tier.desc}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="option-grid">
                <div className="form-field">
                  <label>Preferred Color</label>
                  <select
                    className="select-input"
                    value={preferredColor}
                    onChange={(e) => setPreferredColor(e.target.value as 'w' | 'b' | 'random')}
                  >
                    <option value="w">White</option>
                    <option value="b">Black</option>
                    <option value="random">Random</option>
                  </select>
                </div>

                <div className="form-field">
                  <label>Game Pacing</label>
                  <select
                    className="select-input"
                    value={timeControl}
                    onChange={(e) => setTimeControl(e.target.value as TimeControlPreset)}
                  >
                    {(Object.keys(TIME_CONTROLS) as TimeControlPreset[]).map((key) => (
                      <option key={key} value={key}>
                        {TIME_CONTROLS[key].label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '10px 12px',
                  background: 'var(--bg-card)',
                  borderRadius: 'var(--radius-sm)',
                }}
              >
                <div>
                  <strong style={{ fontSize: 13 }}>Enable Live Coaching Hints</strong>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    Progressive hints: nudge → highlight piece/threat → show move
                  </div>
                </div>
                <button
                  type="button"
                  className={`toggle-switch ${liveHintsEnabled ? 'on' : ''}`}
                  onClick={() => setLiveHintsEnabled((v) => !v)}
                >
                  <span className="toggle-thumb" />
                </button>
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="hint-card" style={{ borderLeftColor: 'var(--accent)' }}>
                  <strong style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Target size={15} color="var(--accent)" /> 3-Game Adaptive Placement
                  </strong>
                  <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                    Z starts around <strong>{seedElo} Elo</strong> and evaluates your results, move accuracy (ACPL), tactics, and endgame conversion across 3 relaxed games to find your sweet-spot challenge level.
                  </span>
                </div>

                <div className="hint-card">
                  <strong style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Sparkles size={15} color="var(--info)" /> Learn Every Game
                  </strong>
                  <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                    After every match, Z walks through your best decisions and turning points, explains <em>why</em> errors happened, and links recurring themes to interactive lessons.
                  </span>
                </div>
              </div>

              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                You can skip placement, lock Z’s playing strength, or re-calibrate anytime in Settings or the Dashboard.
              </div>
            </>
          )}
        </div>

        <div className="modal-footer">
          {step === 1 ? (
            <>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {isEngineReady ? 'Ready to roll!' : 'You can continue while checking.'}
              </span>
              <button type="button" className="btn btn-primary" onClick={() => setStep(2)}>
                Continue
              </button>
            </>
          ) : step === 2 ? (
            <>
              <button type="button" className="btn btn-ghost" onClick={() => setStep(1)}>
                Back
              </button>
              <button type="button" className="btn btn-primary" onClick={() => setStep(3)}>
                Next
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() =>
                  skipPlacement(seedElo, {
                    playerName: playerName.trim() || 'Player',
                    experienceTier,
                    preferredColor,
                    timeControl,
                    liveHintsEnabled,
                  })
                }
              >
                Skip & Start at {seedElo} Elo
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() =>
                  completeOnboardingWithPlacement({
                    playerName,
                    experienceTier,
                    preferredColor,
                    timeControl,
                    liveHintsEnabled,
                  })
                }
              >
                Start Placement Match 1
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
