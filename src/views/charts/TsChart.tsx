import { CP, type Station } from '../../physics';
import { itemOf, useApp } from '../../navigator';
import { fmt, NB } from '../../lib/format';
import { t } from '../../i18n';
import { useTip } from '../common/tip';
import { Axes, PADL, PADR, plotH, useChartBox } from './axes';


/**
 * The cycle on a temperature–entropy diagram. Isentropic steps are vertical; heat addition and
 * rejection at constant pressure follow T = T_start · e^(s/cp).
 */
export function TsChart() {
  const box = useChartBox(), W = box.w, H = plotH(170, box);
  const sx = (s: number) => PADL + (s / 2400) * (W - PADL - PADR);
  const sy = (T: number) => H - (T / 2600) * (H - 6);
  const r = useApp((s) => s.results);
  const lit: Station[] = useApp((s) => itemOf(s).scene.lit) ?? [];
  const pickStation = useApp((s) => s.pickStation);
  const drawn = r.why !== 'compressor-too-hot' && r.why !== 'ram-too-hot' && r.why !== 'at-rest' && r.why !== 'afterburner-cold';
  let d = '';
  if (drawn) {
    // walk the stations: equal entropy is a vertical (isentropic) step, rising entropy is a heating at
    // constant pressure, T = Ta·e^((s − sa)/cp); then close along the p0 isobar from 9 back to 0
    const p: string[] = [`M${sx(0)} ${sy(r.T0)}`];
    r.ts.forEach(([, s, T], i) => {
      if (i === 0) return;
      const [, sa, Ta] = r.ts[i - 1]!;
      if (s > sa + 1e-9) for (let k = 1; k <= 24; k++) { const sk = sa + ((s - sa) * k) / 24; p.push(`L${sx(sk)} ${sy(Ta * Math.exp((sk - sa) / CP))}`); }
      else p.push(`L${sx(s)} ${sy(T)}`);
    });
    const s9 = r.ts.at(-1)![1];
    for (let k = 23; k >= 0; k--) { const sk = (s9 * k) / 24; p.push(`L${sx(sk)} ${sy(r.T0 * Math.exp(sk / CP))}`); }
    d = p.join(' ');
  }
  const tip = (st: Station, T: number, e: React.PointerEvent) =>
    useTip.getState().show(`${t.station} ${st}`, `${t.stationNames[st]} · ${st === 0 || st === 9 ? 'T' : 'Tt'} ${fmt(T)}${NB}K`, { kind: 'point', x: e.clientX, y: e.clientY });
  return (
    <>
      <div className="t">{t.ts.title}</div>
      <div className="u">{t.ts.units}</div>
      <svg viewBox={`0 0 ${W} ${H + 18}`} role="img" aria-label={t.ts.aria}>
        <Axes w={W} h={H} xt={[0, 500, 1000, 1500, 2000]} yt={[1000, 2000]} sx={sx} sy={sy} />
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
