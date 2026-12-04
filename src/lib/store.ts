import { useSyncExternalStore } from 'react';
import { canStop, replay } from './engine';
import type { Dart, Data, Match, MatchConfig, Player, Settings } from './types';

/** Where data lived before the SQLite server. Copied to the server once, on first start. */
const LEGACY_KEY = 'dart-night:v1';

/** Flight colours handed to players in order. */
export const FLIGHTS = ['#F2C14E', '#5BC0EB', '#F78154', '#B8A1FF', '#7BD389', '#FF8FB1', '#EDEDED', '#4ED1C1'];

const blank = (): Data => ({
  version: 1,
  players: [],
  matches: [],
  live: null,
  settings: { caller: true, sound: true, input: 'board' },
});

function isData(d: unknown): d is Data {
  const x = d as Data;
  return !!x && Array.isArray(x.players) && Array.isArray(x.matches) && typeof x.settings === 'object';
}

const normalize = (d: Data): Data => ({ ...blank(), ...d, settings: { ...blank().settings, ...d.settings } });

let data = blank();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

// ---- Saving to the server ----
//
// The screen updates at once; writes go to the server in order behind it. If the server can't be
// reached, writes wait and are retried, so nothing entered is lost while it restarts.

interface Write {
  method: 'PUT' | 'DELETE';
  path: string;
  body?: unknown;
}

const queue: Write[] = [];
let flushing = false;
let offline = false;

async function request(method: string, path: string, body?: unknown): Promise<Response> {
  const res = await fetch(path, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status >= 500) throw new Error(`${method} ${path}: ${res.status}`);
  return res;
}

function setOffline(v: boolean) {
  if (offline === v) return;
  offline = v;
  notify();
}

async function flush() {
  if (flushing) return;
  flushing = true;
  while (queue.length) {
    const w = queue[0];
    try {
      const res = await request(w.method, w.path, w.body);
      if (!res.ok) console.error(`Server refused ${w.method} ${w.path}: ${res.status}`);
      queue.shift();
      setOffline(false);
    } catch {
      setOffline(true);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
  flushing = false;
}

function enqueue(w: Write) {
  // The first item may already be on its way. Behind it, a newer write to the same place replaces an older one.
  const last = queue[queue.length - 1];
  if (queue.length > 1 && last.method === w.method && last.path === w.path) queue[queue.length - 1] = w;
  else queue.push(w);
  void flush();
}

function set(next: Data, ...writes: Write[]) {
  data = next;
  writes.forEach(enqueue);
  notify();
}

const put = (path: string, body: unknown): Write => ({ method: 'PUT', path, body });
const del = (path: string): Write => ({ method: 'DELETE', path });
const enc = encodeURIComponent;

async function fetchData(): Promise<Data> {
  const res = await request('GET', '/api/data');
  if (!res.ok) throw new Error(`GET /api/data: ${res.status}`);
  const d = await res.json();
  if (!isData(d)) throw new Error('The server sent something that is not Dart Night data.');
  return normalize(d);
}

function readLegacy(): Data | null {
  try {
    const raw = localStorage.getItem(LEGACY_KEY);
    const d = raw ? JSON.parse(raw) : null;
    return isData(d) ? normalize(d) : null;
  } catch {
    return null;
  }
}

let started = false;

/** Load everything from the server. Call before the first render. Throws if the server can't be reached. */
export async function initStore(): Promise<void> {
  let d = await fetchData();
  const legacy = readLegacy();
  const empty = !d.players.length && !d.matches.length && !d.live;
  if (legacy && empty) {
    // First run against the server: bring over what this browser had saved.
    const res = await request('PUT', '/api/data', legacy);
    if (res.ok) {
      d = legacy;
      try {
        localStorage.setItem(`${LEGACY_KEY}:moved-to-sqlite`, localStorage.getItem(LEGACY_KEY) ?? '');
        localStorage.removeItem(LEGACY_KEY);
      } catch {
        // Leaving the old copy in place is harmless.
      }
    }
  }
  data = d;
  notify();

  if (started) return;
  started = true;

  // Pick up changes made on another device when this one comes back into view.
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState !== 'visible' || queue.length) return;
    try {
      const fresh = await fetchData();
      if (queue.length || JSON.stringify(fresh) === JSON.stringify(data)) return;
      data = fresh;
      notify();
    } catch {
      // Can't reach the server; keep what's on screen.
    }
  });

  window.addEventListener('beforeunload', (e) => {
    if (queue.length) e.preventDefault();
  });
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function useData(): Data {
  return useSyncExternalStore(subscribe, () => data);
}

/** True while changes are waiting because the server can't be reached. */
export function useOffline(): boolean {
  return useSyncExternalStore(subscribe, () => offline);
}

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export const actions = {
  /** Returns the new player, or a message saying why the name was refused. */
  addPlayer(rawName: string): Player | string {
    const name = rawName.trim().replace(/\s+/g, ' ');
    if (!name) return 'Type a name first.';
    if (data.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) return `${name} is already on the list.`;
    const used = new Set(data.players.map((p) => p.color));
    const color = FLIGHTS.find((c) => !used.has(c)) ?? FLIGHTS[data.players.length % FLIGHTS.length];
    const player: Player = { id: uid(), name, color, createdAt: Date.now() };
    set({ ...data, players: [...data.players, player] }, put(`/api/players/${enc(player.id)}`, player));
    return player;
  },

  updatePlayer(id: string, patch: Partial<Pick<Player, 'name' | 'color'>>): string | null {
    if (patch.name !== undefined) {
      const name = patch.name.trim().replace(/\s+/g, ' ');
      if (!name) return 'A player needs a name.';
      if (data.players.some((p) => p.id !== id && p.name.toLowerCase() === name.toLowerCase())) {
        return `${name} is already on the list.`;
      }
      patch = { ...patch, name };
    }
    const players = data.players.map((p) => (p.id === id ? { ...p, ...patch } : p));
    const player = players.find((p) => p.id === id);
    set({ ...data, players }, ...(player ? [put(`/api/players/${enc(id)}`, player)] : []));
    return null;
  },

  removePlayer(id: string) {
    const dropLive = !!data.live?.config.playerIds.includes(id);
    set(
      { ...data, live: dropLive ? null : data.live, players: data.players.filter((p) => p.id !== id) },
      ...(dropLive ? [put('/api/live', null)] : []),
      del(`/api/players/${enc(id)}`),
    );
  },

  startMatch(config: MatchConfig) {
    const names = Object.fromEntries(
      config.playerIds.map((id) => [id, data.players.find((p) => p.id === id)?.name ?? 'Player']),
    );
    const live: Match = { id: uid(), config, startedAt: Date.now(), darts: [], names };
    const settings = { ...data.settings, last: config };
    set({ ...data, live, settings }, put('/api/live', live), put('/api/settings', settings));
  },

  throwDart(d: Dart) {
    if (!data.live) return;
    const live = { ...data.live, darts: [...data.live.darts, d] };
    set({ ...data, live }, put('/api/live', live));
  },

  /** End the live match now, at the end of a round. The leader wins. Returns why it can't, or null. */
  stopLive(): string | null {
    const live = data.live;
    if (!live) return 'No match is being played.';
    const check = canStop(replay(live.config, live.darts));
    if (!check.ok) return check.reason;
    const next = { ...live, stopped: true };
    set({ ...data, live: next }, put('/api/live', next));
    return null;
  },

  undo() {
    if (!data.live) return;
    // Undoing an early finish carries the match on from where it was stopped.
    if (data.live.stopped) {
      const next = { ...data.live, stopped: false };
      set({ ...data, live: next }, put('/api/live', next));
      return;
    }
    if (data.live.darts.length === 0) return;
    const next = { ...data.live, darts: data.live.darts.slice(0, -1) };
    set({ ...data, live: next }, put('/api/live', next));
  },

  abandon() {
    set({ ...data, live: null }, put('/api/live', null));
  },

  /** Move the finished live match into history. */
  saveLive() {
    const live = data.live;
    if (!live) return;
    const state = replay(live.config, live.darts, live.stopped);
    if (state.winner === null) return;
    const done: Match = { ...live, finishedAt: Date.now(), winnerId: live.config.playerIds[state.winner] };
    // Save the match before clearing the live one, so an interruption can't lose it.
    set(
      { ...data, live: null, matches: [...data.matches, done] },
      put(`/api/matches/${enc(done.id)}`, done),
      put('/api/live', null),
    );
  },

  deleteMatch(id: string) {
    set({ ...data, matches: data.matches.filter((m) => m.id !== id) }, del(`/api/matches/${enc(id)}`));
  },

  setSettings(patch: Partial<Settings>) {
    const settings = { ...data.settings, ...patch };
    set({ ...data, settings }, put('/api/settings', settings));
  },

  exportJson(): string {
    return JSON.stringify(data, null, 2);
  },

  /** Replace everything with a backup. Returns an error message or null. */
  importJson(text: string): string | null {
    try {
      const d = JSON.parse(text);
      if (!isData(d)) return "That file isn't a Dart Night backup.";
      const next = normalize(d);
      set(next, put('/api/data', next));
      return null;
    } catch {
      return "That file couldn't be read. Pick a backup exported from Dart Night.";
    }
  },

  reset() {
    const next = blank();
    set(next, put('/api/data', next));
  },
};
