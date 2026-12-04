import { useSyncExternalStore } from 'react';
import { doc, getDoc, onSnapshot, setDoc } from 'firebase/firestore';
import { firestore } from './firebase';
import { canStop, replay } from './engine';
import type { Dart, Data, Match, MatchConfig, Player, Settings } from './types';

/** Where data lived before Firestore. Copied up once, on first start. */
const LEGACY_KEY = 'dart-night:v1';

/** The single document that holds the whole app's state. Everyone shares it. */
const stateRef = doc(firestore, 'app', 'state');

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

let offline = typeof navigator !== 'undefined' && !navigator.onLine;

function setOffline(v: boolean) {
  if (offline === v) return;
  offline = v;
  notify();
}

// ---- Saving to Firestore ----
//
// The screen updates at once; the whole state document is written behind it. Firestore
// keeps a local copy, so a write made while offline is held and syncs when the
// connection is back — nothing entered is lost.

function save(next: Data) {
  data = next;
  notify();
  setDoc(stateRef, next).catch((e) => {
    // The write is still saved locally and will retry; just note it.
    console.error('Saving to Firestore failed', e);
  });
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

/** Load everything from Firestore. Call before the first render. Throws if it can't be reached. */
export async function initStore(): Promise<void> {
  const snap = await getDoc(stateRef);
  const existing = snap.exists() ? snap.data() : null;

  if (isData(existing)) {
    data = normalize(existing as Data);
  } else {
    // First run: start fresh, bringing over anything this browser had saved before Firestore.
    const legacy = readLegacy();
    data = legacy ?? blank();
    await setDoc(stateRef, data);
    if (legacy) {
      try {
        localStorage.setItem(`${LEGACY_KEY}:moved-to-firestore`, localStorage.getItem(LEGACY_KEY) ?? '');
        localStorage.removeItem(LEGACY_KEY);
      } catch {
        // Leaving the old copy in place is harmless.
      }
    }
  }
  notify();

  if (started) return;
  started = true;

  // Live updates: pick up changes made on another device the moment they land.
  onSnapshot(
    stateRef,
    (s) => {
      // Skip our own just-made writes echoing back; they already match what's on screen.
      if (s.metadata.hasPendingWrites) return;
      const d = s.exists() ? s.data() : null;
      if (!isData(d)) return;
      const fresh = normalize(d as Data);
      if (JSON.stringify(fresh) !== JSON.stringify(data)) {
        data = fresh;
        notify();
      }
    },
    (e) => console.error('Firestore stopped listening', e),
  );

  if (typeof window !== 'undefined') {
    window.addEventListener('online', () => setOffline(false));
    window.addEventListener('offline', () => setOffline(true));
  }
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function useData(): Data {
  return useSyncExternalStore(subscribe, () => data);
}

/** True while the connection is down, so changes are saved locally and waiting to sync. */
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
    save({ ...data, players: [...data.players, player] });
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
    save({ ...data, players });
    return null;
  },

  removePlayer(id: string) {
    const dropLive = !!data.live?.config.playerIds.includes(id);
    save({ ...data, live: dropLive ? null : data.live, players: data.players.filter((p) => p.id !== id) });
  },

  startMatch(config: MatchConfig) {
    const names = Object.fromEntries(
      config.playerIds.map((id) => [id, data.players.find((p) => p.id === id)?.name ?? 'Player']),
    );
    const live: Match = { id: uid(), config, startedAt: Date.now(), darts: [], names };
    const settings = { ...data.settings, last: config };
    save({ ...data, live, settings });
  },

  throwDart(d: Dart) {
    if (!data.live) return;
    const live = { ...data.live, darts: [...data.live.darts, d] };
    save({ ...data, live });
  },

  /** End the live match now, at the end of a round. The leader wins. Returns why it can't, or null. */
  stopLive(): string | null {
    const live = data.live;
    if (!live) return 'No match is being played.';
    const check = canStop(replay(live.config, live.darts));
    if (!check.ok) return check.reason;
    const next = { ...live, stopped: true };
    save({ ...data, live: next });
    return null;
  },

  undo() {
    if (!data.live) return;
    // Undoing an early finish carries the match on from where it was stopped.
    if (data.live.stopped) {
      const next = { ...data.live, stopped: false };
      save({ ...data, live: next });
      return;
    }
    if (data.live.darts.length === 0) return;
    const next = { ...data.live, darts: data.live.darts.slice(0, -1) };
    save({ ...data, live: next });
  },

  abandon() {
    save({ ...data, live: null });
  },

  /** Move the finished live match into history. */
  saveLive() {
    const live = data.live;
    if (!live) return;
    const state = replay(live.config, live.darts, live.stopped);
    if (state.winner === null) return;
    const done: Match = { ...live, finishedAt: Date.now(), winnerId: live.config.playerIds[state.winner] };
    save({ ...data, live: null, matches: [...data.matches, done] });
  },

  deleteMatch(id: string) {
    save({ ...data, matches: data.matches.filter((m) => m.id !== id) });
  },

  setSettings(patch: Partial<Settings>) {
    save({ ...data, settings: { ...data.settings, ...patch } });
  },

  exportJson(): string {
    return JSON.stringify(data, null, 2);
  },

  /** Replace everything with a backup. Returns an error message or null. */
  importJson(text: string): string | null {
    try {
      const d = JSON.parse(text);
      if (!isData(d)) return "That file isn't a Dart Night backup.";
      save(normalize(d));
      return null;
    } catch {
      return "That file couldn't be read. Pick a backup exported from Dart Night.";
    }
  },

  reset() {
    save(blank());
  },
};
