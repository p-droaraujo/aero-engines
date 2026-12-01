import { Component, lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { MESSAGES } from '../content';
import { engineOf, inputsOf, itemOf, useApp } from '../navigator';
import { fmt } from '../lib/format';
import { t } from '../shell/i18n';
import { SweepCharts } from './charts/SweepChart';
import { TsChart } from './charts/TsChart';
import { Toolbar } from './toolbar/Toolbar';
import { ChartWidth } from './charts/axes';

/** The 3D scene is its own chunk (Three.js + R3F), loaded after the page (§2.4 first load). */
const EngineScene = lazy(() => import('./scene/EngineScene'));

class WebGLBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <div className="fallback">{t.noWebgl}</div> : this.props.children;
  }
}

const INSET_W = 360, INSET_MIN = 300, INSET_KEY = 'ps.inset';
const readWidth = () => {
  try { const v = Number(localStorage.getItem(INSET_KEY)); return v >= INSET_MIN ? v : INSET_W; } catch { return INSET_W; }
};

/**
 * The chart panel. A grip on its free corner (top right; the panel sits bottom left) resizes it:
 * drag, arrow keys, double-click for the normal size. The SVG scales through its viewBox, and the
 * size is remembered.
 */
function Inset() {
  const kind = useApp((s) => itemOf(s).scene.inset);
  const picked = useApp((s) => s.picked);
  const [w, setW] = useState(readWidth);
  const box = useRef<HTMLDivElement>(null);

  /** widest the panel may be: inside the stage; past the toolbar's left edge it rises above the toolbar */
  const clamp = (want: number) => {
    const el = box.current, stage = el?.parentElement;
    if (!el || !stage) return Math.max(INSET_MIN, want);
    const ratio = el.offsetHeight / el.offsetWidth;
    const tools = stage.querySelector<HTMLElement>('.tools');
    const lift = tools ? tools.offsetHeight + 12 : 0;
    const max = Math.min(stage.clientWidth - 56, (stage.clientHeight - 100 - lift) / ratio);
    return Math.round(Math.max(INSET_MIN, Math.min(max, want)));
  };
  /** does a panel this wide reach under the toolbar? */
  const [lifted, setLifted] = useState(false);
  useLayoutEffect(() => {
    const el = box.current, stage = el?.parentElement, tools = stage?.querySelector<HTMLElement>('.tools');
    if (!el || !stage || !tools) return;
    setLifted(el.offsetLeft + w + 12 > tools.offsetLeft);
  });
  const commit = (v: number) => {
    const c = clamp(v);
    setW(c);
    try { localStorage.setItem(INSET_KEY, String(c)); } catch { /* not saved: acceptable */ }
  };
  useEffect(() => { if (kind) setW((v) => clamp(v)); }, [kind]); // re-fit when the content changes height

  const drag = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    const x0 = e.clientX, y0 = e.clientY, w0 = w, ratio = box.current ? box.current.offsetHeight / box.current.offsetWidth : 1;
    const move = (m: PointerEvent) => {
      // the corner moves right and up: use whichever pull is larger, in width units
      const dx = m.clientX - x0, dy = (y0 - m.clientY) / ratio;
      setW(clamp(w0 + (Math.abs(dx) > Math.abs(dy) ? dx : dy)));
    };
    const up = () => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      setW((v) => { try { localStorage.setItem(INSET_KEY, String(v)); } catch { /* ignore */ } return v; });
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
  };
  const key = (e: React.KeyboardEvent) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 40 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -40 : 0;
    if (d) { e.preventDefault(); e.stopPropagation(); commit(w + d); }
    if (e.key === 'Home') { e.preventDefault(); commit(INSET_W); }
  };

  if (!kind || picked) return null;
  return (
    <div className="inset" ref={box} style={{ width: w, bottom: lifted ? 'var(--inset-lift)' : undefined }}>
      <button className="grip" aria-label={t.resizeChart} data-tip={t.resizeChart} onPointerDown={drag} onDoubleClick={() => commit(INSET_W)} onKeyDown={key}>
        <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 1h8v8M7 1h4v4" /></svg>
      </button>
      <ChartWidth.Provider value={w - 26}>{kind === 'ts' ? <TsChart /> : <SweepCharts />}</ChartWidth.Provider>
    </div>
  );
}

function Status() {
  const why = useApp((s) => s.results.why);
  if (!why) return null;
  return <div className="status" role="status">{MESSAGES[why]}</div>;
}

function Hud() {
  const engine = useApp(engineOf);
  const inputs = useApp(inputsOf);
  const meta = engine.controls.map((c) => `${t.axisLabel[c.k] ?? c.k} ${fmt(inputs[c.k] ?? 0, c.digits)}`).join(' · ');
  return (
    <>
      <div className="hud-meta" style={{ left: 36, top: 16 }}>{t.hud(fmt(inputs.h, 1))}</div>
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
      <Inset />
      <Toolbar hasCasing={hasCasing} />
    </div>
  );
}
