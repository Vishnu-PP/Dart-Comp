import { describe, expect, it } from 'vitest';
import type { Data, Match } from '../src/lib/types';
import { openDb } from './db.ts';

const match = (id: string, extra: Partial<Match> = {}): Match => ({
  id,
  config: { mode: 'x01', startScore: 501, doubleOut: true, legsToWin: 1, playerIds: ['a', 'b'], stake: '' },
  startedAt: 1,
  darts: [{ n: 20, m: 3 }, { n: 0, m: 0 }],
  names: { a: 'Ann', b: 'Bob' },
  ...extra,
});

describe('sqlite store', () => {
  it('starts empty with default settings', () => {
    const db = openDb(':memory:');
    expect(db.read()).toEqual({
      version: 1,
      players: [],
      matches: [],
      live: null,
      settings: { caller: true, sound: true, input: 'board' },
    });
  });

  it('keeps players in the order added and updates in place', () => {
    const db = openDb(':memory:');
    db.putPlayer({ id: 'b', name: 'Bob', color: '#000', createdAt: 2 });
    db.putPlayer({ id: 'a', name: 'Ann', color: '#fff', createdAt: 1 });
    db.putPlayer({ id: 'b', name: 'Robert', color: '#111', createdAt: 2 });
    expect(db.read().players.map((p) => p.name)).toEqual(['Robert', 'Ann']);
    db.deletePlayer('b');
    expect(db.read().players.map((p) => p.id)).toEqual(['a']);
  });

  it('round-trips matches, live match and settings', () => {
    const db = openDb(':memory:');
    const done = match('m1', { finishedAt: 5, winnerId: 'a', stopped: true });
    const plain = match('m2');
    db.putMatch(done);
    db.putMatch(plain);
    db.setLive(match('live'));
    db.setSettings({ caller: false, sound: true, input: 'pad' });
    const d = db.read();
    expect(d.matches).toEqual([done, plain]);
    expect(d.live).toEqual(match('live'));
    expect(d.settings.input).toBe('pad');
    db.setLive(null);
    db.deleteMatch('m1');
    expect(db.read().live).toBeNull();
    expect(db.read().matches.map((m) => m.id)).toEqual(['m2']);
  });

  it('replaces everything at once', () => {
    const db = openDb(':memory:');
    db.putPlayer({ id: 'x', name: 'Old', color: '#000', createdAt: 1 });
    const backup: Data = {
      version: 1,
      players: [{ id: 'a', name: 'Ann', color: '#fff', createdAt: 1 }],
      matches: [match('m1', { finishedAt: 3, winnerId: 'a' })],
      live: null,
      settings: { caller: true, sound: false, input: 'board' },
    };
    db.replace(backup);
    expect(db.read()).toEqual(backup);
  });
});
