import { useMemo, useState } from 'react';
import { Flight, matchPlayers } from '../components/bits';
import { StatTable } from '../components/StatTable';
import { modeLabel, replay } from '../lib/engine';
import type { CareerBook } from '../lib/stats';
import { actions } from '../lib/store';
import type { Data, Match } from '../lib/types';

const when = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export function Matches({ data, book, onPlay }: { data: Data; book: CareerBook; onPlay: () => void }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const list = useMemo(() => [...data.matches].sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0)), [data.matches]);

  return (
    <div className="page">
      <h1 className="display">Matches</h1>
      {list.length === 0 ? (
        <div className="empty">
          <p>No finished matches yet. The first one you complete shows up here with everyone's numbers.</p>
          <button type="button" className="btn btn-primary" onClick={onPlay}>
            Set up a match
          </button>
        </div>
      ) : (
        <>
          <p className="lede">
            {list.length} played. Open one to see how everyone threw.
          </p>
          <ul className="matches">
            {list.map((m) => (
              <MatchRow
                key={m.id}
                match={m}
                data={data}
                book={book}
                open={openId === m.id}
                onToggle={() => setOpenId(openId === m.id ? null : m.id)}
              />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function MatchRow({ match, data, book, open, onToggle }: { match: Match; data: Data; book: CareerBook; open: boolean; onToggle: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const players = matchPlayers(match, data);
  const winner = players.find((p) => p.id === match.winnerId);
  const others = players.filter((p) => p.id !== match.winnerId);
  const state = useMemo(() => (open ? replay(match.config, match.darts, match.stopped) : null), [open, match]);

  return (
    <li className={'match' + (open ? ' is-open' : '')}>
      <button type="button" className="match-head" aria-expanded={open} onClick={onToggle}>
        <span className="match-result">
          {winner && <Flight color={winner.color} />}
          <strong>{winner?.name ?? 'Unknown'}</strong> beat {others.map((p) => p.name).join(', ')}
        </span>
        <span className="match-game">
          {modeLabel(match.config)}
          {match.stopped ? ', ended early' : ''}
        </span>
        <span className="match-date">{match.finishedAt ? when.format(match.finishedAt) : ''}</span>
      </button>
      {open && state && (
        <div className="match-body">
          <StatTable state={state} players={players} deltas={book.deltas.get(match.id)} />
          {match.config.stake && (
            <p className="muted">
              Played for: {match.config.stake}
            </p>
          )}
          {confirm ? (
            <div className="confirm">
              <span>Delete this match? Ratings and stats are worked out again without it.</span>
              <button type="button" className="btn btn-danger" onClick={() => actions.deleteMatch(match.id)}>
                Delete match
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setConfirm(false)}>
                Keep
              </button>
            </div>
          ) : (
            <button type="button" className="link link-danger" onClick={() => setConfirm(true)}>
              Delete match
            </button>
          )}
        </div>
      )}
    </li>
  );
}
