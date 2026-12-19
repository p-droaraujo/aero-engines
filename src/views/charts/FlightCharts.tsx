import { useMemo, useRef } from 'react';
import { envelope, engineOf, flightPoint, flyOf, inputsOf, itemOf, operating, picLimit, throttle, useApp, useReference, type FlightPt } from '../../navigator';
import { fmt, NB } from '../../lib/format';
import { t } from '../../i18n';
import { cv, digitsOf, fq, unitOf } from '../../lib/units';
import { useTip } from '../common/tip';
import { Axes, niceStep, PADL, PADR, plotH, stepDigits, ticks, useChartBox } from './axes';

type XY = { x: number; y: number | null; p: FlightPt };
interface Series { pts: XY[]; cls?: string; label?: string }
interface Mark { x: number; y: number | null; cls: string }
interface PlotProps {
  title: string; sub: string; n: number; base: number;
  x: [number, number]; y: [number, number];
  series: Series[]; marks: Mark[];
  /** a horizontal limit */
  bar?: { y: number; label: string };
  tip: (p: FlightPt) => [string, string];
}

/** An x–y chart of flight points: hovering reads the nearest one. */
function Plot({ title, sub, n, base, x, y, series, marks, bar, tip }: PlotProps) {
  const box = useChartBox(), W = box.w, H = plotH(base, box, n);
  const sx = (v: number) => PADL + ((v - x[0]) / (x[1] - x[0])) * (W - PADL - PADR);
  const sy = (v: number) => H - ((v - y[0]) / (y[1] - y[0])) * (H - 6);
  const nx = Math.max(4, Math.round(W / 70)), ny = Math.max(3, Math.round(H / 40));
  const inside = (v: number | null): v is number => v !== null && v >= y[0] && v <= y[1];
  const dot = useRef<SVGCircleElement>(null), svg = useRef<SVGSVGElement>(null);
  const path = (pts: XY[]) => {
    let d = '', pen = false;
    for (const p of pts) {
      if (!inside(p.y)) { pen = false; continue; }
      d += `${pen ? 'L' : 'M'}${sx(p.x).toFixed(1)} ${sy(p.y).toFixed(1)}`;
      pen = true;
    }
    return d;
  };
  // each curve's name at its last drawn point, or at its first where that tells more of them apart; a name that would
  // cover another is left out
  const namesAt = (last: boolean) => {
    const out: { x: number; y: number; s: string }[] = [];
    for (const s of series) {
      const drawn = (p: XY) => inside(p.y), end = s.label ? (last ? s.pts.findLast(drawn) : s.pts.find(drawn)) : undefined;
      if (!end) continue;
      const at = { x: last ? Math.min(W - PADR, sx(end.x)) : sx(end.x) + 8, y: Math.max(12, sy(end.y!) + (last ? -5 : 3)), s: s.label! };
      if (out.every((q) => Math.abs(q.y - at.y) > 10 || Math.abs(q.x - at.x) > 44)) out.push(at);
    }
    return out;
  };
  const ends = namesAt(true), starts = namesAt(false), atStart = starts.length > ends.length, names = atStart ? starts : ends;
  const move = (e: React.PointerEvent) => {
    const b = svg.current!.getBoundingClientRect(), px = ((e.clientX - b.left) / b.width) * W, py = ((e.clientY - b.top) / b.height) * (H + 16);
    let best: XY | null = null, d = Infinity;
    for (const s of series) for (const p of s.pts) {
      if (!inside(p.y)) continue;
      const q = (sx(p.x) - px) ** 2 + (sy(p.y) - py) ** 2;
      if (q < d) { d = q; best = p; }
    }
    if (!best) return;
    dot.current!.setAttribute('cx', String(sx(best.x)));
    dot.current!.setAttribute('cy', String(sy(best.y!)));
    dot.current!.removeAttribute('display');
    useTip.getState().show(...tip(best.p), { kind: 'point', x: e.clientX, y: e.clientY });
  };
  const leave = () => { dot.current?.setAttribute('display', 'none'); useTip.getState().hide(); };
  return (
    <>
      <div className="t" style={{ marginTop: 6 }}>{title}</div>
      <div className="u">{sub}</div>
      <svg ref={svg} viewBox={`0 0 ${W} ${H + 16}`} role="img" aria-label={`${title}, ${sub}`}>
        <Axes w={W} h={H} xt={ticks(x[0], x[1], nx)} yt={ticks(y[0], y[1], ny).filter((v) => v > y[0])} sx={sx} sy={sy} xd={stepDigits(niceStep(x[1] - x[0], nx))} yd={stepDigits(niceStep(y[1] - y[0], ny))} />
        {bar && inside(bar.y) && <><line className="limit" x1={PADL} x2={W - PADR} y1={sy(bar.y)} y2={sy(bar.y)} /><text className="tick" x={PADL + 6} y={sy(bar.y) - 4}>{bar.label}</text></>}
        {series.map((s, k) => <path key={k} className={`curve ${s.cls ?? ''}`} d={path(s.pts)} />)}
        {names.map((q) => <text key={q.s} className="tick" x={q.x} y={q.y} textAnchor={atStart ? 'start' : 'end'}>{q.s}</text>)}
        {marks.map((k) => inside(k.y) && k.x >= x[0] && k.x <= x[1] && <circle key={k.cls} className={`pt ${k.cls}`} cx={sx(k.x)} cy={sy(k.y)} r={k.cls === 'cur' ? 5 : 4} />)}
        <circle ref={dot} className="pk" r={3} display="none" />
        <rect className="hit" x={PADL} y={0} width={W - PADL - PADR} height={H} onPointerMove={move} onPointerLeave={leave} />
      </svg>
    </>
  );
}

const F = (p: FlightPt) => (p.F === null ? null : cv('F', p.F)), S = (p: FlightPt) => (p.S === null ? null : cv('S', p.S));
const values = (s: Series[]) => s.flatMap((q) => q.pts.flatMap((p) => (p.y === null ? [] : [p.y])));
const top = (v: number[]) => (v.length ? Math.max(...v) * 1.08 : 1);
/** S climbs without bound as the thrust vanishes: the axis stops at a multiple of the lowest one (a propeller's S grows with speed by itself). */
const spanS = (v: number[], k: number, from = 0): [number, number] => (v.length ? [Math.min(...v) * from, Math.min(Math.max(...v) * 1.08, Math.min(...v) * k)] : [0, 1]);

/** In flight: thrust and S against M0, the throttle hook, or the operating line, with the engine's point and the one it is compared with. */
export function FlightCharts() {
  const e = useApp(engineOf), i = useApp(inputsOf), m = useApp((s) => s.cycle), f = useApp(flyOf);
  const kind = useApp((s) => itemOf(s).scene.flight), ref = useReference();
  const M = e.controls.find((c) => c.k === 'M0')!, range: [number, number] = [Math.max(M.min, 0), M.max];
  // each chart sweeps some of the flight: dragging what it sweeps redraws the point, not the curves
  const key = f && JSON.stringify(kind === 'envelope' ? { ...f, M0: 0 } : kind === 'throttle' && i.ab !== 1 ? { ...f, Tt4: 0 } : f);
  const env = useMemo(() => (f && kind === 'envelope' ? envelope(e, i, m, f, range) : null), [e, i, m, key, kind]);
  const hook = useMemo(() => (f && kind === 'throttle' ? throttle(e, i, m, f) : null), [e, i, m, key, kind]);
  const line = useMemo(() => (f && kind === 'line' ? operating(e, i, m, f, range) : null), [e, i, m, key, kind]);
  if (!f) return null;
  const now = flightPoint(e, i, m, f);
  const was = ref && flightPoint(e, ref.inputs, ref.cycle, ref.fly ?? { M0: ref.inputs.M0, h: ref.inputs.h, Tt4: ref.inputs.Tt4 });
  const uF = unitOf('F'), uS = unitOf('S'), f1 = (v: number | null, d: number, u: string) => (v === null ? '—' : `${fmt(v, d)}${NB}${u}`);
  const dF = digitsOf('F', 1), dS = digitsOf('S', 1);

  if (env) {
    const at = (get: (p: FlightPt) => number | null, named: boolean): Series[] => env.map(({ h, pts }, k) => ({ cls: k ? 'level' : '', ...(named ? { label: fq('h', h, h % 1 ? 1 : 0) } : {}), pts: pts.map((p) => ({ x: p.M0, y: get(p), p })) }));
    // the current altitude is drawn last, over the others; the upper chart names them, the lower keeps their order
    const order = (s: Series[]) => [...s.slice(1), s[0]!];
    const sF = order(at(F, true)), sS = order(at(S, false)), name = (p: FlightPt) => `M0 = ${fmt(p.M0, 2)} · ${fq('h', p.h, 1)}`;
    const marks = (get: (p: FlightPt) => number | null): Mark[] => [...(was ? [{ x: was.M0, y: get(was), cls: 'ghost' }] : []), { x: now.M0, y: get(now), cls: 'cur' }];
    return (
      <>
        <Plot n={2} base={104} title={t.fly.charts.F} sub={`${uF} · ${t.vs} M0`} x={range} y={[0, top([...values(sF), F(now) ?? 0])]} series={sF} marks={marks(F)} tip={(p) => [name(p), f1(F(p), dF, uF)]} />
        <Plot n={2} base={104} title={t.charts.S.t} sub={`${uS} · ${t.vs} M0`} x={range} y={spanS(values(sS), e.id === 'turboprop' ? 12 : 2.5)} series={sS} marks={marks(S)} tip={(p) => [name(p), f1(S(p), dS, uS)]} />
      </>
    );
  }
  if (hook) {
    const xy = (pts: FlightPt[]): XY[] => pts.flatMap((p) => (p.F === null ? [] : [{ x: F(p)!, y: S(p), p }]));
    const series: Series[] = [{ pts: xy(hook.dry), cls: now.Tt7 ? 'ink' : '' }, ...(hook.wet.length ? [{ pts: xy(hook.wet), cls: now.Tt7 ? '' : 'ink' }] : [])];
    const marks: Mark[] = [...(was?.F ? [{ x: F(was)!, y: S(was), cls: 'ghost' }] : []), ...(now.F !== null ? [{ x: F(now)!, y: S(now), cls: 'cur' }] : [])];
    // only the dry branch climbs without bound: the lit one and its points are always in sight
    const points = marks.flatMap((k) => (k.y === null ? [] : [k.y]));
    const lit = [...values(series.slice(1)), ...[was, now].flatMap((p) => (p?.Tt7 && p.S !== null ? [S(p)!] : []))];
    const [lo, hi] = spanS([...values(series), ...points], 2.2, 0.85), y: [number, number] = [lo, lit.length ? Math.max(hi, top(lit)) : hi];
    const xs = [...series.flatMap((s) => s.pts.map((p) => p.x)), ...marks.map((k) => k.x)];
    return <Plot n={1} base={180} title={t.charts.S.t} sub={`${uS} · ${t.vs} ${t.fly.charts.F} [${uF}]`} x={[0, top(xs)]} y={y} series={series} marks={marks}
      tip={(p) => [p.Tt7 ? `Tt7 = ${fq('T', p.Tt7)}` : `Tt4 = ${fq('T', p.Tt4)}`, `${f1(F(p), dF, uF)} · ${f1(S(p), dS, uS)}`]} />;
  }
  if (line) {
    const xy = (pts: FlightPt[]): XY[] => pts.flatMap((p) => (p.mc2 === null ? [] : [{ x: p.mc2 * 100, y: p.pic, p }]));
    const series: Series[] = [{ pts: xy(line.mach), cls: 'ghost' }, { pts: xy(line.throttle) }];
    const limit = picLimit(i, f), x = [...series.flatMap((s) => s.pts.map((p) => p.x)), 100], ys = [...values(series), i.pic ?? 1];
    return <Plot n={1} base={180} title={t.fly.charts.line} sub={`πc · ${t.vs} ${t.fly.charts.mc2}`} x={[Math.min(...x) * 0.95, Math.max(...x) * 1.04]} y={[Math.min(...ys) * 0.8, Math.max(limit, ...ys) * 1.1]} series={series} bar={{ y: limit, label: `${t.fly.charts.limit} ${fmt(limit, 1)}` }}
      marks={[{ x: 100, y: i.pic ?? 1, cls: 'ghost' }, ...(now.mc2 !== null ? [{ x: now.mc2 * 100, y: now.pic, cls: 'cur' }] : [])]}
      tip={(p) => [`M0 = ${fmt(p.M0, 2)} · Tt4 = ${fq('T', p.Tt4)}`, `πc ${fmt(p.pic, 1)} · ${fmt(p.mc2! * 100, 0)}${NB}%`]} />;
  }
  return null;
}
