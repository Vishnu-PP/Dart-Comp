import { useRef, useState, type MouseEvent } from 'react';
import type { Dart, Mult } from '../lib/types';

/** Numbers clockwise from the top of a standard board. */
export const ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];

// Proportions measured from the reference board photo (thin double ring, narrow triple ring, small bull).
const R = { bull: 11, outerBull: 23, tripleIn: 108, tripleOut: 120, doubleIn: 177, doubleOut: 190, numbers: 209, edge: 226 };

const round = (v: number) => Math.round(v * 100) / 100;
function polar(r: number, deg: number): [number, number] {
  const a = (deg * Math.PI) / 180;
  return [round(r * Math.cos(a)), round(r * Math.sin(a))];
}
function sector(r1: number, r2: number, a1: number, a2: number) {
  const [x1, y1] = polar(r2, a1);
  const [x2, y2] = polar(r2, a2);
  const [x3, y3] = polar(r1, a2);
  const [x4, y4] = polar(r1, a1);
  return `M${x1} ${y1}A${r2} ${r2} 0 0 1 ${x2} ${y2}L${x3} ${y3}A${r1} ${r1} 0 0 0 ${x4} ${y4}Z`;
}

/** Where to draw a dart when we only know the segment, not the exact tap. */
function centre(d: Dart): [number, number] | null {
  if (d.m === 0) return null;
  if (d.n === 25) return d.m === 2 ? [0, 0] : [0, 17];
  const angle = -90 + ORDER.indexOf(d.n) * 18;
  const r = d.m === 3 ? (R.tripleIn + R.tripleOut) / 2 : d.m === 2 ? (R.doubleIn + R.doubleOut) / 2 : (R.tripleOut + R.doubleIn) / 2;
  return polar(r, angle);
}

interface Props {
  /** Leave out to make the board read-only. */
  onHit?: (d: Dart) => void;
  /** Darts thrown this turn, drawn as markers. */
  turnDarts?: Dart[];
  /** Hit counts keyed `${n}x${m}`. Switches the board to heat colours. */
  heat?: Record<string, number>;
  /** Numbers to fade back, such as ones that don't count in cricket. */
  dim?: (n: number) => boolean;
  /** A number to ring, such as the next target in around the clock. */
  target?: number;
}

interface Piece {
  key: string;
  n: number;
  m: Mult;
  d: string;
  base: string;
}

const PIECES: Piece[] = ORDER.flatMap((n, i) => {
  const a1 = -99 + i * 18;
  const a2 = a1 + 18;
  const dark = i % 2 === 0;
  const single = dark ? 'var(--board-blue)' : 'var(--board-cream)';
  const ring = dark ? 'var(--board-cream)' : 'var(--board-red)';
  return [
    { key: `${n}-in`, n, m: 1 as Mult, d: sector(R.outerBull, R.tripleIn, a1, a2), base: single },
    { key: `${n}-t`, n, m: 3 as Mult, d: sector(R.tripleIn, R.tripleOut, a1, a2), base: ring },
    { key: `${n}-out`, n, m: 1 as Mult, d: sector(R.tripleOut, R.doubleIn, a1, a2), base: single },
    { key: `${n}-d`, n, m: 2 as Mult, d: sector(R.doubleIn, R.doubleOut, a1, a2), base: ring },
  ];
});

export function Dartboard({ onHit, turnDarts = [], heat, dim, target }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const taps = useRef<{ x: number; y: number; n: number; m: Mult }[]>([]);
  const [flash, setFlash] = useState<string | null>(null);
  const max = heat ? Math.max(1, ...Object.values(heat)) : 1;

  function fill(base: string, n: number, m: Mult) {
    if (!heat) return { fill: base, opacity: dim?.(n) ? 0.28 : 1 };
    const count = heat[`${n}x${m}`] ?? 0;
    return { fill: 'var(--brass)', opacity: count ? 0.14 + 0.86 * Math.pow(count / max, 0.6) : 0.05 };
  }

  function hit(e: MouseEvent, key: string, n: number, m: Mult) {
    if (!onHit) return;
    const pt = svg.current?.createSVGPoint();
    const ctm = svg.current?.getScreenCTM();
    if (pt && ctm) {
      pt.x = e.clientX;
      pt.y = e.clientY;
      const p = pt.matrixTransform(ctm.inverse());
      taps.current[turnDarts.length] = { x: p.x, y: p.y, n, m };
    }
    setFlash(key);
    window.setTimeout(() => setFlash((f) => (f === key ? null : f)), 260);
    onHit({ n, m });
  }

  const markers = turnDarts.map((d, i) => {
    const tap = taps.current[i];
    if (tap && tap.n === d.n && tap.m === d.m) return [tap.x, tap.y] as [number, number];
    return centre(d);
  });

  const cls = (key: string) => 'seg' + (flash === key ? ' is-hit' : '');
  const describe = (n: number, m: Mult) => {
    const name = n === 25 ? (m === 2 ? 'Bull' : 'Outer bull') : `${['', 'Single', 'Double', 'Triple'][m]} ${n}`;
    if (!heat) return `${name}, ${n * m} points`;
    const count = heat[`${n}x${m}`] ?? 0;
    return `${name}: hit ${count} ${count === 1 ? 'time' : 'times'}`;
  };
  const targetIndex = target && target !== 25 ? ORDER.indexOf(target) : -1;

  return (
    <svg
      ref={svg}
      className={'board' + (onHit ? ' is-live' : '') + (heat ? ' is-heat' : '')}
      viewBox={`${-R.edge} ${-R.edge} ${R.edge * 2} ${R.edge * 2}`}
      role="img"
      aria-label={heat ? 'Board shaded by how often each segment was hit' : 'Dartboard. Tap where the dart landed.'}
    >
      <defs>
        <pattern id="board-pores" width="4.2" height="4.2" patternUnits="userSpaceOnUse">
          <circle cx="2.1" cy="2.1" r="1.05" fill="#0b1420" opacity="0.55" />
        </pattern>
      </defs>
      <circle r={R.edge} fill="var(--board-rim)" />
      {heat && <circle r={R.doubleOut} fill="var(--baize-deep)" />}
      {PIECES.map((p) => (
        <path key={p.key} d={p.d} className={cls(p.key)} {...fill(p.base, p.n, p.m)} onClick={(e) => hit(e, p.key, p.n, p.m)}>
          <title>{describe(p.n, p.m)}</title>
        </path>
      ))}
      <circle r={R.outerBull} className={cls('ob')} {...fill('var(--board-blue)', 25, 1)} onClick={(e) => hit(e, 'ob', 25, 1)}>
        <title>{describe(25, 1)}</title>
      </circle>
      <circle r={R.bull} className={cls('ib')} {...fill('var(--board-red)', 25, 2)} onClick={(e) => hit(e, 'ib', 25, 2)}>
        <title>{describe(25, 2)}</title>
      </circle>

      {!heat && <circle r={R.doubleOut} fill="url(#board-pores)" pointerEvents="none" />}

      {targetIndex >= 0 && (
        <path className="board-target" d={sector(R.outerBull, R.doubleOut, -99 + targetIndex * 18, -81 + targetIndex * 18)} />
      )}
      {target === 25 && <circle className="board-target" r={R.outerBull} />}

      {ORDER.map((n, i) => {
        const [x, y] = polar(R.numbers, -90 + i * 18);
        return (
          <g key={n}><circle cx={x} cy={y} r={14} className="board-disc" /><text x={x} y={y} className={'board-num' + (dim?.(n) && !heat ? ' is-dim' : '') + (target === n ? ' is-target' : '')}>
            {n}
          </text></g>
        );
      })}

      {markers.map((m, i) =>
        m ? (
          <g key={i} className="board-dart" transform={`translate(${round(m[0])} ${round(m[1])})`}>
            <g className="dart-fly">
              <g className="dart-body" transform="rotate(35)">
                <ellipse className="dart-shadow" cx="9" cy="3" rx="10" ry="2.5" transform="rotate(-35)" />
                <path className="dart-nib" d="M0 0L-1.4 -10H1.4Z" />
                <path className="dart-barrel" d="M-3 -10H3L3.6 -16L3 -28H-3L-3.6 -16Z" />
                <path className="dart-grip" d="M-3.3 -13H3.3M-3.5 -16H3.5M-3.3 -19H3.3" />
                <rect className="dart-shaft" x="-1.3" y="-40" width="2.6" height="12" />
                <path className="dart-flight" d="M0 -38L-9 -50L-6 -60L0 -54L6 -60L9 -50Z" />
                <path className="dart-flight-edge" d="M0 -38V-56" />
              </g>
            </g>
            <circle className="dart-badge" cx="-10" cy="8" r="6.5" />
            <text x="-10" y="8">{i + 1}</text>
          </g>
        ) : null,
      )}
    </svg>
  );
}
