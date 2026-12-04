import { useSyncExternalStore } from 'react';
import type { Dart } from './types';

/**
 * Auto-scoring input. The camera detector POSTs darts to /api/detect; the
 * server relays them over SSE (/api/events). This module holds the live
 * connection and decides, per dart, whether it's confident enough to add
 * automatically or should be offered for a one-tap confirm.
 *
 * It never writes the match itself -- the Game screen does that through its
 * own throwDart (so the caller, sound and turn logic all run). This module
 * just surfaces "here's a dart to add" and "here's one to confirm".
 */

export interface Proposed {
  id: number;
  n: number;
  m: number;
  confidence: number;
  source: string;
}

export interface DetectState {
  /** SSE connected to the server. */
  connected: boolean;
  /** Master switch -- when off, detected darts are ignored. */
  enabled: boolean;
  /** 'auto' adds confident darts hands-free; 'confirm' always asks first. */
  mode: 'auto' | 'confirm';
  /** Darts at/above this confidence are added automatically in 'auto' mode. */
  threshold: number;
  /** A low-confidence dart waiting for the user to confirm or correct. */
  pending: Proposed | null;
  /** A confident dart for the screen to throw. Cleared via consume(). */
  incoming: Proposed | null;
  /** Last dart we saw, for the status line. */
  last: Proposed | null;
}

let state: DetectState = {
  connected: false,
  enabled: true,
  mode: 'auto',
  threshold: 0.75,
  pending: null,
  incoming: null,
  last: null,
};

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());
function set(patch: Partial<DetectState>) {
  state = { ...state, ...patch };
  notify();
}

let idCounter = 0;
let source: EventSource | null = null;

function onDart(raw: unknown) {
  const d = raw as Partial<Proposed>;
  if (typeof d?.n !== 'number' || typeof d?.m !== 'number') return;
  const p: Proposed = {
    id: ++idCounter,
    n: d.n,
    m: d.m,
    confidence: typeof d.confidence === 'number' ? d.confidence : 1,
    source: typeof d.source === 'string' ? d.source : 'camera',
  };
  if (!state.enabled) {
    set({ last: p });
    return;
  }
  if (state.mode === 'auto' && p.confidence >= state.threshold) {
    set({ incoming: p, pending: null, last: p });
  } else {
    set({ pending: p, last: p });
  }
}

/** Open the SSE connection. Safe to call more than once (idempotent). */
export function startDetection() {
  if (source || typeof window === 'undefined') return;
  const es = new EventSource('/api/events');
  es.onopen = () => set({ connected: true });
  es.onerror = () => set({ connected: false }); // EventSource auto-reconnects
  es.addEventListener('dart', (e) => {
    try {
      onDart(JSON.parse((e as MessageEvent).data));
    } catch {
      /* ignore malformed */
    }
  });
  source = es;
}

export function stopDetection() {
  source?.close();
  source = null;
  set({ connected: false });
}

/** The screen calls this to take a confident dart and throw it. */
export function consumeIncoming(): Dart | null {
  const p = state.incoming;
  if (!p) return null;
  set({ incoming: null });
  return { n: p.n, m: p.m as Dart['m'] };
}

/** Take the pending (low-confidence) dart to add it as-is. */
export function confirmPending(): Dart | null {
  const p = state.pending;
  if (!p) return null;
  set({ pending: null });
  return { n: p.n, m: p.m as Dart['m'] };
}

/** Drop the pending dart (a miss, a bounce-out, or the user will key it in). */
export function dismissPending() {
  set({ pending: null });
}

/** Clear a pending proposal because the user entered a dart by hand. */
export function clearPendingForManual() {
  if (state.pending || state.incoming) set({ pending: null, incoming: null });
}

export const detectConfig = {
  setEnabled: (enabled: boolean) => set({ enabled, pending: enabled ? state.pending : null }),
  setMode: (mode: DetectState['mode']) => set({ mode }),
  setThreshold: (threshold: number) => set({ threshold }),
};

/** Dev/manual helper: post a dart as if the camera saw it. */
export async function simulateDart(n: number, m: number, confidence = 1) {
  await fetch('/api/detect', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ n, m, confidence, source: 'simulate' }),
  });
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function useDetection(): DetectState {
  return useSyncExternalStore(subscribe, () => state);
}
