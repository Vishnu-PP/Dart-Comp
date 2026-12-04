import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Flight, Form, fmt1 } from '../components/bits';
import { Dartboard } from '../components/Dartboard';
import { Tip } from '../components/Tip';
import { TIPS } from '../lib/help';
import { BADGES, dartLabel } from '../lib/engine';
import { average, winRate, type Career, type CareerBook } from '../lib/stats';
import { FLIGHTS, actions } from '../lib/store';
import type { Data, Mult, Player } from '../lib/types';

export function Rankings({ data, book }: { data: Data; book: CareerBook }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  const rows = data.players
    .map((p) => ({ p, c: book.byId.get(p.id) }))
    .sort((a, b) => {
      const pa = a.c?.played ? 1 : 0;
      const pb = b.c?.played ? 1 : 0;
      if (pa !== pb) return pb - pa;
      return (b.c?.rating ?? 0) - (a.c?.rating ?? 0) || a.p.name.localeCompare(b.p.name);
    });
  const open = data.players.find((p) => p.id === openId);

  function add(e: FormEvent) {
    e.preventDefault();
    const result = actions.addPlayer(name);
    if (typeof result === 'string') return setError(result);
    setName('');
    setError('');
  }

  return (
    <div className="page">
      <h1 className="display">The table</h1>
      <p className="lede">
        Ranked by rating. Everyone starts on 1000, and beating someone ranked above you is worth more than beating
        someone below.
      </p>

      {rows.length === 0 ? (
        <p className="empty">No players yet. Add the first one below.</p>
      ) : (
        <div className="table-scroll">
          <table className="ranks">
            <thead>
              <tr>
                <th scope="col" className="num">
                  <Tip text={TIPS.rank}>Rank</Tip>
                </th>
                <th scope="col">Player</th>
                <th scope="col" className="num">
                  <Tip text={TIPS.rating}>Rating</Tip>
                </th>
                <th scope="col" className="num">
                  <Tip text={TIPS.won}>Won</Tip>
                </th>
                <th scope="col" className="num wide-only">
                  <Tip text={TIPS.winRate}>Win rate</Tip>
                </th>
                <th scope="col" className="num wide-only">
                  <Tip text={TIPS.average}>Average</Tip>
                </th>
                <th scope="col">
                  <Tip text={TIPS.form}>Form</Tip>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ p, c }, i) => {
                const played = c?.played ?? 0;
                return (
                  <tr key={p.id} className={played && i === 0 ? 'is-top' : ''}>
                    <td className="num rank">{played ? i + 1 : ''}</td>
                    <th scope="row">
                      <button type="button" className="rank-name" onClick={() => setOpenId(p.id)}>
                        <Flight color={p.color} />
                        {p.name}
                      </button>
                    </th>
                    <td className="num rating">{played ? Math.round(c!.rating) : 1000}</td>
                    <td className="num">
                      {c?.wins ?? 0} of {played}
                    </td>
                    <td className="num wide-only">{played ? Math.round(winRate(c!) * 100) + '%' : ''}</td>
                    <td className="num wide-only">{c && c.x01Darts ? fmt1(average(c)) : ''}</td>
                    <td>
                      <Form results={c?.form ?? []} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <form className="add" onSubmit={add}>
        <label className="sr" htmlFor="rank-new">
          New player name
        </label>
        <input
          id="rank-new"
          value={name}
          maxLength={18}
          placeholder="New player name"
          autoComplete="off"
          onChange={(e) => {
            setName(e.target.value);
            setError('');
          }}
        />
        <button type="submit" className="btn btn-quiet">
          Add player
        </button>
      </form>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {open && <Profile player={open} data={data} book={book} onClose={() => setOpenId(null)} />}
    </div>
  );
}

function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 236 + 2},${46 - ((v - min) / span) * 42}`).join(' ');
  return (
    <svg className="spark" viewBox="0 0 240 50" role="img" aria-label={`Rating from ${Math.round(values[0])} to ${Math.round(values[values.length - 1])}`}>
      <polyline points={pts} />
    </svg>
  );
}

function favourite(c: Career): string {
  const top = Object.entries(c.hits)
    .filter(([k]) => k !== '0x0')
    .sort((a, b) => b[1] - a[1])[0];
  if (!top) return '';
  const [n, m] = top[0].split('x').map(Number);
  return `${dartLabel({ n, m: m as Mult })}, hit ${top[1]} times`;
}

function Profile({ player, data, book, onClose }: { player: Player; data: Data; book: CareerBook; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState(player.name);
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const c = book.byId.get(player.id);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  function rename(e: FormEvent) {
    e.preventDefault();
    setError(actions.updatePlayer(player.id, { name }) ?? '');
  }

  const rivals = Object.entries(c?.h2h ?? {})
    .map(([id, r]) => ({ r, p: data.players.find((x) => x.id === id) }))
    .filter((x) => x.p)
    .sort((a, b) => b.r.played - a.r.played);
  const badges = Object.entries(c?.badges ?? {});
  const facts: [string, string, string][] = c
    ? [
        ['Rating', String(Math.round(c.rating)), TIPS.rating],
        ['Matches won', `${c.wins} of ${c.played}`, TIPS.won],
        ['Legs won', String(c.legs), TIPS.legs],
        ['Longest winning run', String(c.bestStreak), TIPS.streak],
        ['Three-dart average', c.x01Darts ? fmt1(average(c)) : 'No 01 games yet', TIPS.average],
        ['Best turn', c.best ? String(c.best) : 'None yet', TIPS.bestTurn],
        ['Best checkout', c.checkout ? String(c.checkout) : 'None yet', TIPS.checkout],
        ['180s', String(c.t180), TIPS.t180],
      ]
    : [];

  return (
    <dialog
      ref={ref}
      className="sheet"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current.close()}
      aria-labelledby="profile-h"
    >
      <div className="sheet-in">
        <div className="sheet-head">
          <h2 id="profile-h" className="display-2">
            <Flight color={player.color} />
            {player.name}
          </h2>
          <button type="button" className="btn btn-ghost" onClick={() => ref.current?.close()}>
            Close
          </button>
        </div>

        {!c || c.played === 0 ? (
          <p className="muted">{player.name} hasn't finished a match yet. Numbers show up here after the first one.</p>
        ) : (
          <>
            <dl className="facts">
              {facts.map(([k, v, tip]) => (
                <div key={k}>
                  <dt>
                    <Tip text={tip}>{k}</Tip>
                  </dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>

            {c.ratingHistory.length > 2 && (
              <section>
                <h3>Rating over time</h3>
                <Sparkline values={c.ratingHistory} />
              </section>
            )}

            <section className="heat">
              <div>
                <h3>Where the darts land</h3>
                <p className="muted">
                  Brighter segments get hit more often. {c.darts} darts thrown
                  {c.hits['0x0'] ? `, ${c.hits['0x0']} off the board` : ''}.
                </p>
                {favourite(c) && <p>Most hit: {favourite(c)}.</p>}
              </div>
              <Dartboard heat={c.hits} />
            </section>

            {badges.length > 0 && (
              <section>
                <h3>Badges</h3>
                <ul className="badges">
                  {badges.map(([id, count]) => (
                    <li key={id}>
                      <strong>
                        {BADGES[id].name}
                        {count > 1 ? ` ×${count}` : ''}
                      </strong>
                      <span>{BADGES[id].how}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {rivals.length > 0 && (
              <section>
                <h3>
                  Head to head
                  <Tip text={TIPS.headToHead} about="head to head" />
                </h3>
                <ul className="rivals">
                  {rivals.map(({ p, r }) => (
                    <li key={p!.id}>
                      <span>
                        <Flight color={p!.color} />
                        {p!.name}
                      </span>
                      <span>
                        Won {r.wins} of {r.played}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}

        <section className="edit">
          <h3>Edit player</h3>
          <form className="add" onSubmit={rename}>
            <label className="sr" htmlFor="rename">
              Name
            </label>
            <input id="rename" value={name} maxLength={18} onChange={(e) => setName(e.target.value)} />
            <button type="submit" className="btn btn-quiet" disabled={name.trim() === player.name}>
              Save name
            </button>
          </form>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <div className="swatches" role="group" aria-label="Flight colour">
            {FLIGHTS.map((col) => (
              <button
                key={col}
                type="button"
                className="swatch"
                style={{ background: col }}
                aria-pressed={player.color === col}
                aria-label={`Colour ${col}`}
                onClick={() => actions.updatePlayer(player.id, { color: col })}
              />
            ))}
          </div>
          {confirmDelete ? (
            <div className="confirm">
              <span>Remove {player.name}? Their old matches stay in the history.</span>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  actions.removePlayer(player.id);
                  ref.current?.close();
                }}
              >
                Remove player
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setConfirmDelete(false)}>
                Keep
              </button>
            </div>
          ) : (
            <button type="button" className="link link-danger" onClick={() => setConfirmDelete(true)}>
              Remove player
            </button>
          )}
        </section>
      </div>
    </dialog>
  );
}
