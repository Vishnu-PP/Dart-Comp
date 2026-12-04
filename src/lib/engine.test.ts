import { describe, expect, it } from 'vitest';
import { checkout } from './checkout';
import { canStop, dartLabel, matchStats, replay, roundsInLeg } from './engine';
import { career } from './stats';
import type { Dart, Match, MatchConfig } from './types';

const S = (n: number): Dart => ({ n, m: 1 });
const D = (n: number): Dart => ({ n, m: 2 });
const T = (n: number): Dart => ({ n, m: 3 });
const MISS: Dart = { n: 0, m: 0 };
const BULL = D(25);

const base: MatchConfig = { mode: 'x01', startScore: 101, doubleOut: true, legsToWin: 1, playerIds: ['a', 'b'], stake: '' };

describe('x01', () => {
  it('takes scores off and passes the turn after three darts', () => {
    const s = replay({ ...base, startScore: 501 }, [T(20), T(20), T(20)]);
    expect(s.players[0].score).toBe(321);
    expect(s.current).toBe(1);
    expect(s.turns[0].scored).toBe(180);
  });

  it('busts when going below zero, leaving one, or finishing without a double', () => {
    const below = replay(base, [T(20), T(20)]);
    expect(below.players[0].score).toBe(101);
    expect(below.turns[0].bust).toBe(true);
    expect(below.current).toBe(1);

    const leavesOne = replay(base, [T(20), S(20), S(20)]);
    expect(leavesOne.players[0].score).toBe(101);
    expect(leavesOne.turns[0].bust).toBe(true);

    const singleFinish = replay({ ...base, startScore: 20 } as MatchConfig, [S(20)]);
    expect(singleFinish.winner).toBeNull();
    expect(singleFinish.turns[0].bust).toBe(true);
  });

  it('wins on a double and counts the bull as one', () => {
    const s = replay(base, [T(17), BULL]);
    expect(s.winner).toBe(0);
    expect(s.turns[0].won).toBe(true);
    expect(matchStats(s)[0].checkout).toBe(101);
  });

  it('allows any finish in straight out', () => {
    const s = replay({ ...base, doubleOut: false, startScore: 20 }, [S(20)]);
    expect(s.winner).toBe(0);
  });

  it('counts down from a custom starting score', () => {
    const s = replay({ ...base, startScore: 1001 }, [T(20), T(20), T(20)]);
    expect(s.players[0].score).toBe(821);
    expect(s.turns[0].before).toBe(1001);
    expect(s.current).toBe(1);
  });

  it('rotates the starter each leg and ends at the leg target', () => {
    const cfg = { ...base, startScore: 40, legsToWin: 2 };
    const oneLeg = replay(cfg, [D(20)]);
    expect(oneLeg.winner).toBeNull();
    expect(oneLeg.leg).toBe(1);
    expect(oneLeg.current).toBe(1);
    expect(oneLeg.players[0].score).toBe(40);
    const done = replay(cfg, [D(20), MISS, MISS, MISS, D(20)]);
    expect(done.winner).toBe(0);
  });

  it('awards badges', () => {
    const s = replay({ ...base, startScore: 501 }, [T(20), T(20), T(20), S(20), S(5), S(1)]);
    const st = matchStats(s);
    expect(st[0].badges).toContain('ton80');
    expect(st[1].badges).toContain('breakfast');
    const fish = matchStats(replay({ ...base, startScore: 170 }, [T(20), T(20), BULL]));
    expect(fish[0].badges).toContain('bigfish');
  });
});

describe('cricket', () => {
  const cfg: MatchConfig = { ...base, mode: 'cricket' };

  it('closes numbers and scores on ones the opponent has open', () => {
    const s = replay(cfg, [T(20), T(20), S(14)]);
    expect(s.players[0].marks[20]).toBe(3);
    expect(s.players[0].score).toBe(60);
    expect(s.turns[0].marks).toBe(6);
  });

  it('stops scoring once everyone has closed the number', () => {
    const s = replay(cfg, [T(20), MISS, MISS, T(20), MISS, MISS, T(20)]);
    expect(s.players[0].score).toBe(0);
  });

  it('wins when all are closed and points are level or ahead', () => {
    const all = [20, 19, 18, 17, 16, 15].flatMap((n) => [T(n)]);
    const darts: Dart[] = [];
    // Player a throws two numbers a turn then a miss, b always misses.
    for (let i = 0; i < 6; i += 2) darts.push(all[i], all[i + 1], MISS, MISS, MISS, MISS);
    darts.push(BULL, S(25));
    const s = replay(cfg, darts);
    expect(s.winner).toBe(0);
  });
});

describe('around the clock', () => {
  it('advances only on the target and finishes on the bull', () => {
    const cfg: MatchConfig = { ...base, mode: 'clock' };
    const s = replay(cfg, [S(1), T(2), S(5)]);
    expect(s.players[0].target).toBe(3);
    const darts: Dart[] = [];
    for (let n = 1; n <= 20; n++) {
      darts.push(S(n));
      if (n % 3 === 0) darts.push(MISS, MISS, MISS);
    }
    darts.push(S(25));
    expect(replay(cfg, darts).winner).toBe(0);
  });
});

describe('checkout', () => {
  const route = (r: number, left = 3) => checkout(r, left, true)?.map(dartLabel).join(' ') ?? null;

  it('finds standard finishes', () => {
    expect(route(170)).toBe('T20 T20 Bull');
    expect(route(100)).toBe('T20 D20');
    expect(route(40)).toBe('D20');
    expect(route(3)).toBe('1 D1');
    expect(route(2)).toBe('D1');
  });

  it('knows what cannot be finished', () => {
    expect(route(159)).toBeNull();
    expect(route(171)).toBeNull();
    expect(route(1)).toBeNull();
    expect(route(100, 1)).toBeNull();
  });

  it('only suggests routes that add up and end on a double', () => {
    for (let r = 2; r <= 170; r++) {
      const c = checkout(r, 3, true);
      if (!c) continue;
      expect(c.reduce((sum, d) => sum + d.n * d.m, 0)).toBe(r);
      expect(c[c.length - 1].m).toBe(2);
    }
  });
});

describe('career', () => {
  it('moves rating from loser to winner and tracks head to head', () => {
    const m: Match = { id: 'm1', config: { ...base, startScore: 40 }, startedAt: 1, finishedAt: 2, darts: [D(20)], names: {} };
    const book = career([m]);
    const a = book.byId.get('a')!;
    const b = book.byId.get('b')!;
    expect(a.wins).toBe(1);
    expect(a.rating).toBe(1012);
    expect(b.rating).toBe(988);
    expect(a.h2h.b).toEqual({ played: 1, wins: 1 });
    expect(a.hits['20x2']).toBe(1);
  });
});

describe('ending early', () => {
  const cfg: MatchConfig = { ...base, startScore: 501 };

  it('only allows stopping at the end of a full round', () => {
    expect(canStop(replay(cfg, [])).ok).toBe(false);
    // Player a has thrown, b has not.
    expect(canStop(replay(cfg, [T(20), T(20), T(20)])).ok).toBe(false);
    // Mid-turn for a in round two.
    expect(canStop(replay(cfg, [T(20), T(20), T(20), S(1), S(1), S(1), S(20)])).ok).toBe(false);
  });

  it('gives the win to the lowest score left in x01', () => {
    const darts = [T(20), T(20), T(20), S(1), S(1), S(1)];
    const check = canStop(replay(cfg, darts));
    expect(check).toEqual({ ok: true, leader: 0 });
    const s = replay(cfg, darts, true);
    expect(s.winner).toBe(0);
    expect(s.stopped).toBe(true);
    expect(roundsInLeg(s)).toBe(1);
  });

  it('refuses a stop when the leaders are level', () => {
    const darts = [S(20), S(20), S(20), S(20), S(20), S(20)];
    expect(canStop(replay(cfg, darts)).ok).toBe(false);
    expect(replay(cfg, darts, true).winner).toBeNull();
  });

  it('gives the win to the most points in cricket', () => {
    const c: MatchConfig = { ...base, mode: 'cricket' };
    const darts = [T(20), T(20), MISS, MISS, MISS, MISS];
    expect(replay(c, darts, true).winner).toBe(0);
  });

  it('counts a stopped match in the ratings', () => {
    const m: Match = { id: 'm', config: cfg, startedAt: 0, finishedAt: 1, darts: [S(1), S(1), S(1), T(20), T(20), T(20)], names: {}, stopped: true };
    const book = career([m]);
    expect(book.deltas.get('m')!.b).toBeGreaterThan(0);
  });
});
