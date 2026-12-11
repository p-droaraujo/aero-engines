import { CP, type CycleResult, type Station } from '../../physics';
import { compute, engineOf, itemOf, pinnedCycleOf, pinnedOf, pinnedResult, useApp } from '../../navigator';
import { t } from '../../i18n';
import { useTip } from '../common/tip';
import { Axes, niceStep, PADL, PADR, plotH, stepDigits, ticks, useChartBox } from './axes';
import { back, cv, fq, unitOf } from '../../lib/units';
import { useIdealGhost } from './ghost';


/** the diagram's extent, SI: entropy J/(kg·K) and temperature K */
const S_MAX = 2400, T_MAX = 2600;

/** a cycle that can be drawn: its stations exist */
const drawable = (r: CycleResult) => r.why !== 'compressor-too-hot' && r.why !== 'ram-too-hot' && r.why !== 'at-rest' && r.why !== 'afterburner-cold';

/**
 * The closed cycle as a path. Equal entropy is a vertical (isentropic) step. Any other leg is a straight line in
 * ln T against s, T = Ta·(Tb/Ta)^((s − sa)/(sb − sa)): a heating at constant pressure (T = Ta·e^((s − sa)/cp))
 * and a compression or expansion at constant polytropic efficiency (the real cycle's) are both that line.
 * The path closes along the p0 isobar from 9 back to 0, drawn the same way.
 */
function leg(p: string[], [sa, Ta]: [number, number], [sb, Tb]: [number, number], sx: (s: number) => number, sy: (T: number) => number) {
  if (Math.abs(sb - sa) < 1e-9) { p.push(`L${sx(sb)} ${sy(Tb)}`); return; }
  for (let k = 1; k <= 24; k++) { const u = k / 24; p.push(`L${sx(sa + (sb - sa) * u)} ${sy(Ta * (Tb / Ta) ** u)}`); }
}
function cyclePath(r: CycleResult, sx: (s: number) => number, sy: (T: number) => number): string {
  const p: string[] = [`M${sx(0)} ${sy(r.T0)}`];
  r.ts.forEach(([, s, T], i) => { if (i > 0) leg(p, [r.ts[i - 1]![1], r.ts[i - 1]![2]], [s, T], sx, sy); });
  const [, s9, T9] = r.ts.at(-1)!;
  // a cycle with no jet ends where it started; else the jet's heat leaves at p0
  leg(p, [s9, T9 > 0 ? T9 : r.T0 * Math.exp(s9 / CP)], [0, r.T0], sx, sy);
  return p.join(' ');
}

/**
 * The cycle on a temperature–entropy diagram. Isentropic steps are vertical; heat addition and
 * rejection at constant pressure follow T = T_start · e^(s/cp).
 */
export function TsChart() {
  const box = useChartBox(), W = box.w, H = plotH(170, box);
  const sx = (s: number) => PADL + (s / S_MAX) * (W - PADL - PADR);
  const sy = (T: number) => H - (T / T_MAX) * (H - 6);
  const r = useApp((s) => s.results);
  const lit: Station[] = useApp((s) => itemOf(s).scene.lit) ?? [];
  const pickStation = useApp((s) => s.pickStation);
  const drawn = drawable(r);
  const d = drawn ? cyclePath(r, sx, sy) : '';
  const engine = useApp(engineOf);
  const pin = useApp(pinnedOf);
  const pinCycle = useApp(pinnedCycleOf);
  const cycle = useApp((s) => s.cycle);
  const inputs = useApp((s) => s.inputs[s.engine]);
  // the pin, or else, in the real cycle, the ideal one: how far the losses move each point
  const ideal = useIdealGhost(), offerIdeal = !pin && cycle === 'real';
  const ref = pin ? pinnedResult(engine, pin, pinCycle) : offerIdeal && ideal.on ? compute(engine, inputs, 'ideal') : null;
  const ghost = ref && drawable(ref) ? cyclePath(ref, sx, sy) : null;
  // the axes in the shown units: ticks on round shown values, placed through SI
  const xt = ticks(0, cv('s', S_MAX), 5), xd = stepDigits(xt[1]! - xt[0]!);
  const ys = niceStep(cv('T', T_MAX), 2), yt: number[] = [];
  for (let v = ys; v < cv('T', T_MAX); v += ys) yt.push(v);
  const tip = (st: Station, T: number, e: React.PointerEvent) =>
    useTip.getState().show(`${t.station} ${st}`, `${t.stationNames[st]} · ${st === 0 || st === 9 ? 'T' : 'Tt'} ${fq('T', T)}`, { kind: 'point', x: e.clientX, y: e.clientY });
  return (
    <>
      <div className="t">
        {t.ts.title}
        {offerIdeal && (
          <button type="button" className="legend-toggle" aria-pressed={ideal.on} aria-label={t.ts.idealAria} onClick={ideal.toggle}>
            <svg viewBox="0 0 18 6" aria-hidden="true"><line x1="0" y1="3" x2="18" y2="3" /></svg>
            {t.ts.ideal}
          </button>
        )}
      </div>
      <div className="u">{t.ts.units(unitOf('T'), unitOf('s'))}</div>
      <svg viewBox={`0 0 ${W} ${H + 18}`} role="img" aria-label={t.ts.aria}>
        <Axes w={W} h={H} xt={xt} yt={yt} sx={(v) => sx(back('s', v))} sy={(v) => sy(back('T', v))} xd={xd} />
        {ghost && <path className="curve ghost" d={ghost} />}
        {drawn && <path className="curve" d={d} />}
        {drawn && [...r.ts, ...(r.fan ? [r.fan.ts[1]!] : [])].map(([st, s, T]) => {
          // 0 and 2 sit close together at low Mach; the fan exit 13 shares the s = 0 line, so its label goes right
          const on = lit.includes(st), below = st === 0, right = s > 0 || st === 13;
          return (
            <g key={st}>
              <circle className={`pt${on ? ' lit' : ''}`} cx={sx(s)} cy={sy(T)} r={4} data-st={st}
                onPointerEnter={(e) => tip(st, T, e)} onPointerLeave={() => useTip.getState().hide()}
                onClick={() => { useTip.getState().hide(); pickStation(st); }} />
              <text className={`pl${on ? ' lit' : ''}`} x={below ? sx(s) : sx(s) + (right ? 8 : -8)} y={below ? sy(T) + 14 : sy(T) + 3} textAnchor={below ? 'middle' : right ? 'start' : 'end'}>{st}</text>
            </g>
          );
        })}
      </svg>
    </>
  );
}
