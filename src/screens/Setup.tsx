import { useState, type FormEvent } from 'react';
import { Flight, Form } from '../components/bits';
import { RulesSheet } from '../components/RulesSheet';
import { Tip } from '../components/Tip';
import { modeLabel } from '../lib/engine';
import { TIPS } from '../lib/help';
import type { CareerBook } from '../lib/stats';
import { actions } from '../lib/store';
import type { Data, MatchConfig, Mode } from '../lib/types';

type GameId = '501' | '301' | '701' | 'custom' | 'cricket' | 'clock';

const MIN_START = 2;
const MAX_START = 9999;

const GAMES: { id: GameId; name: string; rule: string }[] = [
  { id: '501', name: '501', rule: 'Race from 501 down to exactly zero. The classic.' },
  { id: '301', name: '301', rule: 'Race from 301 down to exactly zero. Quick legs.' },
  { id: '701', name: '701', rule: 'Race from 701 down to exactly zero. A long one.' },
  { id: 'custom', name: 'Custom', rule: 'Pick any starting score and race down to exactly zero.' },
  { id: 'cricket', name: 'Cricket', rule: "Hit 15 to 20 and the bull three times each to close them, and score on numbers the others haven't closed." },
  { id: 'clock', name: 'Around the clock', rule: 'Hit 1 through 20 in order, then the bull. First one round wins.' },
];

function gameOf(c?: MatchConfig): GameId {
  if (!c) return '501';
  if (c.mode !== 'x01') return c.mode;
  if (c.startScore === 301 || c.startScore === 501 || c.startScore === 701) return String(c.startScore) as GameId;
  return 'custom';
}

interface Props {
  data: Data;
  book: CareerBook;
  onPlay: () => void;
  onSeeTable: () => void;
}

export function Setup({ data, book, onPlay, onSeeTable }: Props) {
  const last = data.settings.last;
  const [picked, setPicked] = useState<string[]>(() =>
    (last?.playerIds ?? []).filter((id) => data.players.some((p) => p.id === id)),
  );
  const [game, setGame] = useState<GameId>(() => gameOf(last));
  const [customScore, setCustomScore] = useState(() =>
    last?.mode === 'x01' && gameOf(last) === 'custom' ? String(last.startScore) : '1001',
  );
  const [doubleOut, setDoubleOut] = useState(last?.doubleOut ?? true);
  const [legs, setLegs] = useState(last?.legsToWin ?? 1);
  const [perTurn, setPerTurn] = useState(last?.dartsPerTurn ?? 3);
  const [stake, setStake] = useState(last?.stake ?? '');
  const [name, setName] = useState('');
  const [nameError, setNameError] = useState('');
  const [rulesOpen, setRulesOpen] = useState(false);

  const mode: Mode = game === 'cricket' || game === 'clock' ? game : 'x01';
  const isX01 = mode === 'x01';
  const order = picked.filter((id) => data.players.some((p) => p.id === id));
  const customValue = Number(customScore);
  const customOk = Number.isInteger(customValue) && customValue >= MIN_START && customValue <= MAX_START;
  const startScore = game === 'custom' ? customValue : Number(game);
  const ready = order.length >= 2 && (game !== 'custom' || customOk);

  function toggle(id: string) {
    setPicked((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : ids.length < 8 ? [...ids, id] : ids));
  }

  function shuffle() {
    setPicked((ids) => {
      const next = [...ids];
      for (let i = next.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [next[i], next[j]] = [next[j], next[i]];
      }
      return next;
    });
  }

  function addPlayer(e: FormEvent) {
    e.preventDefault();
    const result = actions.addPlayer(name);
    if (typeof result === 'string') {
      setNameError(result);
      return;
    }
    setName('');
    setNameError('');
    setPicked((ids) => (ids.length < 8 ? [...ids, result.id] : ids));
  }

  function start() {
    if (!ready) return;
    actions.startMatch({
      mode,
      startScore: isX01 ? startScore : 0,
      doubleOut,
      legsToWin: legs,
      dartsPerTurn: perTurn,
      playerIds: order,
      stake: stake.trim(),
    });
    onPlay();
  }

  const table = data.players
    .map((p) => ({ p, c: book.byId.get(p.id) }))
    .filter((r) => r.c && r.c.played > 0)
    .sort((a, b) => b.c!.rating - a.c!.rating)
    .slice(0, 5);

  return (
    <div className="setup">
      <div className="setup-main">
        {data.live && (
          <div className="resume">
            <div>
              <strong>A match is still going</strong>
              <span>
                {modeLabel(data.live.config)}, {data.live.config.playerIds.map((id) => data.live!.names[id]).join(' v ')}
              </span>
            </div>
            <div className="resume-actions">
              <button type="button" className="btn btn-primary" onClick={onPlay}>
                Resume match
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => actions.abandon()}>
                Abandon
              </button>
            </div>
          </div>
        )}

        <h1 className="display">Who's throwing?</h1>

        <section className="block" aria-labelledby="players-h">
          <div className="block-head">
            <h2 id="players-h">
              Players
              <Tip text={TIPS.throwOrder} about="the throw order" />
            </h2>
            {order.length >= 2 && (
              <button type="button" className="link" onClick={shuffle}>
                Shuffle throw order
              </button>
            )}
          </div>
          {data.players.length === 0 ? (
            <p className="muted">Nobody here yet. Add yourself and at least one friend to start.</p>
          ) : (
            <>
              <div className="chips">
                {data.players.map((p) => {
                  const pos = order.indexOf(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className="chip"
                      aria-pressed={pos >= 0}
                      onClick={() => toggle(p.id)}
                    >
                      <Flight color={p.color} />
                      {p.name}
                      {pos >= 0 && <span className="chip-order">{pos + 1}</span>}
                    </button>
                  );
                })}
              </div>
              <p className="hint">
                {ready
                  ? 'The numbers show who throws first. Tap a name to take it out.'
                  : 'Tap names in the order they should throw. A match needs at least two.'}
              </p>
            </>
          )}
          <form className="add" onSubmit={addPlayer}>
            <label className="sr" htmlFor="new-player">
              New player name
            </label>
            <input
              id="new-player"
              value={name}
              maxLength={18}
              placeholder="New player name"
              autoComplete="off"
              onChange={(e) => {
                setName(e.target.value);
                setNameError('');
              }}
              aria-describedby={nameError ? 'new-player-error' : undefined}
            />
            <button type="submit" className="btn btn-quiet">
              Add player
            </button>
          </form>
          {nameError && (
            <p id="new-player-error" className="error" role="alert">
              {nameError}
            </p>
          )}
        </section>

        <section className="block" aria-labelledby="game-h">
          <h2 id="game-h">Game</h2>
          <div className="games" role="radiogroup" aria-labelledby="game-h">
            {GAMES.map((g) => (
              <button
                key={g.id}
                type="button"
                role="radio"
                aria-checked={game === g.id}
                className="game-pick"
                onClick={() => setGame(g.id)}
              >
                {g.name}
              </button>
            ))}
          </div>
          <p className="rule">{GAMES.find((g) => g.id === game)!.rule}</p>
          <button type="button" className="link" onClick={() => setRulesOpen(true)}>
            Full rules for {GAMES.find((g) => g.id === game)!.name}
          </button>

          <div className="options">
            {game === 'custom' && (
              <div className="option">
                <span>
                  <label htmlFor="custom-start">Start from</label>
                </span>
                <input
                  id="custom-start"
                  className="score-input"
                  type="number"
                  inputMode="numeric"
                  min={MIN_START}
                  max={MAX_START}
                  step={1}
                  value={customScore}
                  onChange={(e) => setCustomScore(e.target.value)}
                  aria-invalid={!customOk}
                  aria-describedby={customOk ? undefined : 'custom-start-error'}
                />
                {!customOk && (
                  <p id="custom-start-error" className="error" role="alert">
                    Pick a whole number from {MIN_START} to {MAX_START}.
                  </p>
                )}
              </div>
            )}
            {isX01 && (
              <div className="option">
                <span>
                  <span id="finish-l">Finish</span>
                  <Tip text={TIPS.finish} about="double out and straight out" />
                </span>
                <div className="seg-control" role="group" aria-labelledby="finish-l">
                  <button type="button" aria-pressed={doubleOut} onClick={() => setDoubleOut(true)}>
                    Double out
                  </button>
                  <button type="button" aria-pressed={!doubleOut} onClick={() => setDoubleOut(false)}>
                    Straight out
                  </button>
                </div>
              </div>
            )}
            <div className="option">
              <span>
                <span id="legs-l">First to</span>
                <Tip text={TIPS.legs} about="a leg" />
              </span>
              <div className="seg-control" role="group" aria-labelledby="legs-l">
                {[1, 2, 3, 5].map((n) => (
                  <button key={n} type="button" aria-pressed={legs === n} onClick={() => setLegs(n)}>
                    {n} {n === 1 ? 'leg' : 'legs'}
                  </button>
                ))}
              </div>
            </div>
            <div className="option">
              <span id="darts-l">Darts per turn</span>
              <div className="seg-control" role="group" aria-labelledby="darts-l">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <button key={n} type="button" aria-pressed={perTurn === n} onClick={() => setPerTurn(n)}>
                    {n}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="block" aria-labelledby="stake-h">
          <h2 id="stake-h">
            <label htmlFor="stake">What the loser owes</label>
            <Tip text={TIPS.stake} about="the loser's forfeit" />
          </h2>
          <input
            id="stake"
            className="wide"
            value={stake}
            maxLength={60}
            placeholder="Optional. The next round of chai, say."
            onChange={(e) => setStake(e.target.value)}
          />
        </section>

        <div className="go">
          <button type="button" className="btn btn-primary btn-big" disabled={!ready} onClick={start}>
            Start match
          </button>
          {!ready && (
            <span className="muted">
              {order.length < 2 ? 'Pick at least two players.' : `Set a starting score from ${MIN_START} to ${MAX_START}.`}
            </span>
          )}
        </div>
      </div>

      <aside className="setup-side" aria-labelledby="top-h">
        <h2 id="top-h">
          Top of the table
          <Tip text={TIPS.rating} about="the rating" />
        </h2>
        {table.length === 0 ? (
          <p className="muted">Finish a match and the table starts here. Everyone opens on a rating of 1000.</p>
        ) : (
          <>
            <ol className="mini-table">
              {table.map(({ p, c }, i) => (
                <li key={p.id}>
                  <span className="mini-rank">{i + 1}</span>
                  <Flight color={p.color} />
                  <span className="mini-name">{p.name}</span>
                  <Form results={c!.form} />
                  <span className="mini-rating">{Math.round(c!.rating)}</span>
                </li>
              ))}
            </ol>
            <button type="button" className="link" onClick={onSeeTable}>
              See the full table
            </button>
          </>
        )}
      </aside>

      {rulesOpen && <RulesSheet mode={mode} onClose={() => setRulesOpen(false)} />}
    </div>
  );
}
