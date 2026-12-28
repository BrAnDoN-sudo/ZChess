import { Cpu, RefreshCw, RotateCcw, Trash2 } from 'lucide-react';
import type { BoardTheme, TimeControlPreset } from '../../engine/types';
import { TIME_CONTROLS, useAppStore } from '../../store/useAppStore';

const BOARD_THEMES: Array<{ id: BoardTheme; name: string; light: string; dark: string }> = [
  { id: 'classic-green', name: 'Classic Green', light: '#ebecd0', dark: '#739552' },
  { id: 'walnut', name: 'Walnut Wood', light: '#e8d8c2', dark: '#8c6244' },
  { id: 'lichess-brown', name: 'Lichess Brown', light: '#f0d9b5', dark: '#b58863' },
  { id: 'slate-blue', name: 'Slate Blue', light: '#dee3e6', dark: '#6f889e' },
];

export function SettingsView() {
  const {
    settings,
    profile,
    engineStatus,
    updateSettings,
    setZStrengthMode,
    retryEngine,
    recalibratePlacement,
    resetAllProgress,
  } = useAppStore();

  return (
    <div className="page-scroll" style={{ maxWidth: 860 }}>
      <div className="page-header">
        <div>
          <h1>Settings</h1>
          <p>Customize board aesthetics, coaching defaults, pacing, and engine strength.</p>
        </div>
      </div>

      {/* Board & Audio */}
      <div className="panel-card">
        <div className="panel-header">Board & Experience</div>
        <div className="panel-body">
          <div className="form-field">
            <label>Board Theme</label>
            <div className="option-grid">
              {BOARD_THEMES.map((theme) => (
                <button
                  key={theme.id}
                  type="button"
                  className={`option-card ${settings.boardTheme === theme.id ? 'selected' : ''}`}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}
                  onClick={() => updateSettings({ boardTheme: theme.id })}
                >
                  <div className="theme-swatch">
                    <div style={{ background: theme.light }} />
                    <div style={{ background: theme.dark }} />
                    <div style={{ background: theme.dark }} />
                    <div style={{ background: theme.light }} />
                  </div>
                  <strong>{theme.name}</strong>
                </button>
              ))}
            </div>
          </div>

          <div className="settings-row">
            <div>
              <strong>Player Name</strong>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Shown on the player bar and PGN exports.</div>
            </div>
            <input
              className="text-input"
              style={{ width: 200 }}
              value={settings.playerName}
              onChange={(e) => updateSettings({ playerName: e.target.value })}
            />
          </div>

          <div className="settings-row">
            <div>
              <strong>Default Time Control</strong>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Applies to newly started games.</div>
            </div>
            <select
              className="select-input"
              value={settings.timeControl}
              onChange={(e) => updateSettings({ timeControl: e.target.value as TimeControlPreset })}
            >
              {(Object.keys(TIME_CONTROLS) as TimeControlPreset[]).map((key) => (
                <option key={key} value={key}>{TIME_CONTROLS[key].label}</option>
              ))}
            </select>
          </div>

          <div className="settings-row">
            <div>
              <strong>Show Evaluation Bar</strong>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Optional Stockfish eval bar next to the board.</div>
            </div>
            <button
              type="button"
              className={`toggle-switch ${settings.showEvalBar ? 'on' : ''}`}
              onClick={() => updateSettings({ showEvalBar: !settings.showEvalBar })}
            >
              <span className="toggle-thumb" />
            </button>
          </div>

          <div className="settings-row">
            <div>
              <strong>Sound Effects</strong>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Subtle offline move, capture, check, and castling audio.</div>
            </div>
            <button
              type="button"
              className={`toggle-switch ${settings.soundEnabled ? 'on' : ''}`}
              onClick={() => updateSettings({ soundEnabled: !settings.soundEnabled })}
            >
              <span className="toggle-thumb" />
            </button>
          </div>

          <div className="settings-row">
            <div>
              <strong>Live Coaching Hints</strong>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Show the progressive hint button in Coach Z’s panel.</div>
            </div>
            <button
              type="button"
              className={`toggle-switch ${settings.liveHintsEnabled ? 'on' : ''}`}
              onClick={() => updateSettings({ liveHintsEnabled: !settings.liveHintsEnabled })}
            >
              <span className="toggle-thumb" />
            </button>
          </div>
        </div>
      </div>

      {/* Engine & Coaching */}
      <div className="panel-card">
        <div className="panel-header">Stockfish Engine & Z Calibration</div>
        <div className="panel-body">
          <div className="settings-row">
            <div>
              <strong style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Cpu size={14} /> Engine Status
              </strong>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                {engineStatus.engineName ?? 'Stockfish'} — {engineStatus.message ?? engineStatus.state}
              </div>
            </div>
            <button type="button" className="btn btn-sm" onClick={() => void retryEngine()}>
              <RefreshCw size={13} /> Restart Engine
            </button>
          </div>

          <div className="settings-row">
            <div>
              <strong>Post-Game Review Depth</strong>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Higher depth gives sharper analysis but takes slightly longer.</div>
            </div>
            <select
              className="select-input"
              value={settings.analysisDepth}
              onChange={(e) => updateSettings({ analysisDepth: Number(e.target.value) as 10 | 12 | 15 })}
            >
              <option value={10}>Fast (Depth 10)</option>
              <option value={12}>Standard (Depth 12)</option>
              <option value={15}>Deep (Depth 15)</option>
            </select>
          </div>

          <div className="settings-row">
            <div>
              <strong>Z Adaptive Difficulty</strong>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                Automatically track your Elo over time, or lock Z to a fixed rating.
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className={`btn btn-sm ${profile.adaptiveMode ? 'btn-primary' : ''}`}
                onClick={() => setZStrengthMode({ adaptiveMode: true })}
              >
                Adaptive
              </button>
              <button
                type="button"
                className={`btn btn-sm ${!profile.adaptiveMode ? 'btn-primary' : ''}`}
                onClick={() => setZStrengthMode({ adaptiveMode: false })}
              >
                Locked ({profile.lockedElo})
              </button>
            </div>
          </div>

          <div className="settings-row">
            <div>
              <strong>Re-Run 3-Game Placement</strong>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                Keep your saved games and re-calibrate your starting rating with Z.
              </div>
            </div>
            <button type="button" className="btn btn-sm" onClick={recalibratePlacement}>
              <RotateCcw size={13} /> Re-Calibrate
            </button>
          </div>

          <div className="settings-row">
            <div>
              <strong style={{ color: '#fca5a5' }}>Reset All Local Data</strong>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                Clears your Elo history, saved games, and onboarding state.
              </div>
            </div>
            <button
              type="button"
              className="btn btn-sm btn-danger"
              onClick={() => {
                if (window.confirm('Reset all Z Chess local progress, games, and Elo history?')) {
                  resetAllProgress();
                }
              }}
            >
              <Trash2 size={13} /> Reset Data
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
