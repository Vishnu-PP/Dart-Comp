import { useState } from 'react';
import type { Dart, Mult } from '../lib/types';

const NUMBERS = Array.from({ length: 20 }, (_, i) => i + 1);
const MULTS: { m: Mult; label: string }[] = [
  { m: 1, label: 'Single' },
  { m: 2, label: 'Double' },
  { m: 3, label: 'Triple' },
];

/** Number pad for people who would rather type the dart than tap the board. */
export function Keypad({ onHit }: { onHit: (d: Dart) => void }) {
  const [mult, setMult] = useState<Mult>(1);
  const prefix = ['', '', 'D', 'T'][mult];

  function press(d: Dart) {
    onHit(d);
    setMult(1);
  }

  return (
    <div className="pad">
      <div className="seg-control" role="group" aria-label="Multiplier for the next dart">
        {MULTS.map(({ m, label }) => (
          <button key={m} type="button" aria-pressed={mult === m} onClick={() => setMult(m)}>
            {label}
          </button>
        ))}
      </div>
      <div className="pad-grid">
        {NUMBERS.map((n) => (
          <button key={n} type="button" className="pad-key" onClick={() => press({ n, m: mult })}>
            {prefix}
            {n}
          </button>
        ))}
      </div>
      <div className="pad-bulls">
        <button type="button" className="pad-key" onClick={() => press({ n: 25, m: 1 })}>
          25
        </button>
        <button type="button" className="pad-key is-bull" onClick={() => press({ n: 25, m: 2 })}>
          Bull
        </button>
      </div>
    </div>
  );
}
