import { useEffect, useRef } from 'react';

const COLOURS = ['#E0AE4A', '#F2EAD7', '#C9372E', '#2E9B63', '#5BC0EB'];

/** One burst of paper when a match is won. Skipped for people who ask for less motion. */
export function Confetti() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const g = canvas.getContext('2d');
    if (!g) return;
    const w = (canvas.width = window.innerWidth);
    const h = (canvas.height = window.innerHeight);
    const bits = Array.from({ length: 140 }, () => ({
      x: w / 2 + (Math.random() - 0.5) * w * 0.3,
      y: h * 0.35,
      vx: (Math.random() - 0.5) * 16,
      vy: -Math.random() * 15 - 4,
      size: 5 + Math.random() * 7,
      spin: Math.random() * Math.PI,
      colour: COLOURS[Math.floor(Math.random() * COLOURS.length)],
    }));
    let frame = 0;
    let raf = 0;
    const tick = () => {
      g.clearRect(0, 0, w, h);
      for (const b of bits) {
        b.vy += 0.32;
        b.vx *= 0.99;
        b.x += b.vx;
        b.y += b.vy;
        b.spin += 0.2;
        g.save();
        g.translate(b.x, b.y);
        g.rotate(b.spin);
        g.globalAlpha = Math.max(0, 1 - frame / 170);
        g.fillStyle = b.colour;
        g.fillRect(-b.size / 2, -b.size / 4, b.size, b.size / 2);
        g.restore();
      }
      frame += 1;
      if (frame < 170) raf = requestAnimationFrame(tick);
      else g.clearRect(0, 0, w, h);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  return <canvas ref={ref} className="confetti" aria-hidden="true" />;
}
