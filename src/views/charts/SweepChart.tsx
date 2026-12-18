import { useMemo, useRef } from 'react';
import type { ChartKey, Control, Engine, FlyInputs, InputKey, Inputs } from '../../content';
import type { CycleResult } from '../../physics';
import { engineOf, flightControls, flightTt7, flyOf, inputsOf, itemOf, solve, useApp, useReference } from '../../navigator';
import type { CycleMode } from '../../content';
import { fmt, NB } from '../../lib/format';
import { t } from '../../i18n';
import { useTip } from '../common/tip';
import { Axes, niceStep, PADL, PADR, plotH, stepDigits, ticks, useChartBox } from './axes';
import { cv, digitsOf, quantityOfUnit, unitOf, type Quantity } from '../../lib/units';

const N = 80;
/** each chart's value as shown (q: its quantity, converted to the shown units) */
const VALUE: Record<ChartKey, { d: number; v: (r: CycleResult) => number; q?: Quantity }> = {
  F: { d: 0, v: (r) => cv('Fs', r.F), q: 'Fs' },
  S: { d: 1, v: (r) => cv('S', r.S), q: 'S' },
  etaT: { d: 1, v: (r) => r.etaT * 100 },
  etaP: { d: 1, v: (r) => r.etaP * 100 },
};

/** Sweep runs, memoized by engine, swept parameter and the other inputs. In flight the sweep moves the flight, not the design. */
const memo = new Map<string, { v: number; r: CycleResult }[]>();
function runs(e: Engine, c: Control, i: Inputs, m: CycleMode, f: FlyInputs | null) {
  const min = c.k === 'M0' ? Math.max(c.min, 0.05) : c.min;
  const others = e.controls.filter((x) => f || x.k !== c.k).map((x) => `${x.k}=${i[x.k]}`).join('&');
  const flight = f ? JSON.stringify({ ...f, [c.k]: 0 }) : '';
  const key = `${e.id}|${m}|${c.k}:${min}:${c.max}|${others}|${flight}`;
  let out = memo.get(key);
  if (!out) {
    out = Array.from({ length: N + 1 }, (_, j) => {
      const v = min + ((c.max - min) * j) / N;
      return { v, r: (f ? solve(e, i, m, { ...f, [c.k]: v }) : solve(e, { ...i, [c.k]: v }, m)).results };
    });
    if (memo.size > 200) memo.clear();
    memo.set(key, out);
  }
  return { min, out };
}

type Rows = { v: number; r: CycleResult }[];
/** The pinned design drawn behind the live one: its sweep and its point. */
interface Ghost { rows: Rows; at: number; r: CycleResult }

/** An SVG path through the points that have a value; a gap where the cycle does not exist. */
function pathOf(pts: { v: number; y: number | null }[], sx: (v: number) => number, sy: (v: number) => number): string {
  let d = '', pen = false;
  for (const p of pts) {
    if (p.y === null) { pen = false; continue; }
    d += `${pen ? 'L' : 'M'}${sx(p.v)} ${sy(p.y)} `;
    pen = true;
  }
  return d;
}

function Chart({ chart, c, rows, min, cur, current, n, ghost }: { n: number; chart: ChartKey; c: Control; rows: Rows; min: number; cur: number; current: CycleResult | null; ghost: Ghost | null }) {
  const box = useChartBox(), W = box.w, H = plotH(88, box, n);
  const V = VALUE[chart], label = t.axisLabel[c.k] ?? c.k, name = t.charts[chart];
  const unit = V.q ? unitOf(V.q) : name.u, yd = V.q ? digitsOf(V.q, V.d) : V.d;
  // the swept input in the shown units too (temperature, altitude, air flow)
  const qx = quantityOfUnit(c.unit), X = (v: number) => (qx ? cv(qx, v) : v);
  const lo = X(min), hi = X(c.max);
  const pts = rows.map(({ v, r }) => ({ v: X(v), y: r.ok ? V.v(r) : null }));
  const gpts = ghost ? ghost.rows.map(({ v, r }) => ({ v: X(v), y: r.ok ? V.v(r) : null })) : [];
  const vals = [...pts, ...gpts].flatMap((p) => (p.y === null ? [] : [p.y]));
  const top = vals.length ? Math.max(...vals) * 1.1 : 1;
  const sx = (v: number) => PADL + ((v - lo) / (hi - lo)) * (W - PADL - PADR);
  const sy = (v: number) => H - (v / top) * (H - 6);
  const ys = niceStep(top, Math.max(3, Math.round(H / 40))), yt: number[] = [];
  const nx = Math.max(4, Math.round(W / 70)), xs = niceStep(hi - lo, nx), xt = ticks(lo, hi, nx);
  for (let v = ys; v < top; v += ys) yt.push(v);
  const d = pathOf(pts, sx, sy);
  const peak = chart === 'F' && pts.some((p) => p.y !== null) ? pts.reduce((a, b) => ((b.y ?? -1) > (a.y ?? -1) ? b : a)) : null;
  const xh = useRef<SVGLineElement>(null), svg = useRef<SVGSVGElement>(null);
  const xd = c.k === 'Tt4' || c.k === 'Tt7' ? 0 : c.k === 'pic' || qx ? 1 : 2;
  const move = (e: React.PointerEvent) => {
    const b = svg.current!.getBoundingClientRect(), px = ((e.clientX - b.left) / b.width) * W;
    const k = Math.max(0, Math.min(N, Math.round(((px - PADL) / (W - PADL - PADR)) * N))), p = pts[k]!;
    xh.current!.setAttribute('x1', String(sx(p.v)));
    xh.current!.setAttribute('x2', String(sx(p.v)));
    xh.current!.removeAttribute('display');
    useTip.getState().show(`${label} = ${fmt(p.v, xd)}`, p.y === null ? t.noCycle : `${fmt(p.y, yd)}${NB}${unit}`, { kind: 'point', x: e.clientX, y: e.clientY });
  };
  const leave = () => { xh.current?.setAttribute('display', 'none'); useTip.getState().hide(); };
  return (
    <>
      <div className="t" style={{ marginTop: 6 }}>{name.t}</div>
      <div className="u">{unit} · {t.vs} {label}</div>
      <svg ref={svg} viewBox={`0 0 ${W} ${H + 16}`} role="img" aria-label={`${name.t} ${t.against} ${label}`}>
        <Axes w={W} h={H} xt={xt} yt={yt} sx={sx} sy={sy} xd={stepDigits(xs)} yd={stepDigits(ys)} />
        {ghost && <path className="curve ghost" d={pathOf(gpts, sx, sy)} />}
        {ghost?.r.ok && <circle className="pt ghost" cx={sx(Math.max(lo, X(ghost.at)))} cy={sy(V.v(ghost.r))} r={4} />}
        <path className="curve" d={d} />
        {peak && peak.y !== null && <circle className="pk" cx={sx(peak.v)} cy={sy(peak.y)} r={2.5} />}
        {current?.ok && <circle className="pt cur" cx={sx(Math.max(lo, X(cur)))} cy={sy(V.v(current))} r={5} />}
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
  const fly = useApp(flyOf), op = useApp((s) => s.op);
  const c = useMemo(() => (fly ? flightControls(engine, inputs) : engine.controls).find((x) => x.k === scene.sweep)!, [engine, inputs, !fly, scene]);
  const cycle = useApp((s) => s.cycle);
  const { min, out } = useMemo(() => runs(engine, c, inputs, cycle, fly), [engine, c, inputs, cycle, fly]);
  const ref = useReference(), pin = ref?.kind === 'pin' ? ref : null;
  const ghost = useMemo<Ghost | null>(() => {
    if (!pin?.results.ok) return null;
    const at = c.k === 'Tt4' && pin.op ? pin.op.Tt4 : { ...pin.inputs, ...pin.fly }[c.k as InputKey] ?? 0;
    return { rows: runs(engine, c, pin.inputs, pin.cycle, pin.fly).out, at, r: pin.results };
  }, [engine, c, pin?.inputs, pin?.cycle, pin?.fly]);
  // in flight the point sits at the throttle in effect, not at the one asked for; an afterburner that is off has no Tt7
  const unlit = c.k === 'Tt7' && !!fly && !flightTt7(inputs, fly);
  const cur = c.k === 'Tt4' && op ? op.Tt4 : { ...inputs, ...fly }[c.k as InputKey] ?? 0;
  return (
    <>
      {(scene.charts ?? ['F']).map((k) => (
        <Chart key={k} n={(scene.charts ?? ['F']).length} chart={k} c={c} rows={out} min={min} cur={cur} current={unlit ? null : current} ghost={ghost} />
      ))}
    </>
  );
}
