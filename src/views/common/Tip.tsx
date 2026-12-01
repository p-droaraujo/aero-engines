import { useLayoutEffect, useRef } from 'react';
import { useTip } from './tip';

const W = 300;

export function Tip() {
  const { open, title, body, anchor } = useTip();
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !open || !anchor) return;
    const h = el.offsetHeight;
    let left: number, top: number;
    if (anchor.kind === 'panel') {
      left = anchor.left - W - 12;
      top = Math.max(8, Math.min(innerHeight - h - 8, anchor.top - 8));
    } else if (anchor.kind === 'below') {
      const r = anchor.rect;
      left = Math.max(8, Math.min(innerWidth - W - 8, r.left));
      top = r.bottom + 8 + h > innerHeight ? r.top - h - 8 : r.bottom + 8;
    } else {
      left = Math.min(innerWidth - W - 10, anchor.x + 12);
      top = anchor.y - h - 10;
    }
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
  }, [open, anchor, title, body]);

  return (
    <div ref={ref} className={`tip${open ? ' on' : ''}`} role="tooltip">
      <b>{title}</b>
      {body}
    </div>
  );
}
