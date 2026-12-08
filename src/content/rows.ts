import { CP, optimumAlpha, optimumTt, optimumPic, optimumPicAB, optimumPif, optimumRamjetMach, type CycleResult, type Station } from '../physics';
import { fmt, NB } from '../lib/format';
import { fq, fv, unitOf } from '../lib/units';
import { t } from '../i18n';
import type { Control, Row, Scene } from './types';

/** Shared key–value rows. Values read '—' when there is no valid cycle. */
const dash = (r: CycleResult, v: () => string) => (r.ok ? v() : '—');
const Tlabel = (s: Station) => (s === 0 ? 'T0' : `Tt${s}`);
const both = (a: CycleResult, b: CycleResult, v: (r: CycleResult) => string) => `${a.ok ? v(a) : '—'} → ${b.ok ? v(b) : '—'}`;

export const kT = (r: CycleResult, a: Station, b: Station): Row => [
  `[[stations:${Tlabel(a)} → Tt${b}]]`,
  `${fv('T', r.T[a] ?? 0)} → ${fq('T', r.T[b] ?? 0)}`,
];
export const kV = (r: CycleResult): Row => ['[[V0]] → [[V9]]', dash(r, () => `${fv('V', r.V0)} → ${fq('V', r.V9)}`)];
export const kF = (r: CycleResult): Row => ['[[F:F/ṁ0]]', dash(r, () => fq('Fs', r.F, 0))];
export const kS = (r: CycleResult): Row => ['[[S]]', dash(r, () => fq('S', r.S, 1))];
export const kf = (r: CycleResult): Row => ['[[f]]', dash(r, () => fmt(r.f, 4))];
export const kEtaT = (r: CycleResult): Row => ['[[etaT:ηT]]', dash(r, () => `${fmt(r.etaT * 100, 1)}${NB}%`)];
export const kEtaP = (r: CycleResult): Row => ['[[etaP:ηP]]', dash(r, () => `${fmt(r.etaP * 100, 1)}${NB}%`)];
export const kOptM0 = (r: CycleResult): Row => [t.rows.peakM0, fmt(optimumRamjetMach(r.tl), 2)];
export const kOptPic = (r: CycleResult): Row => [t.rows.peakPic, fmt(r.tlAB === null ? optimumPic(r.tr, r.tl) : optimumPicAB(r.tr, r.tl), 1)];
export const kV19 = (r: CycleResult): Row => ['[[V19]]', dash(r, () => fq('V', r.fan?.V19 ?? 0))];
export const kShare = (r: CycleResult): Row => [t.rows.bypassShare, dash(r, () => (r.fan?.share == null ? '—' : `${fmt(r.fan.share * 100, 0)}${NB}%`))];
export const kOptPif = (r: CycleResult): Row => [t.rows.peakPif, fmt(optimumPif(r.tr, r.tl, r.tc, r.fan?.alpha ?? 0), 2)];
export const kOptAlpha = (r: CycleResult): Row => {
  const a = optimumAlpha(r.V0 / r.a0, r.tr, r.tl, r.tc, r.fan?.tf ?? 1);
  return [t.rows.bestAlpha, Number.isFinite(a) && a > 0 ? fmt(a, 1) : '—'];
};
export const kPropShare = (r: CycleResult): Row => [t.rows.propShare, dash(r, () => `${fmt((r.prop?.share ?? 0) * 100, 0)}${NB}%`)];
export const kPower = (r: CycleResult): Row => [t.rows.shaftPower, dash(r, () => fq('P', r.prop?.power ?? 0))];
export const kOptTt = (r: CycleResult, etaProp: number): Row => [t.rows.peakTt, fmt(optimumTt(r.V0 / r.a0, r.tr, r.tl, r.tc, etaProp), 3)];
export const kEta0 = (r: CycleResult): Row => ['[[eta0:η0]]', dash(r, () => `${fmt(r.eta0 * 100, 1)}${NB}%`)];
/** Total temperature at a station; station 0 shows Tt0 = τr·T0. */
export const kTt = (r: CycleResult, s: Station): Row => [`Tt${s}`, fq('T', s === 0 ? r.T0 * r.tr : (r.T[s] ?? 0))];
export const kHeat = (r: CycleResult, from: Station): Row => ['q', dash(r, () => fq('q', (CP * ((r.T[4] ?? 0) - (r.T[from] ?? 0))) / 1000))];

/** The same quantity with the afterburner off → on. */
export const kOffOn = (off: CycleResult, on: CycleResult): Row[] => [
  [`[[F:F/ṁ0]] ${t.rows.offOn}`, `${both(off, on, (r) => fv('Fs', r.F, 0))}${NB}${unitOf('Fs')}`],
  [`[[S]] ${t.rows.offOn}`, `${both(off, on, (r) => fv('S', r.S, 1))}${NB}${unitOf('S')}`],
  [`[[etaT:ηT]] ${t.rows.offOn}`, `${both(off, on, (r) => fmt(r.etaT * 100, 1))}${NB}%`],
];

/** A part view: center the part, explode the core a little, hide the casing. */
export const core = (focus: string): Scene => ({ focus, explode: 0.55, hide: ['casing'] });
export const sweep = (k: Scene['sweep'], charts: Scene['charts'] = ['F', 'S']): Scene => ({ inset: 'sweep', sweep: k, charts });

/** The compressor's stage row: with no compression the model still draws one stage, turning idle. */
export const stagesRow = (n: number): string => (n === 0 ? t.rows.idleStage : String(n));

export const M0_LABEL = 'Flight Mach [[M0]]';
/**
 * The engine's size: air mass flow. The cycle is per kg of air and never reads it; it only turns
 * specific thrust into thrust (F = ṁ0·F/ṁ0) and S into fuel flow. Free range, neutral default:
 * the ideal cycle gives more thrust than a real engine of the same flow, so no real engine is implied.
 */
export const massFlow = (label = '[[mdot:Air mass flow ṁ0]]'): Control => ({ k: 'mdot', label, min: 0.5, max: 500, step: 0.5, digits: 1, unit: 'kg/s' });
export const MDOT_DEFAULT = 50;

export const altitude: Control = { k: 'h', label: '[[h:Altitude]]', min: 0, max: 20, step: 0.5, digits: 1, unit: 'km' };
