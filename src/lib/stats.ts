import { matchStats, replay } from './engine';
import type { Match } from './types';

export interface Career {
  id: string;
  played: number;
  wins: number;
  legs: number;
  rating: number;
  /** Rating after each match, oldest first. Starts with the opening 1000. */
  ratingHistory: number[];
  darts: number;
  x01Darts: number;
  x01Points: number;
  best: number;
  t180: number;
  t100: number;
  checkout: number;
  badges: Record<string, number>;
  /** Hits per segment, keyed `${n}x${m}`. Misses are `0x0`. */
  hits: Record<string, number>;
  /** Results oldest first. */
  form: boolean[];
  streak: number;
  bestStreak: number;
  h2h: Record<string, { played: number; wins: number }>;
}

export interface CareerBook {
  byId: Map<string, Career>;
  /** Rating change per player for each match id. */
  deltas: Map<string, Record<string, number>>;
}

const START_RATING = 1000;
const K = 24;

function blank(id: string): Career {
  return {
    id,
    played: 0,
    wins: 0,
    legs: 0,
    rating: START_RATING,
    ratingHistory: [START_RATING],
    darts: 0,
    x01Darts: 0,
    x01Points: 0,
    best: 0,
    t180: 0,
    t100: 0,
    checkout: 0,
    badges: {},
    hits: {},
    form: [],
    streak: 0,
    bestStreak: 0,
    h2h: {},
  };
}

export const average = (c: Career) => (c.x01Darts ? (c.x01Points / c.x01Darts) * 3 : 0);
export const winRate = (c: Career) => (c.played ? c.wins / c.played : 0);

/** Fold every finished match into per-player career numbers. */
export function career(matches: Match[]): CareerBook {
  const byId = new Map<string, Career>();
  const deltas = new Map<string, Record<string, number>>();
  const get = (id: string) => {
    let c = byId.get(id);
    if (!c) byId.set(id, (c = blank(id)));
    return c;
  };

  const ordered = [...matches].sort((a, b) => (a.finishedAt ?? 0) - (b.finishedAt ?? 0));
  for (const m of ordered) {
    const state = replay(m.config, m.darts, m.stopped);
    if (state.winner === null) continue;
    const stats = matchStats(state);
    const ids = m.config.playerIds;
    const winnerId = ids[state.winner];

    // Elo, winner against each opponent, all from the ratings before this match.
    const before = Object.fromEntries(ids.map((id) => [id, get(id).rating]));
    const change: Record<string, number> = Object.fromEntries(ids.map((id) => [id, 0]));
    for (const id of ids) {
      if (id === winnerId) continue;
      const expected = 1 / (1 + 10 ** ((before[id] - before[winnerId]) / 400));
      const gain = K * (1 - expected);
      change[winnerId] += gain;
      change[id] -= gain;
    }
    deltas.set(m.id, change);

    ids.forEach((id, i) => {
      const c = get(id);
      const st = stats[i];
      const won = id === winnerId;
      c.played += 1;
      c.wins += won ? 1 : 0;
      c.legs += state.players[i].legs;
      c.rating += change[id];
      c.ratingHistory.push(c.rating);
      c.darts += st.darts;
      c.form.push(won);
      c.streak = won ? c.streak + 1 : 0;
      c.bestStreak = Math.max(c.bestStreak, c.streak);
      if (m.config.mode === 'x01') {
        c.x01Darts += st.darts;
        c.x01Points += st.points;
        c.best = Math.max(c.best, st.best);
        c.t180 += st.t180;
        c.t100 += st.t100;
        c.checkout = Math.max(c.checkout, st.checkout);
      }
      for (const b of st.badges) c.badges[b] = (c.badges[b] ?? 0) + 1;
      for (const other of ids) {
        if (other === id) continue;
        const r = (c.h2h[other] ??= { played: 0, wins: 0 });
        r.played += 1;
        if (won) r.wins += 1;
      }
    });

    for (const t of state.turns) {
      const c = get(ids[t.player]);
      for (const d of t.darts) {
        const key = `${d.m === 0 ? 0 : d.n}x${d.m}`;
        c.hits[key] = (c.hits[key] ?? 0) + 1;
      }
    }
  }
  return { byId, deltas };
}
