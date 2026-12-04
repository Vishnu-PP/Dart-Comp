import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { Data, Match, Player, Settings } from '../src/lib/types';

const DEFAULT_SETTINGS: Settings = { caller: true, sound: true, input: 'board' };

const SCHEMA = `
CREATE TABLE IF NOT EXISTS players (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  color      TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS matches (
  id          TEXT PRIMARY KEY,
  mode        TEXT NOT NULL,
  started_at  INTEGER NOT NULL,
  finished_at INTEGER,
  winner_id   TEXT,
  stopped     INTEGER NOT NULL DEFAULT 0,
  config      TEXT NOT NULL,  -- MatchConfig as JSON
  names       TEXT NOT NULL,  -- { playerId: name } as JSON
  darts       TEXT NOT NULL   -- Dart[] as JSON
);
-- The match being played right now. At most one row.
CREATE TABLE IF NOT EXISTS live (
  id    INTEGER PRIMARY KEY CHECK (id = 1),
  match TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (
  id    INTEGER PRIMARY KEY CHECK (id = 1),
  value TEXT NOT NULL
);
`;

interface MatchRow {
  id: string;
  started_at: number;
  finished_at: number | null;
  winner_id: string | null;
  stopped: number;
  config: string;
  names: string;
  darts: string;
}

function rowToMatch(r: MatchRow): Match {
  const m: Match = {
    id: r.id,
    config: JSON.parse(r.config),
    startedAt: r.started_at,
    darts: JSON.parse(r.darts),
    names: JSON.parse(r.names),
  };
  if (r.finished_at !== null) m.finishedAt = r.finished_at;
  if (r.winner_id !== null) m.winnerId = r.winner_id;
  if (r.stopped) m.stopped = true;
  return m;
}

export type Db = ReturnType<typeof openDb>;

/** Open (and create if needed) the SQLite file. Pass ':memory:' for a throwaway database. */
export function openDb(file: string) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;');
  db.exec(SCHEMA);

  const q = {
    players: db.prepare('SELECT id, name, color, created_at FROM players ORDER BY rowid'),
    matches: db.prepare('SELECT * FROM matches ORDER BY rowid'),
    live: db.prepare('SELECT match FROM live WHERE id = 1'),
    settings: db.prepare('SELECT value FROM settings WHERE id = 1'),
    putPlayer: db.prepare(
      `INSERT INTO players (id, name, color, created_at) VALUES (?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET name = excluded.name, color = excluded.color`,
    ),
    deletePlayer: db.prepare('DELETE FROM players WHERE id = ?'),
    putMatch: db.prepare(
      `INSERT INTO matches (id, mode, started_at, finished_at, winner_id, stopped, config, names, darts)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET
         mode = excluded.mode, started_at = excluded.started_at, finished_at = excluded.finished_at,
         winner_id = excluded.winner_id, stopped = excluded.stopped, config = excluded.config,
         names = excluded.names, darts = excluded.darts`,
    ),
    deleteMatch: db.prepare('DELETE FROM matches WHERE id = ?'),
    putLive: db.prepare('INSERT INTO live (id, match) VALUES (1, ?) ON CONFLICT (id) DO UPDATE SET match = excluded.match'),
    clearLive: db.prepare('DELETE FROM live'),
    putSettings: db.prepare(
      'INSERT INTO settings (id, value) VALUES (1, ?) ON CONFLICT (id) DO UPDATE SET value = excluded.value',
    ),
  };

  function tx<T>(fn: () => T): T {
    db.exec('BEGIN');
    try {
      const out = fn();
      db.exec('COMMIT');
      return out;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }

  const api = {
    read(): Data {
      const players = (q.players.all() as unknown as { id: string; name: string; color: string; created_at: number }[]).map(
        (r): Player => ({ id: r.id, name: r.name, color: r.color, createdAt: r.created_at }),
      );
      const matches = (q.matches.all() as unknown as MatchRow[]).map(rowToMatch);
      const liveRow = q.live.get() as { match: string } | undefined;
      const settingsRow = q.settings.get() as { value: string } | undefined;
      return {
        version: 1,
        players,
        matches,
        live: liveRow ? JSON.parse(liveRow.match) : null,
        settings: { ...DEFAULT_SETTINGS, ...(settingsRow ? JSON.parse(settingsRow.value) : {}) },
      };
    },

    putPlayer(p: Player) {
      q.putPlayer.run(p.id, p.name, p.color, p.createdAt);
    },

    deletePlayer(id: string) {
      q.deletePlayer.run(id);
    },

    putMatch(m: Match) {
      q.putMatch.run(
        m.id,
        m.config.mode,
        m.startedAt,
        m.finishedAt ?? null,
        m.winnerId ?? null,
        m.stopped ? 1 : 0,
        JSON.stringify(m.config),
        JSON.stringify(m.names),
        JSON.stringify(m.darts),
      );
    },

    deleteMatch(id: string) {
      q.deleteMatch.run(id);
    },

    setLive(m: Match | null) {
      if (m) q.putLive.run(JSON.stringify(m));
      else q.clearLive.run();
    },

    setSettings(s: Settings) {
      q.putSettings.run(JSON.stringify(s));
    },

    /** Replace everything (restore from backup, or start over). */
    replace(d: Data) {
      tx(() => {
        db.exec('DELETE FROM players; DELETE FROM matches; DELETE FROM live; DELETE FROM settings;');
        d.players.forEach(api.putPlayer);
        d.matches.forEach(api.putMatch);
        api.setLive(d.live);
        api.setSettings(d.settings);
      });
    },

    close() {
      db.close();
    },
  };
  return api;
}
