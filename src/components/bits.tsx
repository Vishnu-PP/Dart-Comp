import type { Data, Match, Player } from '../lib/types';

/** A small coloured flight that marks a player wherever their name appears. */
export function Flight({ color }: { color: string }) {
  return <span className="flight" style={{ background: color }} aria-hidden="true" />;
}

/** Legs won, as filled pips out of the number needed. */
export function Legs({ won, needed }: { won: number; needed: number }) {
  if (needed < 2) return null;
  return (
    <span className="legs" aria-label={`${won} of ${needed} legs`}>
      {Array.from({ length: needed }, (_, i) => (
        <i key={i} className={i < won ? 'is-won' : ''} />
      ))}
    </span>
  );
}

/** Last results as squares, newest on the right. */
export function Form({ results }: { results: boolean[] }) {
  const last = results.slice(-5);
  if (last.length === 0) return <span className="muted">No matches</span>;
  return (
    <span className="form" aria-label={'Recent results: ' + last.map((w) => (w ? 'won' : 'lost')).join(', ')}>
      {last.map((w, i) => (
        <i key={i} className={w ? 'is-won' : ''} />
      ))}
    </span>
  );
}

/** Players in a match, falling back to the saved name for anyone since deleted. */
export function matchPlayers(match: Match, data: Data): Player[] {
  return match.config.playerIds.map(
    (id) =>
      data.players.find((p) => p.id === id) ?? { id, name: match.names[id] ?? 'Former player', color: '#7F958C', createdAt: 0 },
  );
}

export const fmt1 = (v: number) => v.toFixed(1);
export const signed = (v: number) => (v >= 0 ? '+' : '−') + Math.abs(Math.round(v));
