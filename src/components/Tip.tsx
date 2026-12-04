import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

interface Props {
  /** The explanation shown in the bubble. */
  text: string;
  /** What the explanation is about. Read by screen readers when the trigger is the "?" button. */
  about?: string;
  /** Wrap a word to make the word itself the trigger. Leave out for a small "?" button. */
  children?: ReactNode;
}

/**
 * A tooltip that opens on hover or keyboard focus, and on tap for touch screens.
 * The bubble goes in the browser's top layer so tables and dialogs can't clip it.
 */
export function Tip({ text, about, children }: Props) {
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLSpanElement>(null);
  const pinned = useRef(false);
  const [open, setOpen] = useState(false);
  const id = useId();

  useLayoutEffect(() => {
    const b = btn.current;
    const p = pop.current;
    if (!open || !b || !p) return;
    try {
      p.showPopover();
    } catch {
      // Older browser without the popover API: the bubble still shows, just not in the top layer.
    }
    const r = b.getBoundingClientRect();
    const w = p.offsetWidth;
    const h = p.offsetHeight;
    const left = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, window.innerWidth - w - 8));
    const below = r.bottom + 8;
    const top = below + h > window.innerHeight - 8 && r.top - h - 8 > 0 ? r.top - h - 8 : below;
    p.style.left = `${Math.round(left)}px`;
    p.style.top = `${Math.round(top)}px`;

    const close = () => {
      pinned.current = false;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      close();
    };
    const onDown = (e: PointerEvent) => {
      if (!b.contains(e.target as Node)) close();
    };
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('pointerdown', onDown, true);
    return () => {
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('pointerdown', onDown, true);
      try {
        p.hidePopover();
      } catch {
        // Already hidden.
      }
    };
  }, [open]);

  return (
    <span className="tip">
      <button
        ref={btn}
        type="button"
        className={children ? 'term' : 'tip-btn'}
        aria-label={children ? undefined : `What is ${about ?? 'this'}?`}
        aria-describedby={open ? id : undefined}
        onPointerEnter={(e) => e.pointerType === 'mouse' && setOpen(true)}
        onPointerLeave={(e) => e.pointerType === 'mouse' && !pinned.current && setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          pinned.current = false;
          setOpen(false);
        }}
        onClick={(e) => {
          e.stopPropagation();
          const closing = open && pinned.current;
          pinned.current = !closing;
          setOpen(!closing);
        }}
      >
        {children ?? '?'}
      </button>
      <span ref={pop} id={id} role="tooltip" popover="manual" className={'tip-pop' + (open ? ' is-open' : '')}>
        {text}
      </span>
    </span>
  );
}
