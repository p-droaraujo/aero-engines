import { Component, lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { MESSAGES, shown } from '../content';
import { effectiveOf, engineOf, inputsOf, isFlying, itemOf, useApp } from '../navigator';
import { fmt } from '../lib/format';
import { useGrow } from '../lib/motion';
import { fq, fv, quantityOfUnit } from '../lib/units';
import { t } from '../i18n';
import { Toolbar } from './toolbar/Toolbar';
import { ChartBox } from './charts/axes';
import { PanelGrip } from './panel/PanelGrip';

/** The 3D scene is its own chunk (plain Three.js), loaded after the page so the first paint stays light. */
const EngineScene = lazy(() => import('./scene/EngineScene'));
/** The charts are another, fetched with the scene. The chart box appears once they are here, never empty. */
type ChartsView = typeof import('./charts/Charts').default;
let Charts: ChartsView | null = null;
const loadCharts = () => import('./charts/Charts').then((m) => { Charts = m.default; });

class WebGLBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <div className="fallback">{t.noWebgl}</div> : this.props.children;
  }
}

const INSET_W = 360, INSET_MIN_W = 300, INSET_MIN_H = 200, INSET_KEY = 'ps.inset2';
type Size = { w: number; h: number | null };
const NATURAL: Size = { w: INSET_W, h: null };
function readSize(): Size {
  try {
    const v = JSON.parse(localStorage.getItem(INSET_KEY) ?? 'null');
    return v && v.w >= INSET_MIN_W ? { w: v.w, h: v.h ?? null } : NATURAL;
  } catch {
    return NATURAL;
  }
}
const save = (s: Size) => { try { localStorage.setItem(INSET_KEY, JSON.stringify(s)); } catch { /* not saved: acceptable */ } };

/**
 * The chart panel. A grip on its free corner (top right; the panel sits bottom left) resizes it in
 * both directions: drag, arrow keys (← → width, ↑ ↓ height), double-click or Home for the natural
 * size. Charts draw at the real pixel size (text keeps its size) and share the height. Remembered.
 */
function Inset({ ready }: { ready: boolean }) {
  const kind = useApp((s) => itemOf(s).scene.inset);
  const picked = useApp((s) => s.picked);
  const [size, setSize] = useState(readSize);
  const [lifted, setLifted] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  /** limits: inside the stage, below the HUD line; past the toolbar's left edge the panel rises above it */
  const limits = () => {
    const el = box.current, stage = el?.parentElement, tools = stage?.querySelector<HTMLElement>('.tools');
    if (!el || !stage) return { maxW: 1e4, maxH: 1e4, liftAt: 1e4 };
    const lift = tools ? tools.offsetHeight + 12 : 0;
    return { maxW: stage.clientWidth - 56, maxH: stage.clientHeight - 28 - lift - 64, liftAt: tools ? tools.offsetLeft - el.offsetLeft - 12 : 1e4 };
  };
  const clamp = (s: Size): Size => {
    const L = limits();
    return {
      w: Math.round(Math.max(INSET_MIN_W, Math.min(L.maxW, s.w))),
      h: s.h === null ? null : Math.round(Math.max(INSET_MIN_H, Math.min(L.maxH, s.h))),
    };
  };
  const commit = (s: Size) => { const c = clamp(s); setSize(c); save(c); };
  useLayoutEffect(() => { setLifted(size.w > limits().liftAt); });
  // the stage changes width with the window and the side panel: fit the remembered size to it again
  const open = !!kind && !picked && ready;
  useGrow(box, open);
  useEffect(() => {
    const stage = box.current?.parentElement;
    if (!open || !stage) return;
    const ro = new ResizeObserver(() => { if (stage.clientWidth) setSize(clamp(readSize())); });
    ro.observe(stage);
    return () => ro.disconnect();
  }, [open, kind]);

  const drag = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    const x0 = e.clientX, y0 = e.clientY, w0 = size.w, h0 = size.h ?? box.current?.offsetHeight ?? 300;
    let last = size;
    const move = (m: PointerEvent) => {
      // the corner moves right (wider) and up (taller)
      last = clamp({ w: w0 + m.clientX - x0, h: h0 + y0 - m.clientY });
      setSize(last);
    };
    const up = () => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      save(last);
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
  };
  const key = (e: React.KeyboardEvent) => {
    const h = size.h ?? box.current?.offsetHeight ?? 300;
    const next: Record<string, Size> = {
      ArrowRight: { w: size.w + 40, h: size.h }, ArrowLeft: { w: size.w - 40, h: size.h },
      ArrowUp: { w: size.w, h: h + 40 }, ArrowDown: { w: size.w, h: h - 40 }, Home: NATURAL,
    };
    const n = next[e.key];
    if (n) { e.preventDefault(); e.stopPropagation(); commit(n); }
  };

  if (!kind || !open || !Charts) return null;
  // inner box: panel minus padding (10 + 8 vertical, 12 + 12 horizontal) and borders
  const inner = { w: size.w - 26, h: size.h === null ? null : size.h - 20 };
  return (
    <div className="inset" ref={box} style={{ width: size.w, height: size.h ?? undefined, bottom: lifted ? 'var(--inset-lift)' : undefined }}>
      <button className="grip" aria-label={t.resizeChart} data-tip={t.resizeChart} onPointerDown={drag} onDoubleClick={() => commit(NATURAL)} onKeyDown={key}>
        <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 1h8v8M7 1h4v4" /></svg>
      </button>
      <ChartBox.Provider value={inner}><Charts kind={kind} /></ChartBox.Provider>
    </div>
  );
}

function Status() {
  const why = useApp((s) => s.results.why);
  const flying = useApp(isFlying);
  if (!why) return null;
  return <div className="status" role="status">{(flying && t.fly.why[why]) || MESSAGES[why]}</div>;
}

function Hud() {
  const engine = useApp(engineOf);
  const design = useApp(inputsOf), flying = useApp(isFlying), results = useApp((s) => s.results);
  const inputs = useMemo(() => effectiveOf(useApp.getState()), [design, flying, results]);
  const cycle = useApp((s) => s.cycle);
  // options read as their tag when on and drop out when off; controls they hide drop out too
  const meta = engine.controls
    .filter((c) => shown(c, inputs) && !c.fig && !(c.toggle && inputs[c.k] !== 1))
    .map((c) => {
      if (c.toggle) return t.axisLabel[c.k] ?? c.k;
      const q = quantityOfUnit(c.unit), v = inputs[c.k] ?? 0;
      return `${t.axisLabel[c.k] ?? c.k} ${q ? fv(q, v, c.digits) : fmt(v, c.digits)}`;
    })
    .join(' · ');
  return (
    <>
      <div className="hud-meta" style={{ left: 36, top: 16 }}>{t.hud(fq('h', inputs.h, 1).toUpperCase(), cycle === 'real')}{flying && ` · ${t.fly.hud(fmt(design.M0, 2), fq('h', design.h, 1).toUpperCase())}`}</div>
      <div className="hud-meta num" style={{ right: 36, top: 16 }}>{meta}</div>
    </>
  );
}

const BRACKETS: React.CSSProperties[] = [
  { left: 12, top: 12, borderLeftWidth: 1.5, borderTopWidth: 1.5 },
  { right: 12, top: 12, borderRightWidth: 1.5, borderTopWidth: 1.5 },
  { left: 12, bottom: 12, borderLeftWidth: 1.5, borderBottomWidth: 1.5 },
  { right: 12, bottom: 12, borderRightWidth: 1.5, borderBottomWidth: 1.5 },
];

export function Stage() {
  const grid = useApp((s) => s.view.grid);
  // the scene chunk loads only once an engine has been shown: opening Theory never downloads Three.js
  const mode = useApp((s) => s.mode);
  const [seen, setSeen] = useState(mode === 'engine');
  useEffect(() => { if (mode === 'engine') setSeen(true); }, [mode]);
  const [ready, setReady] = useState(Charts !== null);
  useEffect(() => { if (seen && !ready) void loadCharts().then(() => setReady(true)); }, [seen]);
  const hasCasing = useApp((s) => 'casing' in engineOf(s).parts);
  return (
    <div className="stage">
      <div className={`bg-grid${grid ? '' : ' off'}`} />
      <WebGLBoundary>
        <Suspense fallback={null}>
          {seen && <EngineScene />}
        </Suspense>
      </WebGLBoundary>
      {BRACKETS.map((s, i) => <div key={i} className="bracket" style={s} />)}
      <Hud />
      <Status />
      <Inset ready={ready} />
      <Toolbar hasCasing={hasCasing} />
      <PanelGrip />
    </div>
  );
}
