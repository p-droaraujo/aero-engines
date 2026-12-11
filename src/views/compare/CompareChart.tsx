import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { stepDigits } from '../charts/axes';
import { ENGINES, ENGINE_ORDER, type CycleMode, type EngineId, type Inputs } from '../../content';
import type { CycleResult } from '../../physics';
import { SWEEP, flies, hasF, machRange, run, sweep, useApp, type CompareState, type Flight, type Pt } from '../../navigator';
import { fmt, NB } from '../../lib/format';
import { t } from '../../i18n';
import { plain } from '../common/Rich';
import { cv, fv, unitOf } from '../../lib/units';

/** The options an engine carries now, e.g. "Afterburner", or "" when none. */
export const optionsOf = (id: EngineId, i: Inputs): string =>
  ENGINES[id].controls.filter((c) => c.toggle && i[c.k] === 1).map((c) => plain(c.label)).join(' + ');

/** A point the pointer can find: where it is, whose it is, what it reads, and what a click sets. */
interface Hit { x: number; y: number; id: EngineId; r: CycleResult; label: string; act: (() => void) | null }
interface Scale { a: number; b: number; ticks: number[] }

const M = { l: 76, r: 36, t: 44, b: 60 };
const CHAR = 7.4; // width of one 12 px Plex Mono character

function nice(lo: number, hi: number, n = 5): Scale {
  const raw = (hi - lo || 1) / n, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!;
  const a = Math.floor(lo / step) * step, b = Math.ceil(hi / step) * step, ticks: number[] = [];
  for (let v = a; v <= b + step / 2; v += step) ticks.push(+v.toFixed(10));
  return { a, b, ticks };
}
const path = (pts: [number, number][]) => pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('');
const snap = (v: number, step: number) => +(Math.round(v / step) * step).toFixed(6);

function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current!;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

/** Everything one render of the chart needs: the SVG children and the points to hover. */
function build(W: number, H: number, c: CompareState, inputs: Record<EngineId, Inputs>, act: Actions, m: CycleMode = 'ideal'): { els: ReactNode[]; hits: Hit[] } {
  const els: ReactNode[] = [], hits: Hit[] = [];
  const { lens, flight, open } = c;
  const visible = ENGINE_ORDER.filter((id) => !c.hidden.includes(id));
  const name = (id: EngineId) => { const o = optionsOf(id, inputs[id]); return ENGINES[id].name + (o ? ` + ${o}` : ''); };
  const byOpen = <T extends { id: EngineId }>(xs: T[]) => [...xs].sort((a, b) => Number(a.id === open) - Number(b.id === open));
  let k = 0;
  const key = () => k++;

  const plot = (box: { x: number; y: number; w: number; h: number }, xs: Scale, ys: Scale, o: { xl?: string; yl: string; title?: string; xd?: number; yd?: number }) => {
    const X = (v: number) => box.x + ((v - xs.a) / (xs.b - xs.a)) * box.w, Y = (v: number) => box.y + box.h - ((v - ys.a) / (ys.b - ys.a)) * box.h;
    for (const v of ys.ticks) {
      els.push(<line key={key()} className="gr" x1={box.x} x2={box.x + box.w} y1={Y(v)} y2={Y(v)} />);
      els.push(<text key={key()} className="tick" x={box.x - 8} y={Y(v) + 4} textAnchor="end">{fmt(v, o.yd ?? stepDigits((ys.ticks[1] ?? 1) - (ys.ticks[0] ?? 0)))}</text>);
    }
    for (const v of xs.ticks) els.push(<text key={key()} className="tick" x={X(v)} y={box.y + box.h + 18} textAnchor="middle">{fmt(v, o.xd ?? stepDigits((xs.ticks[1] ?? 1) - (xs.ticks[0] ?? 0)))}</text>);
    els.push(<path key={key()} className="ax" d={`M${box.x} ${box.y}V${box.y + box.h}H${box.x + box.w}`} />);
    if (o.xl) els.push(<text key={key()} className="atitle" x={box.x + box.w} y={box.y + box.h + 36} textAnchor="end">{o.xl}</text>);
    els.push(<text key={key()} className="atitle" x={box.x - 8} y={box.y - 12}>{o.yl}</text>);
    if (o.title) els.push(<text key={key()} className="ptitle" x={box.x + box.w} y={box.y - 12} textAnchor="end">{o.title}</text>);
    return { X, Y };
  };
  const curve = (id: EngineId, pts: [number, number][]) => {
    if (pts.length > 1) els.push(<path key={key()} className={`curve${open && id !== open ? ' dim' : ''}`} style={{ stroke: `var(--e-${id})` }} d={path(pts)} />);
  };
  // a label: right of its point, else left of it, else centred above it, always inside the chart
  const label = (px: number, py: number, text: string) => {
    const w = text.length * CHAR;
    let x = px + 12, y = py - 8;
    if (x + w > W - 8) x = px - 12 - w;
    if (x < 4) { x = Math.min(Math.max(px - w / 2, 4), W - w - 4); y = py - 14; }
    els.push(<text key={key()} className="dl" x={x} y={y}>{text}</text>);
  };
  const dot = (id: EngineId, px: number, py: number, text?: string) => {
    if (id === open) els.push(<circle key={key()} className="ring" cx={px} cy={py} r={9} style={{ stroke: `var(--e-${id})` }} />);
    els.push(<circle key={key()} className="pt" cx={px} cy={py} r={5.5} style={{ fill: `var(--e-${id})` }} />);
    if (text) label(px, py, text);
  };
  const box0 = { x: M.l, y: M.t, w: W - M.l - M.r, h: H - M.t - M.b };

  if (lens === 'map' || lens === 'eta') {
    const ids = visible.filter((id) => flies(id, flight.M0) && (lens === 'eta' || hasF(id)));
    // the map in the shown units; the η lens has none
    const gx = lens === 'map' ? (r: CycleResult) => cv('Fs', r.F) : (r: CycleResult) => r.etaP;
    const gy = lens === 'map' ? (r: CycleResult) => cv('S', r.S) : (r: CycleResult) => r.etaT;
    const data = ids.map((id) => {
      const sk = SWEEP[id], c0 = sk && ENGINES[id].controls.find((x) => x.k === sk);
      return { id, now: run(id, inputs[id], flight, {}, m), sw: c0 ? sweep(id, inputs[id], flight, c0.k, c0.min, c0.max, m) : [] };
    });
    const all = data.flatMap((d) => [d.now, ...d.sw.map((p) => p.r)]).filter((r) => r.ok);
    const xs = lens === 'map' ? nice(0, Math.max(cv('Fs', 100), ...all.map(gx))) : nice(0, 1);
    const ys = lens === 'map' ? nice(0, Math.max(cv('S', 10), ...all.map(gy))) : nice(0, 1);
    const { X, Y } = plot(box0, xs, ys, lens === 'map' ? { xl: t.compare.axes.F(unitOf('Fs')), yl: t.compare.axes.S(unitOf('S')) } : { xl: t.compare.axes.etaP, yl: t.compare.axes.etaT });
    if (lens === 'eta') for (const e0 of [0.2, 0.3, 0.4, 0.5, 0.6, 0.7]) {
      const pts: [number, number][] = [];
      for (let p = e0; p <= 1.0001; p += 0.01) pts.push([X(p), Y(e0 / p)]);
      els.push(<path key={key()} className="iso" d={path(pts)} />);
      els.push(<text key={key()} className="isol" x={X(1) - 4} y={Y(e0) - 4} textAnchor="end">η0 {fmt(e0, 1)}</text>);
    }
    const sorted = byOpen(data);
    for (const d of sorted) {
      curve(d.id, d.sw.map((p) => [X(gx(p.r)), Y(gy(p.r))]));
      const sk = SWEEP[d.id]!;
      const step = ENGINES[d.id].controls.find((x) => x.k === sk)?.step ?? 0.1;
      for (const p of d.sw) hits.push({ x: X(gx(p.r)), y: Y(gy(p.r)), id: d.id, r: p.r, label: `${t.axisLabel[sk]} ${fmt(p.v, 1)}`, act: () => act.design(d.id, sk, snap(p.v, step)) });
    }
    // the ramjet is the turbojet with no compressor: where both show, say so
    const meet = ids.includes('ramjet') && ids.includes('turbojet') && inputs.turbojet.ab !== 1;
    for (const d of sorted) if (d.now.ok) {
      dot(d.id, X(gx(d.now)), Y(gy(d.now)), d.id === 'ramjet' && meet ? t.compare.meet : name(d.id));
      hits.push({ x: X(gx(d.now)), y: Y(gy(d.now)), id: d.id, r: d.now, label: t.compare.asSet, act: () => act.open(d.id) });
    }
  } else {
    const data = visible.map((id) => ({ id, sw: sweep(id, inputs[id], flight, 'M0', Math.max(0.05, machRange(id)[0]), machRange(id)[1], m) }));
    const xs = nice(0, Math.max(1, ...visible.map((id) => machRange(id)[1])), 5);
    const gap = 64, ph = (H - M.t - M.b - gap) / 2;
    const plots: ['F' | 'S', number, string, string, number][] = [['F', 0, t.compare.axes.Fm(unitOf('Fs')), t.compare.axes.Ft, 2500], ['S', 1, t.compare.axes.Sm(unitOf('S')), t.compare.axes.St, 80]];
    for (const [q, i, yl, title, cap0] of plots) {
      // F/ṁ0 or S of a point, in the shown units; the cap (SI) too
      const val = (r: CycleResult) => (q === 'F' ? cv('Fs', r.F) : cv('S', r.S)), cap = q === 'F' ? cv('Fs', cap0) : cv('S', cap0);
      const rows = data.filter((d) => q === 'S' || hasF(d.id));
      const ys = nice(0, Math.min(cap, Math.max(q === 'F' ? cv('Fs', 1) : cv('S', 1), ...rows.flatMap((d) => d.sw.map((p) => val(p.r))))));
      const box = { x: M.l, y: M.t + i * (ph + gap), w: box0.w, h: ph };
      const { X, Y } = plot(box, xs, ys, { xl: i ? t.compare.axes.M0 : undefined, yl, title, xd: 1 });
      els.push(<line key={key()} className="now" x1={X(flight.M0)} x2={X(flight.M0)} y1={box.y} y2={box.y + box.h} />);
      const inside = (p: Pt) => val(p.r) <= ys.b;
      for (const d of byOpen(rows)) {
        const pts = d.sw.filter(inside);
        curve(d.id, pts.map((p) => [X(p.v), Y(val(p.r))]));
        for (const p of pts) hits.push({ x: X(p.v), y: Y(val(p.r)), id: d.id, r: p.r, label: `M0 ${fmt(p.v, 2)}`, act: () => act.mach(d.id, snap(p.v, 0.05)) });
        if (flies(d.id, flight.M0)) {
          const r = run(d.id, inputs[d.id], flight, {}, m);
          if (r.ok && val(r) <= ys.b) dot(d.id, X(flight.M0), Y(val(r)));
        }
      }
      // names at the curve ends, pushed apart when two would overlap
      const ends = rows.flatMap((d) => {
        const pts = d.sw.filter(inside), e = pts[pts.length - 1];
        return e ? [{ id: d.id, x: X(e.v), y: Y(val(e.r)) }] : [];
      }).sort((a, b) => a.y - b.y);
      for (let j = 1; j < ends.length; j++) if (Math.abs(ends[j]!.x - ends[j - 1]!.x) < 120 && ends[j]!.y - ends[j - 1]!.y < 15) ends[j]!.y = ends[j - 1]!.y + 15;
      for (const e of ends) label(e.x - 6, e.y + 12, ENGINES[e.id].name);
    }
  }
  return { els, hits };
}

interface Actions { open: (id: EngineId) => void; design: (id: EngineId, k: NonNullable<(typeof SWEEP)[EngineId]>, v: number) => void; mach: (id: EngineId, v: number) => void }
const ACT: Actions = {
  open: (id) => useApp.getState().setCompare({ open: id }),
  design: (id, k, v) => { useApp.getState().setCompare({ open: id }); useApp.getState().setInputOf(id, k, v); },
  mach: (id, v) => useApp.getState().setCompare({ open: id, flight: { ...useApp.getState().compare.flight, M0: v } as Flight }),
};

/** The hover layer: finds the nearest point (16 px), shows its numbers, and a click sets that design. */
function Hover({ hits, name }: { hits: Hit[]; name: (id: EngineId) => string }) {
  const [hov, setHov] = useState<Hit | null>(null);
  const tip = useRef<HTMLDivElement>(null), layer = useRef<HTMLDivElement>(null);
  const nearest = (e: { clientX: number; clientY: number }) => {
    const b = layer.current!.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
    let best: Hit | null = null, bd = 16 * 16;
    for (const h of hits) { const d = (h.x - x) ** 2 + (h.y - y) ** 2; if (d < bd) { bd = d; best = h; } }
    return best;
  };
  useLayoutEffect(() => {
    const el = tip.current, w = layer.current?.clientWidth ?? 0;
    if (!el || !hov) return;
    el.style.left = `${Math.max(8, Math.min(hov.x + 14, w - el.offsetWidth - 8))}px`;
    el.style.top = `${Math.max(hov.y - el.offsetHeight - 10, 8)}px`;
  });
  const r = hov?.r;
  return (
    <div ref={layer} className="hover" style={{ cursor: hov?.act ? 'pointer' : undefined }} onPointerMove={(e) => setHov(nearest(e))} onPointerLeave={() => setHov(null)}
      onClick={(e) => { const h = nearest(e); setHov(null); h?.act?.(); }}>
      {hov && r && (
        <div ref={tip} className="ctip">
          <b><span className="sw" style={{ background: `var(--e-${hov.id})` }} />{name(hov.id)}</b>
          {hov.label}<br />
          {hasF(hov.id) && <>F/ṁ0 <span className="num">{fv('Fs', r.F, 0)}</span>{NB}{unitOf('Fs')} · </>}S <span className="num">{fv('S', r.S, 1)}</span><br />
          ηT <span className="num">{fmt(r.etaT * 100, 1)}{NB}%</span> · ηP <span className="num">{fmt(r.etaP * 100, 1)}{NB}%</span>
        </div>
      )}
    </div>
  );
}

const BRACKETS: React.CSSProperties[] = [
  { left: 0, top: 0, borderLeftWidth: 1.5, borderTopWidth: 1.5 },
  { right: 0, top: 0, borderRightWidth: 1.5, borderTopWidth: 1.5 },
  { left: 0, bottom: 0, borderLeftWidth: 1.5, borderBottomWidth: 1.5 },
  { right: 0, bottom: 0, borderRightWidth: 1.5, borderBottomWidth: 1.5 },
];

export function CompareChart() {
  const c = useApp((s) => s.compare);
  const inputs = useApp((s) => s.inputs);
  const cycle = useApp((s) => s.cycle);
  const [ref, { w, h }] = useSize<HTMLDivElement>();
  const { els, hits } = useMemo(() => (w > 0 && h > 0 ? build(w, h, c, inputs, ACT, cycle) : { els: [], hits: [] }), [w, h, c, inputs, cycle]);
  const name = (id: EngineId) => { const o = optionsOf(id, inputs[id]); return ENGINES[id].name + (o ? ` + ${o}` : ''); };
  return (
    <div className="chartwrap">
      <div className="chart" ref={ref}>
        <svg viewBox={`0 0 ${w || 1} ${h || 1}`} role="img" aria-label={`${t.compare.aria}: ${t.compare.lenses[c.lens].title}`}>{els}</svg>
      </div>
      <Hover hits={hits} name={name} />
      {BRACKETS.map((s, i) => <div key={i} className="bracket" style={s} />)}
    </div>
  );
}
