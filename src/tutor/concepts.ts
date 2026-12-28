import type { ChessConcept } from '../engine/types';

export const CHESS_CONCEPTS: ChessConcept[] = [
  {
    id: 'center-control',
    title: 'Control the Center',
    category: 'Opening',
    difficulty: 'Beginner',
    summary: 'Fight for e4, d4, e5, and d5 early so your pieces enjoy maximum space and mobility.',
    ruleOfThumb: 'Put a pawn in the center on move 1 or 2, and back it up with your knights and bishops.',
    explanation: [
      'The four central squares (d4, e4, d5, e5) act like the high ground of the chessboard. A knight on the center controls 8 squares, while a knight on the edge controls only 2 to 4.',
      'When your opponent plays slowly on the flank, claim the full center immediately with both central pawns so you can mobilize freely behind them.',
    ],
    keyTakeaways: [
      'Central pawns restrict enemy knights and open diagonals for your bishops.',
      'Avoid moving the same flank pawn repeatedly while the center is open.',
    ],
    exampleFen: 'rnbqkbnr/pppppp1p/6p1/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
    exampleHighlights: ['d4', 'e4', 'd5', 'e5'],
    exampleArrows: [{ from: 'd2', to: 'd4', color: '#4ade80' }],
    drill: {
      prompt: 'Black played passively with 1...g6. Claim the center decisively!',
      fen: 'rnbqkbnr/pppppp1p/6p1/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
      playerColor: 'w',
      acceptedMovesUci: ['d2d4'],
      hint: 'Push your other central pawn two squares forward.',
      successExplanation: 'Spot on! Playing 2. d4 claims a commanding two-pawn center and opens lines for both bishops.',
    },
  },
  {
    id: 'piece-development',
    title: 'Rapid Piece Development',
    category: 'Opening',
    difficulty: 'Beginner',
    summary: 'Bring your knights and bishops off the back rank before launching attacks.',
    ruleOfThumb: 'Develop every minor piece once before moving the same piece twice.',
    explanation: [
      'In the opening, time (tempo) is crucial. A lone queen or knight attack usually fails when the rest of your army is still sleeping on the back rank.',
      'Knights generally thrive toward the center (c3/f3 or c6/f6), and bishops aim at active central diagonals like c4, b5, c5, or b4.',
    ],
    keyTakeaways: [
      'Develop knights before or alongside bishops so your queen stays safe.',
      'Prepare to castle by clearing the squares between your king and rook.',
    ],
    exampleFen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',
    exampleHighlights: ['f1', 'b1'],
    exampleArrows: [
      { from: 'f1', to: 'c4', color: '#4ade80' },
      { from: 'f1', to: 'b5', color: '#60a5fa' },
    ],
    drill: {
      prompt: 'Continue developing! Bring another minor piece into the game targeting the center.',
      fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',
      playerColor: 'w',
      acceptedMovesUci: ['f1c4', 'f1b5', 'b1c3'],
      hint: 'Look at your undeveloped bishop on f1 or knight on b1.',
      successExplanation: 'Great opening discipline! Bringing a new piece into play prepares castling and increases central pressure.',
    },
  },
  {
    id: 'king-safety',
    title: 'King Safety & Castling',
    category: 'Opening',
    difficulty: 'Beginner',
    summary: 'Castle early to tuck your king behind pawns and connect your rooks.',
    ruleOfThumb: 'Aim to castle within your first 6–8 moves unless there is a concrete reason not to.',
    explanation: [
      'An uncastled king stuck in the center becomes a magnet for checks, pins, and sacrifices as soon as central files open up.',
      'Castling solves two problems in a single move: your king moves behind a sturdy pawn shield, and your rook jumps actively toward the center.',
    ],
    keyTakeaways: [
      'Do not push the pawns directly in front of your castled king without a strong purpose.',
      'Before chasing a pawn in the opening, ask whether your king is safe.',
    ],
    exampleFen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4',
    exampleHighlights: ['e1', 'g1', 'h1'],
    exampleArrows: [{ from: 'e1', to: 'g1', color: '#4ade80' }],
    drill: {
      prompt: 'Both minor pieces on the kingside are developed. Secure your king now!',
      fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4',
      playerColor: 'w',
      acceptedMovesUci: ['e1g1'],
      hint: 'You can move your king two squares toward the kingside rook.',
      successExplanation: 'Excellent! Castling tucks the king safely behind f2-g2-h2 and brings your rook into the center.',
    },
  },
  {
    id: 'hanging-pieces',
    title: 'Spotting Hanging Pieces',
    category: 'Tactics',
    difficulty: 'Beginner',
    summary: 'Train your eyes to spot undefended pieces — both your opponent’s and your own.',
    ruleOfThumb: 'Before every move, run a quick blunder check: checks, captures, threats, and loose pieces.',
    explanation: [
      'Most beginner and intermediate games are decided by hanging (undefended or under-defended) pieces rather than deep positional squeezes.',
      'LPDO ("Loose Pieces Drop Off") is one of chess’s golden reminders: whenever you see an undefended enemy piece, pause and check if it can be captured or double-attacked.',
    ],
    keyTakeaways: [
      'Always verify whether the piece you are moving was defending something else.',
      'Before playing a natural move, ask: "What changed on the board? What is left undefended?"',
    ],
    exampleFen: '4k3/8/8/3n4/8/8/8/3RK2R w K - 0 1',
    exampleHighlights: ['d5'],
    exampleArrows: [{ from: 'd1', to: 'd5', color: '#4ade80' }],
    drill: {
      prompt: 'Black left a piece completely undefended. Capture it!',
      fen: '4k3/8/8/3n4/8/8/8/3RK2R w K - 0 1',
      playerColor: 'w',
      acceptedMovesUci: ['d1d5'],
      hint: 'Look up the d-file with your rook.',
      successExplanation: 'Nice catch! The knight on d5 had no defender, so Rxd5 wins a clean piece for free.',
    },
  },
  {
    id: 'forks',
    title: 'The Fork (Double Attack)',
    category: 'Tactics',
    difficulty: 'Beginner',
    summary: 'Attack two valuable enemy targets at the same time with a single piece.',
    ruleOfThumb: 'Knights are deadly fork weapons because their jumps cannot be blocked.',
    explanation: [
      'A fork forces your opponent to defend one target while losing the other. The strongest fork is a royal fork attacking both the king and queen.',
      'Always watch for enemy squares where a knight, pawn, or queen can check your king while simultaneously attacking a loose piece.',
    ],
    keyTakeaways: [
      'Look for enemy king and queen standing on the same color squares — ideal for knight forks.',
      'Keep pieces protected so they are harder to fork.',
    ],
    exampleFen: '2q1k3/8/8/5N2/8/8/8/4K3 w - - 0 1',
    exampleHighlights: ['c8', 'e8', 'd6'],
    exampleArrows: [
      { from: 'f5', to: 'd6', color: '#4ade80' },
      { from: 'd6', to: 'e8', color: '#fbbf24' },
      { from: 'd6', to: 'c8', color: '#fbbf24' },
    ],
    drill: {
      prompt: 'Find the winning royal fork with your knight!',
      fen: '2q1k3/8/8/5N2/8/8/8/4K3 w - - 0 1',
      playerColor: 'w',
      acceptedMovesUci: ['f5d6'],
      hint: 'Move your knight to a square that checks the king on e8 and hits the queen on c8.',
      successExplanation: 'Boom! 1. Nd6+ is a textbook royal fork — Black must move the king and lose the queen.',
    },
  },
  {
    id: 'pins',
    title: 'Using the Pin',
    category: 'Tactics',
    difficulty: 'Beginner',
    summary: 'Freeze an enemy piece in place by lining it up against a more valuable target behind it.',
    ruleOfThumb: 'Pile up pressure on a pinned piece — it can’t run away.',
    explanation: [
      'An absolute pin freezes a piece directly in front of the king, making it illegal for that piece to move off the line. A relative pin shields a queen or rook.',
      'Bishops, rooks, and queens create pins along diagonals, ranks, and files. Once a piece is pinned, try attacking it again with a pawn or minor piece.',
    ],
    keyTakeaways: [
      'Watch out when lining up your king and queen on the same open file or diagonal.',
      'A pinned defender doesn’t truly defend!',
    ],
    exampleFen: '4k3/3n4/8/8/8/8/4B3/4K3 w - - 0 1',
    exampleHighlights: ['d7', 'e8'],
    exampleArrows: [{ from: 'e2', to: 'b5', color: '#4ade80' }],
    drill: {
      prompt: 'Use your bishop to put Black’s knight in an absolute pin against the king.',
      fen: '4k3/3n4/8/8/8/8/4B3/4K3 w - - 0 1',
      playerColor: 'w',
      acceptedMovesUci: ['e2b5'],
      hint: 'Find the diagonal connecting your bishop to both d7 and e8.',
      successExplanation: 'Clean pin! Bb5 freezes the knight on d7 because moving it would illegally expose the king on e8.',
    },
  },
  {
    id: 'skewers',
    title: 'The Skewer',
    category: 'Tactics',
    difficulty: 'Intermediate',
    summary: 'Force a high-value piece to step aside so you can capture a target hiding behind it.',
    ruleOfThumb: 'Think of a skewer as a reverse pin: valuable piece in front, prize behind.',
    explanation: [
      'When a rook, bishop, or queen attacks a king or queen with another undefended piece directly behind it on the same line, the front piece must move — leaving the piece behind to be captured.',
      'Skewers are especially common in endgames when kings and rooks share ranks or files.',
    ],
    keyTakeaways: [
      'Check if giving a check on a rank, file, or diagonal spears a rook or queen behind the king.',
      'Avoid parking your rook or queen directly behind your king on an open line.',
    ],
    exampleFen: '4k2q/8/8/8/8/8/8/R3K3 w - - 0 1',
    exampleHighlights: ['e8', 'h8'],
    exampleArrows: [
      { from: 'a1', to: 'a8', color: '#4ade80' },
      { from: 'a8', to: 'h8', color: '#fbbf24' },
    ],
    drill: {
      prompt: 'Black’s king and queen share the 8th rank. Win the queen with a skewer!',
      fen: '4k2q/8/8/8/8/8/8/R3K3 w - - 0 1',
      playerColor: 'w',
      acceptedMovesUci: ['a1a8'],
      hint: 'Send your rook straight up the a-file to give check.',
      successExplanation: 'Textbook skewer! After Ra8+, the king must step off the 8th rank and Rxh8 wins the queen.',
    },
  },
  {
    id: 'discovered-attacks',
    title: 'Discovered Attacks',
    category: 'Tactics',
    difficulty: 'Intermediate',
    summary: 'Move one piece out of the way to unleash a hidden attack from the piece behind it.',
    ruleOfThumb: 'A discovered check lets your moving piece strike anywhere — even capturing a queen!',
    explanation: [
      'When two of your pieces line up toward an enemy target (especially the king), moving the front piece creates two simultaneous threats at once.',
      'Discovered checks are among the most devastating tactics in chess because your opponent must answer the check before dealing with your moving piece.',
    ],
    keyTakeaways: [
      'Always notice when your rook or bishop stares straight at the enemy king through another piece.',
      'Look for moves by the blocking piece that capture material or create a second threat.',
    ],
    exampleFen: '3k4/7q/8/8/8/3B4/8/3RK3 w - - 0 1',
    exampleHighlights: ['d1', 'd3', 'd8', 'h7'],
    exampleArrows: [
      { from: 'd3', to: 'h7', color: '#4ade80' },
      { from: 'd1', to: 'd8', color: '#fbbf24' },
    ],
    drill: {
      prompt: 'Unleash a discovered check with your rook while winning Black’s queen!',
      fen: '3k4/7q/8/8/8/3B4/8/3RK3 w - - 0 1',
      playerColor: 'w',
      acceptedMovesUci: ['d3h7'],
      hint: 'Move the bishop blocking the d-file to capture a big target.',
      successExplanation: 'Brutal tactic! Bxh7+ captures the queen while unveiling a check from the rook on d1.',
    },
  },
  {
    id: 'back-rank',
    title: 'Back-Rank Tactics',
    category: 'Tactics',
    difficulty: 'Beginner',
    summary: 'Exploit a trapped king stuck behind its own pawn shield — and give your own king luft.',
    ruleOfThumb: 'If the enemy king has no escape square ("luft"), check the back rank for mates!',
    explanation: [
      'When a castled king sits behind three unmoved pawns (f7-g7-h7 or f2-g2-h2), an unguarded rook or queen invading the back rank delivers instant checkmate.',
      'Defensively, pushing h3/h6 or g3/g6 creates a cheap escape square before endgame rook raids begin.',
    ],
    keyTakeaways: [
      'Always watch who defends the 1st and 8th ranks when rooks come into play.',
      'Creating "luft" (breathing room) can completely erase back-rank threats.',
    ],
    exampleFen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1',
    exampleHighlights: ['f7', 'g7', 'h7', 'a8'],
    exampleArrows: [{ from: 'a1', to: 'a8', color: '#4ade80' }],
    drill: {
      prompt: 'Black’s king has no escape square. Deliver checkmate in one move!',
      fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1',
      playerColor: 'w',
      acceptedMovesUci: ['a1a8'],
      hint: 'Invade the 8th rank with your rook.',
      successExplanation: 'Checkmate! Ra8# traps the king behind its own pawns on f7, g7, and h7.',
    },
  },
  {
    id: 'pawn-structure',
    title: 'Pawn Structure & Passed Pawns',
    category: 'Strategy',
    difficulty: 'Intermediate',
    summary: 'Respect pawn chains, avoid unnecessary weaknesses, and push passed pawns decisively.',
    ruleOfThumb: 'Passed pawns must be pushed — they tie down your opponent’s army.',
    explanation: [
      'Unlike pieces, pawns can never move backward. Every pawn move permanently shapes the position: creating strong outposts or lasting holes.',
      'A passed pawn (no enemy pawns in front of it on its own file or adjacent files) is a huge endgame asset because it threatens to promote into a queen.',
    ],
    keyTakeaways: [
      'Connected pawns defend each other cheaply; isolated and doubled pawns require piece protection.',
      'Put your rooks behind passed pawns — both yours and your opponent’s.',
    ],
    exampleFen: '4k3/7p/6p1/3P4/8/8/5PPP/4K3 w - - 0 1',
    exampleHighlights: ['d5', 'd6'],
    exampleArrows: [{ from: 'd5', to: 'd6', color: '#4ade80' }],
    drill: {
      prompt: 'You have a dangerous passed pawn. Advance it toward promotion!',
      fen: '4k3/7p/6p1/3P4/8/8/5PPP/4K3 w - - 0 1',
      playerColor: 'w',
      acceptedMovesUci: ['d5d6'],
      hint: 'Push your central passed pawn one square closer to the 8th rank.',
      successExplanation: 'Strong play! Advancing the passed pawn gains space and forces Black’s king to hurry back.',
    },
  },
  {
    id: 'piece-activity',
    title: 'Piece Activity & Open Files',
    category: 'Strategy',
    difficulty: 'Intermediate',
    summary: 'Place your rooks on open files and your minor pieces on active central squares.',
    ruleOfThumb: 'Rooks belong on open or half-open files where no pawn blocks their vision.',
    explanation: [
      'A passive rook sitting behind its own pawns barely participates in the battle. Sliding a rook onto an open file immediately targets the enemy camp and eyes the 7th rank.',
      'When you are unsure what to play in a quiet middlegame, ask: "Which of my pieces is doing the least right now?" and improve it.',
    ],
    keyTakeaways: [
      'Doubling rooks on an open file creates immense pressure.',
      'Active pieces compensate well for small positional imbalances.',
    ],
    exampleFen: 'r4rk1/5ppp/4p3/8/8/4P3/5PPP/R4RK1 w - - 0 1',
    exampleHighlights: ['d1', 'c1'],
    exampleArrows: [{ from: 'f1', to: 'd1', color: '#4ade80' }],
    drill: {
      prompt: 'Activate one of your rooks onto an open central file (c or d)!',
      fen: 'r4rk1/5ppp/4p3/8/8/4P3/5PPP/R4RK1 w - - 0 1',
      playerColor: 'w',
      acceptedMovesUci: ['f1d1', 'a1d1', 'a1c1', 'f1c1'],
      hint: 'Move either rook to the c-file or d-file.',
      successExplanation: 'Well played! Claiming an open file maximizes your rook’s scope and fights for initiative.',
    },
  },
  {
    id: 'good-trades',
    title: 'Smart Trades & Simplifying',
    category: 'Strategy',
    difficulty: 'Intermediate',
    summary: 'Trade queens and active pieces when you are ahead in material to shrink counterplay.',
    ruleOfThumb: 'When up material, trade pieces — not pawns!',
    explanation: [
      'Even a winning advantage can be lost if you leave queens on the board and walk into perpetual check or a wild tactic.',
      'Simplifying into a piece-up endgame drains your opponent’s attacking chances and turns conversion into calm technique.',
    ],
    keyTakeaways: [
      'When behind material, avoid trades and keep pieces on the board for counterplay.',
      'Compare piece activity before trading a knight or bishop.',
    ],
    exampleFen: '6k1/5ppp/4p3/3q4/3Q4/8/2B2PPP/6K1 w - - 0 1',
    exampleHighlights: ['d4', 'd5', 'c2'],
    exampleArrows: [{ from: 'd4', to: 'd5', color: '#4ade80' }],
    drill: {
      prompt: 'You are up a full bishop! Simplify cleanly to neutralize Black’s counterplay.',
      fen: '6k1/5ppp/4p3/3q4/3Q4/8/2B2PPP/6K1 w - - 0 1',
      playerColor: 'w',
      acceptedMovesUci: ['d4d5'],
      hint: 'Offer a direct trade of the strongest pieces on the board.',
      successExplanation: 'Smart conversion! Trading queens with Qxd5 leaves you a clean bishop ahead with zero attacking danger.',
    },
  },
  {
    id: 'endgame-king',
    title: 'Activate Your King in Endgames',
    category: 'Endgame',
    difficulty: 'Beginner',
    summary: 'Once queens leave the board, the king transforms from a target into a powerful fighter.',
    ruleOfThumb: 'March your king toward the center as soon as the endgame starts.',
    explanation: [
      'Many improving players leave their king timidly on g1 or g8 after queens are traded. In endgames, the king is roughly as valuable as a knight or bishop!',
      'An active king supports your own passed pawns, blockades enemy pawns, and helps seize key opposition squares.',
    ],
    keyTakeaways: [
      'Centralize your king before pushing pawns blindly in pawn endgames.',
      'Cut off the enemy king when ahead with a rook.',
    ],
    exampleFen: '4k3/8/8/8/4P3/8/8/6K1 w - - 0 1',
    exampleHighlights: ['g1', 'f2', 'e3'],
    exampleArrows: [{ from: 'g1', to: 'f2', color: '#4ade80' }],
    drill: {
      prompt: 'Queens are off the board! Begin activating your king toward the center.',
      fen: '4k3/8/8/8/4P3/8/8/6K1 w - - 0 1',
      playerColor: 'w',
      acceptedMovesUci: ['g1f2', 'g1f1', 'g1g2'],
      hint: 'Step your king forward toward the center of the board.',
      successExplanation: 'Great endgame instinct! Bringing the king closer to e3/d4 supports your passed pawn.',
    },
  },
  {
    id: 'basic-mates',
    title: 'Basic Checkmates (King + Rook)',
    category: 'Endgame',
    difficulty: 'Beginner',
    summary: 'Coordinate your king and rook to push the enemy king to the edge and deliver mate.',
    ruleOfThumb: 'Use the rook to box the king in, and use your king to take away the escape squares.',
    explanation: [
      'To checkmate with a lone rook, you must drive the enemy king onto an edge file or rank. Wait with your king directly facing (in opposition to) the enemy king, then slice off the final rank or file with the rook.',
      'Remember to always double-check that the enemy king still has a legal square before mate — avoid accidental stalemates!',
    ],
    keyTakeaways: [
      'Opposition occurs when the two kings face each other with one square between them.',
      'Never leave your rook undefended next to the enemy king.',
    ],
    exampleFen: '4k3/8/4K3/8/8/8/8/R7 w - - 0 1',
    exampleHighlights: ['e6', 'e8', 'a8'],
    exampleArrows: [{ from: 'a1', to: 'a8', color: '#4ade80' }],
    drill: {
      prompt: 'Your kings are in direct opposition! Finish the game with checkmate in one.',
      fen: '4k3/8/4K3/8/8/8/8/R7 w - - 0 1',
      playerColor: 'w',
      acceptedMovesUci: ['a1a8'],
      hint: 'Check the Black king along the back rank.',
      successExplanation: 'Checkmate! Your king covers d7-e7-f7 while the rook sweeps the entire 8th rank.',
    },
  },
];

export function getConceptById(id: string | undefined): ChessConcept | undefined {
  if (!id) return undefined;
  return CHESS_CONCEPTS.find((c) => c.id === id);
}

export function mapThemeToConceptId(theme: string): string | undefined {
  const normalized = theme.toLowerCase();
  if (normalized.includes('hanging')) return 'hanging-pieces';
  if (normalized.includes('fork')) return 'forks';
  if (normalized.includes('pin')) return 'pins';
  if (normalized.includes('skewer')) return 'skewers';
  if (normalized.includes('discovered')) return 'discovered-attacks';
  if (normalized.includes('back-rank') || normalized.includes('back rank')) return 'back-rank';
  if (normalized.includes('center')) return 'center-control';
  if (normalized.includes('develop')) return 'piece-development';
  if (normalized.includes('king-safety') || normalized.includes('king safety') || normalized.includes('castle')) {
    return 'king-safety';
  }
  if (normalized.includes('pawn')) return 'pawn-structure';
  if (normalized.includes('activ') || normalized.includes('file')) return 'piece-activity';
  if (normalized.includes('trade') || normalized.includes('simplif')) return 'good-trades';
  if (normalized.includes('endgame')) return 'endgame-king';
  if (normalized.includes('mate')) return 'basic-mates';
  return undefined;
}

export const THEME_LABELS: Record<string, string> = {
  'hanging-piece': 'Hanging Pieces',
  fork: 'Forks / Double Attacks',
  pin: 'Pins',
  skewer: 'Skewers',
  'discovered-attack': 'Discovered Attacks',
  'back-rank': 'Back-Rank Tactics',
  'king-safety': 'King Safety',
  'piece-development': 'Opening Development',
  'center-control': 'Center Control',
  'pawn-structure': 'Pawn Structure',
  'piece-activity': 'Piece Activity',
  'good-trades': 'Smart Simplification',
  'endgame-king': 'Endgame King Activity',
  'missed-mate': 'Missed Checkmate',
  'blundered-mate': 'Allowed Checkmate',
};
