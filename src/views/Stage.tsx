import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { MESSAGES } from '../content';
import { engineOf, inputsOf, itemOf, useApp } from '../navigator';
import { fmt } from '../lib/format';
import { t } from '../shell/i18n';
import { SweepCharts } from './charts/SweepChart';
import { TsChart } from './charts/TsChart';
import { Toolbar } from './toolbar/Toolbar';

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

function Inset() {
  const kind = useApp((s) => itemOf(s).scene.inset);
  const picked = useApp((s) => s.picked);
  if (!kind || picked) return null;
  return <div className="inset">{kind === 'ts' ? <TsChart /> : <SweepCharts />}</div>;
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
