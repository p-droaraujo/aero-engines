import { useRef, useState } from 'react';
import { t } from '../../i18n';

/** Panel width in px: never narrower than the natural size, never wide enough to crowd the stage. */
export const PANEL_MIN = 360, PANEL_MAX = 560, STAGE_MIN = 640;
const KEY = 'ps.panel';

/** The widest panel a window allows; the same rule as --panel-max in styles.css. */
export const panelMax = (windowW: number): number => Math.max(PANEL_MIN, Math.min(PANEL_MAX, windowW - STAGE_MIN));
export const clampPanel = (w: number, windowW: number): number => Math.round(Math.max(PANEL_MIN, Math.min(panelMax(windowW), w)));

function read(): number {
  try {
    const v = Number(localStorage.getItem(KEY));
    return v >= PANEL_MIN && v <= PANEL_MAX ? v : PANEL_MIN;
  } catch {
    return PANEL_MIN;
  }
}
const save = (w: number) => { try { localStorage.setItem(KEY, String(w)); } catch { /* not saved: acceptable */ } };
// a CSS variable, so a drag never re-renders the app; CSS clamps it again when the window shrinks
const apply = (w: number) => document.documentElement.style.setProperty('--panel', `${w}px`);
apply(read());

/**
 * The border between the stage and the panel: drag it, or use the arrow keys (Home and End for the
 * limits); double-click for the natural width. Remembered. Hidden where the two stack.
 */
export function PanelGrip() {
  const [w, setW] = useState(read);
  const from = useRef<{ x: number; w: number } | null>(null);
  const shown = clampPanel(w, innerWidth);
  const set = (next: number, keep = true) => {
    const c = clampPanel(next, innerWidth);
    apply(c);
    if (keep) { setW(c); save(c); }
    return c;
  };
  const width = (e: React.PointerEvent) => from.current!.w + from.current!.x - e.clientX;
  const end = (e: React.PointerEvent) => {
    if (!from.current) return;
    if (e.clientX !== from.current.x) set(width(e));
    from.current = null;
  };
  const key = (e: React.KeyboardEvent) => {
    const next = ({ ArrowLeft: shown + 20, ArrowRight: shown - 20, Home: PANEL_MIN, End: PANEL_MAX } as Record<string, number>)[e.key];
    if (next === undefined) return;
    e.preventDefault();
    e.stopPropagation();
    set(next);
  };
  return (
    <div
      className="panelgrip" role="separator" tabIndex={0} aria-orientation="vertical" aria-label={t.resizePanel}
      aria-valuemin={PANEL_MIN} aria-valuemax={panelMax(innerWidth)} aria-valuenow={shown}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        from.current = { x: e.clientX, w: shown };
      }}
      onPointerMove={(e) => { if (from.current) set(width(e), false); }}
      onPointerUp={end}
      onPointerCancel={end}
      onDoubleClick={() => set(PANEL_MIN)}
      onKeyDown={key}
    />
  );
}
