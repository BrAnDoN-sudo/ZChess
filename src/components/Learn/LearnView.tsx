import { CheckCircle2, HelpCircle, RotateCcw, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ConceptCategory, PieceSymbol, Square } from '../../engine/types';
import { useAppStore } from '../../store/useAppStore';
import { CHESS_CONCEPTS, getConceptById } from '../../tutor/concepts';
import { ChessBoard } from '../Board/ChessBoard';

const CATEGORIES: Array<'All' | ConceptCategory> = ['All', 'Opening', 'Tactics', 'Strategy', 'Endgame'];

export function LearnView() {
  const {
    selectedConceptId,
    setSelectedConceptId,
    conceptProgress,
    completeConceptDrill,
    showToast,
  } = useAppStore();

  const [category, setCategory] = useState<'All' | ConceptCategory>('All');
  const [drillMode, setDrillMode] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [drillResult, setDrillResult] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [lastAttemptMsg, setLastAttemptMsg] = useState<string>('');

  const concept = getConceptById(selectedConceptId) ?? CHESS_CONCEPTS[0];
  const filtered =
    category === 'All' ? CHESS_CONCEPTS : CHESS_CONCEPTS.filter((c) => c.category === category);

  useEffect(() => {
    setDrillMode(false);
    setShowHint(false);
    setDrillResult('idle');
    setLastAttemptMsg('');
  }, [concept.id]);

  const handleDrillMove = (from: Square, to: Square, promotion?: PieceSymbol): boolean => {
    const uci = `${from}${to}${promotion ?? ''}`.toLowerCase();
    const match = concept.drill.acceptedMovesUci.some((accepted) => {
      const norm = accepted.toLowerCase();
      return norm === uci || (norm.length === 5 && uci.length === 4 && norm.startsWith(uci));
    });

    if (match) {
      setDrillResult('correct');
      setLastAttemptMsg(concept.drill.successExplanation);
      completeConceptDrill(concept.id);
      showToast(`Mastered: ${concept.title}!`, 'success');
      return true;
    }

    setDrillResult('wrong');
    setLastAttemptMsg('Not quite the key move — try again or peek at Z’s hint.');
    return false;
  };

  return (
    <div className="learn-layout">
      <div className="concept-list-pane">
        <div className="panel-header">
          <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <Sparkles size={15} color="var(--accent)" /> Learn with Z
          </span>
          <span className="pill green">
            {Object.values(conceptProgress).filter((c) => c.mastered).length}/{CHESS_CONCEPTS.length}
          </span>
        </div>

        <div className="filter-tabs">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              className={`tab-btn ${category === cat ? 'active' : ''}`}
              onClick={() => setCategory(cat)}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="concept-scroll">
          {filtered.map((item) => {
            const prog = conceptProgress[item.id];
            return (
              <button
                key={item.id}
                type="button"
                className={`concept-item ${concept.id === item.id ? 'active' : ''}`}
                onClick={() => setSelectedConceptId(item.id)}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <strong style={{ fontSize: 13 }}>{item.title}</strong>
                  {prog?.mastered && <CheckCircle2 size={15} color="var(--accent)" />}
                </div>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <span className="pill">{item.category}</span>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{item.difficulty}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="concept-detail-pane">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="pill blue">{concept.category}</span>
            <span className="pill">{concept.difficulty}</span>
            {conceptProgress[concept.id]?.mastered && (
              <span className="pill green">✓ Mastered</span>
            )}
          </div>

          <h1 style={{ margin: 0, fontSize: 26 }}>{concept.title}</h1>
          <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 15 }}>
            {concept.summary}
          </p>

          <div className="hint-card" style={{ borderLeftColor: 'var(--accent)' }}>
            <span className="hint-level-label" style={{ color: 'var(--accent-hover)' }}>
              Z’s Rule of Thumb
            </span>
            <strong>{concept.ruleOfThumb}</strong>
          </div>

          {concept.explanation.map((para, idx) => (
            <p key={idx} style={{ margin: 0, color: 'var(--text-secondary)' }}>
              {para}
            </p>
          ))}

          <div>
            <strong style={{ fontSize: 13 }}>Key Takeaways</strong>
            <ul style={{ margin: '6px 0 0', paddingLeft: 18, color: 'var(--text-secondary)' }}>
              {concept.keyTakeaways.map((tip, idx) => (
                <li key={idx} style={{ marginBottom: 4 }}>{tip}</li>
              ))}
            </ul>
          </div>

          <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
            <button
              type="button"
              className={`btn ${!drillMode ? 'btn-primary' : ''}`}
              onClick={() => {
                setDrillMode(false);
                setDrillResult('idle');
                setLastAttemptMsg('');
              }}
            >
              View Example
            </button>
            <button
              type="button"
              className={`btn ${drillMode ? 'btn-primary' : ''}`}
              onClick={() => {
                setDrillMode(true);
                setDrillResult('idle');
                setLastAttemptMsg('');
                setShowHint(false);
              }}
            >
              Try It Yourself
            </button>
          </div>
        </div>

        <div className="concept-board-wrap">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <ChessBoard
              fen={drillMode ? concept.drill.fen : concept.exampleFen}
              flipped={drillMode ? concept.drill.playerColor === 'b' : false}
              interactive={drillMode && drillResult !== 'correct'}
              allowedColor={concept.drill.playerColor}
              customHighlights={drillMode ? [] : concept.exampleHighlights}
              arrows={drillMode ? [] : concept.exampleArrows}
              onMove={drillMode ? handleDrillMove : undefined}
            />

            {drillMode ? (
              <div className="hint-card" style={{ borderLeftColor: drillResult === 'correct' ? 'var(--accent)' : drillResult === 'wrong' ? 'var(--danger)' : 'var(--info)' }}>
                <span className="hint-level-label">Interactive Drill ({concept.drill.playerColor === 'w' ? 'White' : 'Black'} to move)</span>
                <strong>{concept.drill.prompt}</strong>

                {lastAttemptMsg && (
                  <p style={{ margin: '4px 0 0', fontSize: 12.5, color: drillResult === 'correct' ? 'var(--accent-hover)' : '#fca5a5' }}>
                    {lastAttemptMsg}
                  </p>
                )}

                {showHint && drillResult !== 'correct' && (
                  <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--warning)' }}>
                    Hint: {concept.drill.hint}
                  </p>
                )}

                <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                  {drillResult !== 'correct' && (
                    <button type="button" className="btn btn-sm" onClick={() => setShowHint(true)}>
                      <HelpCircle size={13} /> Hint
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    onClick={() => {
                      setDrillResult('idle');
                      setLastAttemptMsg('');
                      setShowHint(false);
                    }}
                  >
                    <RotateCcw size={13} /> Reset Drill
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'center' }}>
                Click <strong>Try It Yourself</strong> to practice this idea interactively on the board.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
