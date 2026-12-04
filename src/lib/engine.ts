import type { Dart, MatchConfig } from './types';

export const CRICKET_NUMBERS = [20, 19, 18, 17, 16, 15, 25];

export interface Turn {
  player: number;
  leg: number;
  darts: Dart[];
  /** x01: points taken off. Cricket: points gained. Clock: targets hit. */
  scored: number;
  bust: boolean;
  before: number;
  after: number;
  /** This turn won the leg. */
  won: boolean;
  /** Cricket: marks that counted. Clock: targets hit. */
  marks: number;
}

export interface PlayerState {
  id: string;
  /** x01: remaining. Cricket: points. Clock: targets hit so far. */
  score: number;
  legs: number;
  marks: Record<number, number>;
  /** Clock: the number to hit next (25 is the bull). */
  target: number;
}

export interface GameState {
  config: MatchConfig;
  players: PlayerState[];
  current: number;
  leg: number;
  turnDarts: Dart[];
  turnStart: number;
  turnMarks: number;
  turns: Turn[];
  winner: number | null;
  /** The match was ended early and the leader was given the win. */
  stopped: boolean;
}

export const dartValue = (d: Dart) => d.n * d.m;

export function dartLabel(d: Dart): string {
  if (d.m === 0) return 'Miss';
  if (d.n === 25) return d.m === 2 ? 'Bull' : '25';
  return ['', '', 'D', 'T'][d.m] + d.n;
}

export function modeLabel(c: MatchConfig): string {
  if (c.mode === 'cricket') return 'Cricket';
  if (c.mode === 'clock') return 'Around the clock';
  return `${c.startScore}, ${c.doubleOut ? 'double out' : 'straight out'}`;
}

function freshLeg(config: MatchConfig) {
  return {
    score: config.mode === 'x01' ? config.startScore : 0,
    marks: Object.fromEntries(CRICKET_NUMBERS.map((n) => [n, 0])) as Record<number, number>,
    target: 1,
  };
}

/** Rebuild the whole match from its dart list. Undo is just dropping the last dart.
 *  `stopped` means the match was ended early: the leader at that point wins. */
export function replay(config: MatchConfig, darts: Dart[], stopped = false): GameState {
  const s: GameState = {
    config,
    players: config.playerIds.map((id) => ({ id, legs: 0, ...freshLeg(config) })),
    current: 0,
    leg: 0,
    turnDarts: [],
    turnStart: 0,
    turnMarks: 0,
    turns: [],
    winner: null,
    stopped: false,
  };
  s.turnStart = s.players[0].score;
  for (const d of darts) {
    if (s.winner !== null) break;
    step(s, d);
  }
  if (stopped && s.winner === null) {
    const check = canStop(s);
    if (check.ok) {
      s.winner = check.leader;
      s.stopped = true;
    }
  }
  return s;
}

/** Compare two players in the current standing, ignoring any winner. Negative means `a` is ahead. */
function compareLead(s: GameState, a: number, b: number): number {
  const pa = s.players[a];
  const pb = s.players[b];
  if (pa.legs !== pb.legs) return pb.legs - pa.legs;
  if (s.config.mode === 'x01') return pa.score - pb.score;
  if (pa.score !== pb.score) return pb.score - pa.score;
  if (s.config.mode === 'cricket') {
    const closed = (p: PlayerState) => CRICKET_NUMBERS.reduce((n, k) => n + p.marks[k], 0);
    return closed(pb) - closed(pa);
  }
  return 0;
}

/** Rounds every player has finished in the current leg. */
export function roundsInLeg(s: GameState): number {
  const n = s.turns.filter((t) => t.leg === s.leg).length;
  return Math.floor(n / s.players.length);
}

export type StopCheck = { ok: true; leader: number } | { ok: false; reason: string };

/**
 * Whether the match can be ended now with the leader as winner.
 * Everyone must have thrown the same number of turns in this leg, and one player must be ahead.
 */
export function canStop(s: GameState): StopCheck {
  if (s.winner !== null) return { ok: false, reason: 'The match is already over.' };
  if (s.turns.length === 0) return { ok: false, reason: 'Throw at least one round first.' };
  const starter = s.leg % s.players.length;
  if (s.turnDarts.length > 0 || s.current !== starter) {
    return { ok: false, reason: 'Finish the round first, so everyone has thrown the same number of turns.' };
  }
  const order = s.players.map((_, i) => i).sort((a, b) => compareLead(s, a, b));
  if (compareLead(s, order[0], order[1]) === 0) {
    return { ok: false, reason: 'Nobody is ahead yet. Play another round to break the tie.' };
  }
  return { ok: true, leader: order[0] };
}

function step(s: GameState, d: Dart) {
  const { config } = s;
  const p = s.players[s.current];
  s.turnDarts.push(d);
  let bust = false;
  let won = false;

  if (config.mode === 'x01') {
    const next = p.score - dartValue(d);
    const badFinish = config.doubleOut && (next === 1 || (next === 0 && d.m !== 2));
    if (next < 0 || badFinish) {
      bust = true;
      p.score = s.turnStart;
    } else {
      p.score = next;
      won = next === 0;
    }
  } else if (config.mode === 'cricket') {
    if (d.m > 0 && CRICKET_NUMBERS.includes(d.n)) {
      const had = p.marks[d.n];
      const closing = Math.min(d.m, 3 - had);
      const extra = d.m - closing;
      const open = s.players.some((o) => o !== p && o.marks[d.n] < 3);
      p.marks[d.n] = had + closing;
      s.turnMarks += closing;
      if (extra > 0 && open) {
        p.score += extra * d.n;
        s.turnMarks += extra;
      }
    }
    const closedAll = CRICKET_NUMBERS.every((n) => p.marks[n] >= 3);
    won = closedAll && s.players.every((o) => p.score >= o.score);
  } else {
    if (d.m > 0 && d.n === p.target) {
      s.turnMarks += 1;
      p.score += 1;
      if (p.target === 25) won = true;
      else p.target = p.target === 20 ? 25 : p.target + 1;
    }
  }

  if (!bust && !won && s.turnDarts.length < (s.config.dartsPerTurn ?? 3)) return;

  const scored =
    config.mode === 'x01' ? (bust ? 0 : s.turnStart - p.score) : config.mode === 'cricket' ? p.score - s.turnStart : s.turnMarks;
  s.turns.push({
    player: s.current,
    leg: s.leg,
    darts: s.turnDarts,
    scored,
    bust,
    before: s.turnStart,
    after: p.score,
    won,
    marks: s.turnMarks,
  });

  if (won) {
    p.legs += 1;
    if (p.legs >= config.legsToWin) {
      s.winner = s.current;
    } else {
      s.leg += 1;
      for (const q of s.players) Object.assign(q, freshLeg(config));
      s.current = s.leg % s.players.length;
    }
  } else {
    s.current = (s.current + 1) % s.players.length;
  }
  s.turnDarts = [];
  s.turnMarks = 0;
  s.turnStart = s.players[s.current].score;
}

/** Player indexes from first place to last. */
export function standings(s: GameState): number[] {
  const mode = s.config.mode;
  return s.players
    .map((_, i) => i)
    .sort((a, b) => {
      const pa = s.players[a];
      const pb = s.players[b];
      if (a === s.winner) return -1;
      if (b === s.winner) return 1;
      if (pa.legs !== pb.legs) return pb.legs - pa.legs;
      return mode === 'x01' ? pa.score - pb.score : pb.score - pa.score;
    });
}

export interface Badge {
  name: string;
  how: string;
}

export const BADGES: Record<string, Badge> = {
  ton80: { name: 'Ton 80', how: 'Scored 180 with three darts' },
  ninedarter: { name: 'Nine-darter', how: 'Won a 501 leg in nine darts' },
  bigfish: { name: 'Big fish', how: 'Checked out 170' },
  tonout: { name: 'Ton-plus finish', how: 'Checked out 100 or more' },
  hattrick: { name: 'Hat-trick', how: 'Three bulls in one turn' },
  shanghai: { name: 'Shanghai', how: 'Single, double and triple of one number in a turn' },
  whitehorse: { name: 'White horse', how: 'Three different triples in one cricket turn' },
  madhouse: { name: 'Madhouse', how: 'Finished on double 1' },
  breakfast: { name: 'Bed and breakfast', how: 'Scored 26 with 20, 5 and 1' },
};

export function turnBadges(t: Turn, config: MatchConfig, legDarts: number): string[] {
  const ids: string[] = [];
  const ds = t.darts;
  const full = ds.length === 3;
  if (full && ds.every((d) => d.n === 25 && d.m > 0)) ids.push('hattrick');
  if (full && ds[0].n !== 25 && ds.every((d) => d.n === ds[0].n) && [1, 2, 3].every((m) => ds.some((d) => d.m === m))) {
    ids.push('shanghai');
  }
  if (config.mode === 'x01' && !t.bust) {
    if (t.scored === 180) ids.push('ton80');
    const singles = ds
      .filter((d) => d.m === 1)
      .map((d) => d.n)
      .sort((a, b) => a - b);
    if (full && singles.join() === '1,5,20') ids.push('breakfast');
    if (t.won) {
      if (t.before === 170) ids.push('bigfish');
      else if (t.before >= 100) ids.push('tonout');
      const last = ds[ds.length - 1];
      if (last.n === 1 && last.m === 2) ids.push('madhouse');
      if (config.startScore === 501 && legDarts === 9) ids.push('ninedarter');
    }
  }
  if (config.mode === 'cricket' && full && ds.every((d) => d.m === 3 && CRICKET_NUMBERS.includes(d.n))) {
    if (new Set(ds.map((d) => d.n)).size === 3) ids.push('whitehorse');
  }
  return ids;
}

export interface MatchStats {
  darts: number;
  turns: number;
  points: number;
  /** x01 three-dart average. */
  avg: number;
  /** Highest single turn. */
  best: number;
  t100: number;
  t140: number;
  t180: number;
  /** Highest x01 checkout. */
  checkout: number;
  marks: number;
  /** Cricket marks per round. */
  mpr: number;
  /** Clock: share of darts that hit the target. */
  hitRate: number;
  badges: string[];
}

export function matchStats(s: GameState): MatchStats[] {
  const out: MatchStats[] = s.players.map(() => ({
    darts: 0,
    turns: 0,
    points: 0,
    avg: 0,
    best: 0,
    t100: 0,
    t140: 0,
    t180: 0,
    checkout: 0,
    marks: 0,
    mpr: 0,
    hitRate: 0,
    badges: [],
  }));
  const legDarts = new Map<string, number>();
  for (const t of s.turns) {
    const st = out[t.player];
    const key = `${t.leg}:${t.player}`;
    const inLeg = (legDarts.get(key) ?? 0) + t.darts.length;
    legDarts.set(key, inLeg);
    st.darts += t.darts.length;
    st.turns += 1;
    st.marks += t.marks;
    st.points += t.scored;
    st.best = Math.max(st.best, t.scored);
    if (s.config.mode === 'x01') {
      if (t.scored >= 100) st.t100 += 1;
      if (t.scored >= 140) st.t140 += 1;
      if (t.scored === 180) st.t180 += 1;
      if (t.won) st.checkout = Math.max(st.checkout, t.before);
    }
    st.badges.push(...turnBadges(t, s.config, inLeg));
  }
  for (const st of out) {
    st.avg = st.darts ? (st.points / st.darts) * 3 : 0;
    st.mpr = st.turns ? st.marks / st.turns : 0;
    st.hitRate = st.darts ? st.marks / st.darts : 0;
  }
  return out;
}
