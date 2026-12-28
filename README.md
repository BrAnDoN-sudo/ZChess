# Z Chess

A modern Windows desktop chess training application inspired by Chess.com and Lichess. Play against **Z** — an adaptive AI rival and coach powered by a bundled **Stockfish** UCI binary — with live progressive coaching hints, deep post-game reviews, interactive concept drills, and a local growth dashboard.

---

## Key Features

- **Adaptive AI Rival & Tutor ("Z")**
  - **3-Game Placement Flow**: Dynamically adjusts opponent strength across 3 placement matches, estimating your Elo from game outcomes, ACPL, blunder/mistake rates, tactical accuracy, and endgame accuracy (skip or re-calibrate anytime).
  - **Continuous Adaptive Scaling**: Updates your estimated Elo and rating deviation after every game. Below 1320 Elo, Z blends Stockfish `Skill Level` + MultiPV human-like move selection; at 1320+ Elo, Z uses Stockfish’s native `UCI_LimitStrength` + `UCI_Elo`. You can manually lock or offset Z’s playing strength anytime.
- **First-Class Teaching Tools**
  - **Toggleable Progressive Live Hints**: Turn on/off cleanly during play. Reveal hints step-by-step without spoiling the answer:
    1. **Idea / Nudge** (strategic or tactical clue)
    2. **Focus Piece / Threat** (board highlight on piece & hanging threat)
    3. **Recommended Move** (arrow on the board, SAN continuation, & explanation)
  - **In-Depth Post-Game Review**: Evaluates every position with Stockfish (MultiPV 2), classifies moves (`Brilliant !!`, `Great !`, `Best ★`, `Good ✓`, `Book`, `Inaccuracy ?!`, `Mistake ?`, `Blunder ??`), explains *why* errors happened, highlights **What You Did Well**, links mistakes to lessons, and lets you **step through the better candidate line directly on the board**.
  - **Learn with Z**: 14 chess concepts across Opening, Tactics, Strategy, and Endgame — each with Z’s rule of thumb, annotated board example, and an interactive **Try It Yourself** drill.
- **Chess.com / Lichess-Inspired Desktop UI**
  - Responsive board with drag-and-drop and click-to-move, legal-move indicators, last-move highlights, check glow, promotion picker, coordinate labels, board flip, 4 board themes, offline Web Audio API sound effects, optional evaluation bar, captured pieces + material lead, optional clocks, and clickable PGN move history (with keyboard `←`/`→`/`Home`/`End` navigation).
- **Local Privacy-First Storage**
  - Profile, Elo trajectory, saved games, coaching progress, and settings are saved locally as atomic JSON (`%APPDATA%\Z Chess\z-chess-data.json`), with native Windows PGN Import/Export dialogs.

---

## Architecture

Z Chess uses **Electron + React 18 + TypeScript + Vite**, chosen for clean Windows packaging with zero Rust/C++ compiler prerequisites while spawning the bundled native Windows `stockfish.exe` binary directly over UCI.

```text
z-chess/
├── electron/                    # Native Windows backend (Electron main process)
│   ├── main.ts                  # Window lifecycle, single-instance lock, IPC handlers
│   ├── preload.ts               # Sandboxed contextBridge API (window.zChess)
│   ├── stockfish.ts             # Bundled Stockfish UCI process manager & cancellation
│   ├── storage.ts               # Atomic JSON persistence & native PGN file dialogs
│   └── bin/stockfish/           # Bundled stockfish.exe (downloaded via setup:stockfish)
├── scripts/
│   └── fetch-stockfish.mjs      # Auto-downloads & verifies official Windows Stockfish
├── src/
│   ├── assets/                  # Inline Staunton piece SVGs & Web Audio sound synth
│   ├── components/
│   │   ├── Board/               # ChessBoard, EvalBar, PlayerBar
│   │   ├── CoachPanel/          # Live progressive hints & post-game review panel
│   │   ├── MoveHistory/         # Clickable SAN notation & PGN import/export bar
│   │   ├── Onboarding/          # 3-step setup & automatic Stockfish check wizard
│   │   ├── Dashboard/           # Elo trend, accuracy/blunder charts, themes, archive
│   │   ├── Learn/               # Learn with Z concept library & interactive drills
│   │   └── Settings/            # Board themes, audio, clocks, engine & calibration
│   ├── engine/
│   │   ├── types.ts             # Shared TypeScript interfaces
│   │   ├── gameManager.ts       # chess.js wrapper (rules, draws, promotions, PGN/FEN)
│   │   ├── uciParser.ts         # Pure UCI stdout parser & MultiPV collector
│   │   ├── uciClient.ts         # Renderer wrapper over IPC engine bridge
│   │   └── ratingEstimator.ts   # Placement calibration, ACPL Elo mapping & Z scaling
│   ├── tutor/
│   │   ├── boardFeatures.ts     # Attack/defense maps, forks, pins, skewers, hanging pieces
│   │   ├── concepts.ts          # 14 curated chess principles & legal interactive drills
│   │   ├── hintGenerator.ts     # Progressive 3-level live hint generator
│   │   └── reviewAnalyzer.ts    # Post-game move classifier & coaching narrative engine
│   ├── store/
│   │   └── useAppStore.ts       # Zustand app state & persistence orchestration
│   ├── styles/index.css         # Dark slate theme & 4 board color palettes
│   ├── App.tsx                  # Main layout shell
│   └── main.tsx                 # React entry point
└── tests/                       # Vitest unit tests
    ├── uciParser.test.ts
    ├── ratingEstimator.test.ts
    ├── gameManager.test.ts
    └── tutor.test.ts
```

---

## Prerequisites

- **Windows 10/11 (x64)**
- **Node.js LTS** (`winget install --id OpenJS.NodeJS.LTS -e`) — no Rust or Visual Studio Build Tools needed.

> **PowerShell Tip:** If Windows blocks `npm.ps1` due to execution policy, use `npm.cmd` instead of `npm` (e.g., `npm.cmd install`, `npm.cmd run dev`).

---

## Setup & Local Development

```powershell
# 1. Install dependencies
npm install

# 2. Download and verify the bundled Windows Stockfish UCI binary
npm run setup:stockfish

# 3. Run unit tests
npm test

# 4. Type-check frontend and Electron main process
npm run typecheck

# 5. Launch Z Chess in development mode
npm run dev
```

---

## Packaging for Windows

```powershell
# Build unpacked Windows executable folder (release/win-unpacked/Z Chess.exe)
npm run pack:win

# Build Windows NSIS installer + portable .exe in release/
npm run dist:win
```

`electron-builder.yml` automatically bundles `electron/bin/stockfish/stockfish.exe` into `resources/stockfish/stockfish.exe` inside the packaged app so end users require zero manual setup or PATH edits.

---

## Troubleshooting

- **Missing `stockfish.exe`**: Run `npm run setup:stockfish -- --force` to re-download and verify the official Windows x86-64 Stockfish binary against your CPU.
- **Engine stopped / crashed**: Z Chess auto-restarts Stockfish up to 3 times and shows a non-blocking **Retry Engine** banner if recovery fails. You can also restart it manually from **Settings → Stockfish Engine**.
- **Resetting local data**: Go to **Settings → Reset All Local Data** or delete `%APPDATA%\Z Chess\z-chess-data.json`.
