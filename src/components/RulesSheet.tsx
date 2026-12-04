import { useEffect, useRef } from 'react';
import { GLOSSARY, GUIDES, type Guide } from '../lib/help';
import type { Mode } from '../lib/types';
import { Dartboard } from './Dartboard';

const BOARD_PARTS: { colour: string; name: string; worth: string }[] = [
  { colour: 'linear-gradient(90deg, var(--board-blue) 50%, var(--board-cream) 50%)', name: 'Blue and cream areas', worth: 'A single. Scores the number at the edge of that wedge.' },
  { colour: 'linear-gradient(90deg, var(--board-red) 50%, var(--board-cream) 50%)', name: 'Thin outer ring', worth: 'A double. Scores twice the number. It alternates red and cream.' },
  { colour: 'linear-gradient(90deg, var(--board-red) 50%, var(--board-cream) 50%)', name: 'Thin inner ring', worth: 'A triple. Scores three times the number. Also red and cream.' },
  { colour: 'var(--board-blue)', name: 'Blue ring in the middle', worth: 'The outer bull. Scores 25.' },
  { colour: 'var(--board-red)', name: 'Red centre', worth: 'The bull. Scores 50 and counts as a double.' },
  { colour: 'var(--board-rim)', name: 'Black rim with the numbers', worth: 'Off the board. Scores nothing, so enter it as a miss.' },
];

function GuideBody({ guide }: { guide: Guide }) {
  return (
    <>
      <p className="guide-goal">{guide.goal}</p>
      <ol className="guide-rules">
        {guide.rules.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ol>
      <p className="guide-tip">
        <strong>If you're new:</strong> {guide.beginner}
      </p>
    </>
  );
}

/** Full rules for one game, plus how the board scores and the words players use. */
export function RulesSheet({ mode, onClose }: { mode: Mode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const others = (Object.keys(GUIDES) as Mode[]).filter((m) => m !== mode);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      className="sheet"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current.close()}
      aria-labelledby="rules-h"
    >
      <div className="sheet-in">
        <div className="sheet-head">
          <h2 id="rules-h" className="display-2">
            How to play {GUIDES[mode].title}
          </h2>
          <button type="button" className="btn btn-ghost" onClick={() => ref.current?.close()}>
            Close
          </button>
        </div>

        <section className="guide">
          <GuideBody guide={GUIDES[mode]} />
        </section>

        <section>
          <h3>How the board scores</h3>
          <div className="board-key">
            <Dartboard />
            <ul>
              {BOARD_PARTS.map((p) => (
                <li key={p.name}>
                  <i style={{ background: p.colour }} aria-hidden="true" />
                  <span>
                    <strong>{p.name}</strong>
                    {p.worth}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <p className="muted">
            Every player throws three darts a turn. The best three darts can score is 180, all in the triple 20.
          </p>
        </section>

        <section>
          <h3>Words you'll hear</h3>
          <dl className="glossary">
            {GLOSSARY.map(([term, meaning]) => (
              <div key={term}>
                <dt>{term}</dt>
                <dd>{meaning}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section>
          <h3>The other games</h3>
          {others.map((m) => (
            <details key={m} className="guide-more">
              <summary>{GUIDES[m].title}</summary>
              <div className="guide">
                <GuideBody guide={GUIDES[m]} />
              </div>
            </details>
          ))}
        </section>
      </div>
    </dialog>
  );
}
