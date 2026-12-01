import { useMemo, useRef } from 'react';
import type { ChartKey, Control, Engine, InputKey, Inputs } from '../../content';
import type { CycleResult } from '../../physics';
import { compute, engineOf, inputsOf, itemOf, useApp } from '../../navigator';
import { fmt, NB } from '../../lib/format';
import { t } from '../../shell/i18n';
import { useTip } from '../common/tip';
import { Axes, niceStep, PADL, PADR, plotH, ticks, useChartBox } from './axes';

const N = 80;
const VALUE: Record<ChartKey, { d: number; v: (r: CycleResult) => number }> = {
  F: { d: 0, v: (r) => r.F },
  S: { d: 1, v: (r) => r.S },
  etaT: { d: 1, v: (r) => r.etaT * 100 },
  etaP: { d: 1, v: (r) => r.etaP * 100 },
};

/** Sweep runs, memoized by engine, swept parameter and the other inputs (ARCHITECTURE §5.4 rule 4). */
const memo = new Map<string, { v: number; r: CycleResult }[]>();
function runs(e: Engine, c: Control, i: Inputs) {
  const min = c.k === 'M0' ? Math.max(c.min, 0.05) : c.min;
  const others = e.controls.filter((x) => x.k !== c.k).map((x) => `${x.k}=${i[x.k]}`).join('&');
  const key = `${e.id}|${c.k}|${others}`;
  let out = memo.get(key);
  if (!out) {
    out = Array.from({ length: N + 1 }, (_, j) => {
      const v = min + ((c.max - min) * j) / N;
      return { v, r: compute(e, { ...i, [c.k]: v }) };
    });
    if (memo.size > 200) memo.clear();
    memo.set(key, out);
  }
  return { min, out };
}

function Chart({ chart, c, rows, min, cur, current, n }: { n: number; chart: ChartKey; c: Control; rows: { v: number; r: CycleResult }[]; min: number; cur: number; current: CycleResult }) {
  const box = useChartBox(), W = box.w, H = plotH(88, box, n);
  const V = VALUE[chart], label = t.axisLabel[c.k] ?? c.k, name = t.charts[chart];
  const pts = rows.map(({ v, r }) => ({ v, y: r.ok ? V.v(r) : null }));
  const vals = pts.flatMap((p) => (p.y === null ? [] : [p.y]));
  const top = vals.length ? Math.max(...vals) * 1.1 : 1;
  const sx = (v: number) => PADL + ((v - min) / (c.max - min)) * (W - PADL - PADR);
  const sy = (v: number) => H - (v / top) * (H - 6);
  const ys = niceStep(top, Math.max(3, Math.round(H / 40))), yt: number[] = [];
  for (let v = ys; v < top; v += ys) yt.push(v);
  let d = '', pen = false;
  for (const p of pts) {
    if (p.y === null) { pen = false; continue; }
    d += `${pen ? 'L' : 'M'}${sx(p.v)} ${sy(p.y)} `;
    pen = true;
  }
  const peak = chart === 'F' && vals.length ? pts.reduce((a, b) => ((b.y ?? -1) > (a.y ?? -1) ? b : a)) : null;
  const xh = useRef<SVGLineElement>(null), svg = useRef<SVGSVGElement>(null);
  const xd = c.k === 'Tt4' ? 0 : c.k === 'pic' ? 1 : 2;
  const move = (e: React.PointerEvent) => {
    const b = svg.current!.getBoundingClientRect(), px = ((e.clientX - b.left) / b.width) * W;
    const k = Math.max(0, Math.min(N, Math.round(((px - PADL) / (W - PADL - PADR)) * N))), p = pts[k]!;
    xh.current!.setAttribute('x1', String(sx(p.v)));
    xh.current!.setAttribute('x2', String(sx(p.v)));
    xh.current!.removeAttribute('display');
    useTip.getState().show(`${label} = ${fmt(p.v, xd)}`, p.y === null ? t.noCycle : `${fmt(p.y, V.d)}${NB}${name.u}`, { kind: 'point', x: e.clientX, y: e.clientY });
  };
  const leave = () => { xh.current?.setAttribute('display', 'none'); useTip.getState().hide(); };
  return (
    <>
      <div className="t" style={{ marginTop: 6 }}>{name.t}</div>
      <div className="u">{name.u} · {t.vs} {label}</div>
      <svg ref={svg} viewBox={`0 0 ${W} ${H + 16}`} role="img" aria-label={`${name.t} ${t.against} ${label}`}>
        <Axes w={W} h={H} xt={ticks(min, c.max, Math.max(4, Math.round(W / 70)))} yt={yt} sx={sx} sy={sy} xd={c.k === 'pic' || c.k === 'Tt4' ? 0 : c.max - min < 3 ? 1 : 0} />
        <path className="curve" d={d} />
        {peak && peak.y !== null && <circle className="pk" cx={sx(peak.v)} cy={sy(peak.y)} r={2.5} />}
        {current.ok && <circle className="pt cur" cx={sx(Math.max(min, cur))} cy={sy(V.v(current))} r={5} />}
        <line ref={xh} className="xh" y1={6} y2={H} x1={0} x2={0} display="none" />
        <rect className="hit" x={PADL} y={0} width={W - PADL - PADR} height={H} onPointerMove={move} onPointerLeave={leave} />
      </svg>
    </>
  );
}

export function SweepCharts() {
  const engine = useApp(engineOf);
  const inputs = useApp(inputsOf);
  const current = useApp((s) => s.results);
  const scene = useApp((s) => itemOf(s).scene);
  const c = engine.controls.find((x) => x.k === scene.sweep)!;
  const { min, out } = useMemo(() => runs(engine, c, inputs), [engine, c, inputs]);
  return (
    <>
      {(scene.charts ?? ['F']).map((k) => (
        <Chart key={k} n={(scene.charts ?? ['F']).length} chart={k} c={c} rows={out} min={min} cur={inputs[c.k as InputKey] ?? 0} current={current} />
      ))}
    </>
  );
}
