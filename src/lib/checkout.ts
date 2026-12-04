import type { Dart } from './types';

const S = (n: number): Dart => ({ n, m: 1 });
const D = (n: number): Dart => ({ n, m: 2 });
const T = (n: number): Dart => ({ n, m: 3 });
const val = (d: Dart) => d.n * d.m;
const down = (from: number, to: number) => Array.from({ length: from - to + 1 }, (_, i) => from - i);

/** Doubles players like to leave, best first. 25 is the bull. */
const DOUBLES = [20, 16, 18, 12, 10, 8, 14, 6, 4, 2, 1, 25, 19, 17, 15, 13, 11, 9, 7, 5, 3].map(D);
const ANY_FINISH = [...down(20, 1).map(S), S(25), D(25), ...down(20, 1).map(T), ...down(20, 1).map(D)];
const SETUPS = [...down(20, 10).map(T), D(25), S(25), ...down(20, 1).map(S)];

/** The easiest single dart worth exactly `v`. */
function oneDart(v: number): Dart | null {
  if (v < 1) return null;
  if (v <= 20) return S(v);
  if (v === 25) return S(25);
  if (v === 50) return D(25);
  if (v % 3 === 0 && v / 3 <= 20) return T(v / 3);
  if (v % 2 === 0 && v / 2 <= 20) return D(v / 2);
  return null;
}

/** A way to finish `remaining` with the darts left this turn, or null if there isn't one. */
export function checkout(remaining: number, dartsLeft: number, doubleOut: boolean): Dart[] | null {
  if (remaining < (doubleOut ? 2 : 1) || remaining > (doubleOut ? 170 : 180)) return null;
  const finishers = doubleOut ? DOUBLES : ANY_FINISH;

  const direct = finishers.find((f) => val(f) === remaining);
  if (direct) return [direct];

  if (dartsLeft >= 2) {
    for (const f of finishers) {
      const first = oneDart(remaining - val(f));
      if (first) return [first, f];
    }
  }
  if (dartsLeft >= 3) {
    for (const a of SETUPS) {
      const rest = remaining - val(a);
      for (const f of finishers) {
        const second = oneDart(rest - val(f));
        if (second) return [a, second, f];
      }
    }
  }
  return null;
}
