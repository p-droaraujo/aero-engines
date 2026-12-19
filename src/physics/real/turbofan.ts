import { HPR } from '../gas';
import type { CycleInputs, CycleResult, FanResult, Reason, Station } from '../types';
import { gasR, type Figures, type Gas } from './figures';
import { ramRecovery } from './turbojet';

/** γ/(γ−1): π = τ^(γ/(γ−1)) */
const ex = (g: Gas): number => g.gamma / (g.gamma - 1);
/** a perfect-gas mixture of a mass of `a` with b kilograms of `b` per kilogram of a */
export const mix = (a: Gas, b: Gas, kb: number): Gas => {
  const cp = (a.cp + kb * b.cp) / (1 + kb), R = (gasR(a) + kb * gasR(b)) / (1 + kb);
  return { cp, gamma: cp / (cp - R) };
};
/** entropy change of a leg in its own gas, from its total temperature and pressure ratios */
const ds = (g: Gas, tau: number, pi: number): number => g.cp * Math.log(tau) - gasR(g) * Math.log(pi);
/** 1 + (γ−1)/2·M²: Tt/T */
export const tT = (g: Gas, M: number): number => 1 + ((g.gamma - 1) / 2) * M * M;
/** mass flow parameter ṁ√Tt/(Pt·A) (Eq. 3-13) */
export const mfp = (g: Gas, M: number): number => M * Math.sqrt(g.gamma / gasR(g)) * tT(g, M) ** (-(g.gamma + 1) / (2 * (g.gamma - 1)));
/** Φ(M, γ) = M²(1 + (γ−1)/2·M²)/(1 + γM²)²: the impulse of a stream is ṁ√(R·Tt/γ)/√Φ (Eq. 7-78) */
const phiOf = (g: Gas, M: number): number => (M * M * tT(g, M)) / (1 + g.gamma * M * M) ** 2;

/**
 * Ideal constant-area mixer (Mattingly 1996, Eqs. 7-69 to 7-81): core gas `g6` at Mach `M6` meets
 * `a1` kilograms of bypass air `g16` per kilogram of it, both at the same total pressure; `t16` = Tt16/Tt6,
 * `tm` = Tt6A/Tt6, `g6A` the mixed gas. Returns the total pressure ratio Pt6A/Pt6, or null when a stream
 * would be sonic.
 */
export function idealMixer(g6: Gas, g16: Gas, g6A: Gas, M6: number, a1: number, t16: number, tm: number): number | null {
  if (!(M6 > 0) || !(a1 > 0)) return 1;
  return mixerState(g6, g16, g6A, M6, a1, t16, tm)?.pi ?? null;
}

/** The ideal mixer's full state: the bypass and mixed Mach numbers, the area ratio, and Pt6A/Pt6. */
export function mixerState(g6: Gas, g16: Gas, g6A: Gas, M6: number, a1: number, t16: number, tm: number) {
  // same static and total pressure on both sides of the splitter (7-70)
  const x = (2 / (g16.gamma - 1)) * (tT(g6, M6) ** ((ex(g6) / ex(g16))) - 1);
  const M16 = Math.sqrt(x);
  if (!(M6 < 1) || !(M16 < 1)) return null;
  // the area ratio that passes the bypass flow (7-72)
  return mixStreams(g6, g16, g6A, M6, M16, (a1 * Math.sqrt(t16) * mfp(g6, M6)) / mfp(g16, M16), a1, t16, tm);
}

/** Two streams at the Mach numbers and the area ratio A16/A6 given, at one static pressure, mixed in a duct of constant area. */
export function mixStreams(g6: Gas, g16: Gas, g6A: Gas, M6: number, M16: number, A16A6: number, a1: number, t16: number, tm: number) {
  // momentum (7-79): Φ of the mixed stream, then its subsonic Mach number (7-80)
  const imp = 1 / Math.sqrt(phiOf(g6, M6)) + (a1 * Math.sqrt((gasR(g16) * g6.gamma * t16) / (gasR(g6) * g16.gamma))) / Math.sqrt(phiOf(g16, M16));
  const phi = ((1 + a1) ** 2 * gasR(g6A) * g6.gamma * tm) / (gasR(g6) * g6A.gamma * imp * imp);
  const d = 1 - 2 * (g6A.gamma + 1) * phi;
  if (d < 0) return null;
  const M6A = Math.sqrt((2 * phi) / (1 - 2 * g6A.gamma * phi + Math.sqrt(d)));
  // Pt6A/Pt6 from the mass flow parameter (7-81)
  return { M16, M6A, A16A6, pi: ((1 + a1) * Math.sqrt(tm) * mfp(g6, M6)) / ((1 + A16A6) * mfp(g6A, M6A)) };
}

/**
 * Real turbofan (Mattingly 1996, ch. 7). Separate exhausts: Sec. 7-4, Eqs. 7-52a to 7-52af.
 * Mixed exhausts, with an optional afterburner: Sec. 7-6, Eqs. 7-95; the bypass ratio follows from
 * equal total pressures at the mixer, Pt16 = Pt6 (Eq. 7-92). The streams mix in the book's ideal
 * constant-area mixer (Eqs. 7-68 to 7-81) set by the core Mach number M6 at its entry; the mixer's
 * total pressure ratio is that mixing loss times the friction loss πM max. M6 = 0 is the limit of
 * mixing at rest, with no mixing loss, as in the ideal cycle.
 * The ideal turbofans (Secs. 5-9 and 5-12) are these cycles with IDEAL_FIGURES.
 */
export function realTurbofan(inputs: CycleInputs, fig: Figures): CycleResult {
  return inputs.mixed ? mixed(inputs, fig) : separate(inputs, fig);
}

/** Where a fixed turbofan's two spools settle: overall compression, fan, whole turbine, and the bypass ratio. */
export interface FanMatch {
  tc: number; pc: number;
  tf: number; pf: number;
  tt: number; pt: number;
  alpha: number;
  /** mixed exhausts: the mixer's whole total pressure ratio */
  piM?: number;
}

/** Off-design: the turbofan at the ratios its built hardware settles at; with `piM`, the mixed one, its afterburner lit at Tt7. */
export const matchedTurbofan = (i: Pick<CycleInputs, 'M0' | 'T0' | 'Tt4' | 'Tt7'>, fig: Figures, match: FanMatch): CycleResult =>
  (match.piM === undefined ? separate(i, fig, match) : mixed(i, fig, match));

/** what both turbofans share up to the turbine */
function front(i: CycleInputs, fig: Figures, match?: FanMatch) {
  const { M0, Tt4, T0 } = i, pic = match?.pc ?? i.pic ?? 1, pif = match?.pf ?? i.pif ?? 1;
  const { gc, gt } = fig;
  const a0 = Math.sqrt(gc.gamma * gasR(gc) * T0); // 7-52c
  const tr = 1 + ((gc.gamma - 1) / 2) * M0 * M0;
  const pr = tr ** ex(gc);
  const pid = fig.pid * (fig.ramRecovery ? ramRecovery(M0) : 1); // 7-52g to 7-52i
  const tl = (gt.cp * Tt4) / (gc.cp * T0); // 7-52j
  const tc = match?.tc ?? pic ** (1 / (ex(gc) * fig.ec)); // 7-52k
  const tf = match?.tf ?? pif ** (1 / (ex(gc) * fig.ef)); // 7-52m
  const etaC = tc > 1 ? (pic ** (1 / ex(gc)) - 1) / (tc - 1) : 1; // 7-52l
  const etaF = tf > 1 ? (pif ** (1 / ex(gc)) - 1) / (tf - 1) : 1; // 7-52n
  const burn = (fig.etab * HPR) / (gc.cp * T0);
  const f = fig.fuelMass ? (tl - tr * tc) / (burn - tl) : (tl - tr * tc) / burn; // 7-52o
  const m = fig.fuelMass ? 1 + f : 1;
  return { a0, tr, pr, pid, tl, tc, tf, etaC, etaF, f, m, pic, pif };
}

/** entropy at the stations both turbofans share: the core up to the turbine exit, and the fan stream */
function core(fig: Figures, tc: number, pic: number, tb: number, tt: number, pt: number, pid: number, tf: number, pif: number) {
  const { gc, gt } = fig;
  const s2 = ds(gc, 1, pid), s3 = s2 + ds(gc, tc, pic), s4 = s3 + ds(gt, tb, fig.pib), s5 = s4 + ds(gt, tt, pt);
  return { s2, s3, s4, s5, s13: s2 + ds(gc, tf, pif) };
}

const turbineEta = (tt: number, et: number) => (tt > 0 && tt < 1 ? (1 - tt) / (1 - tt ** (1 / et)) : 1);

function separate(i: CycleInputs, fig: Figures, match?: FanMatch): CycleResult {
  const { M0, Tt4, T0 } = i, alpha = match?.alpha ?? i.alpha ?? 0;
  const { gc, gt } = fig;
  const Rc = gasR(gc), Rt = gasR(gt);
  const { a0, tr, pr, pid, tl, tc, tf, etaC, etaF, f, m, pic, pif } = front(i, fig, match);
  // 7-52p: one turbine drives compressor and fan
  const tt = match?.tt ?? 1 - (1 / (fig.etam * m)) * (tr / tl) * (tc - 1 + alpha * (tf - 1));
  const pt = match?.pt ?? (tt > 0 ? tt ** (ex(gt) / fig.et) : 0); // 7-52q
  const Tt2 = T0 * tr, Tt3 = Tt2 * tc, Tt5 = Tt4 * tt, Tt13 = Tt2 * tf;
  const pt9p9 = fig.p0p9 * pr * pid * pic * fig.pib * pt * fig.pin; // 7-52s
  let why: Reason | null = null;
  if (Tt3 >= Tt4) why = 'compressor-too-hot';
  else if (tr * tc <= 1) why = 'at-rest';
  else if (!(tt > 0)) why = 'turbine-work';
  // the turbine drives the fan and compressor but leaves the core gas below ambient pressure
  else if (!(pt9p9 > 1)) why = 'nozzle-pressure';
  const M9 = why ? 0 : Math.sqrt((2 / (gt.gamma - 1)) * (pt9p9 ** (1 / ex(gt)) - 1)); // 7-52t
  const T9T0 = why ? 1 : ((tl * tt) / pt9p9 ** (1 / ex(gt))) * (gc.cp / gt.cp); // 7-52u
  const V9a0 = why ? 0 : M9 * Math.sqrt((gt.gamma * Rt * T9T0) / (gc.gamma * Rc)); // 7-52v
  // fan stream: compressed by πf, expanded through its own nozzle, no heat (7-52w to 7-52z)
  const pt19p19 = fig.p0p9 * pr * pid * pif * fig.pifn;
  const fanFlows = pt19p19 > 1;
  const T19T0 = fanFlows ? (tr * tf) / pt19p19 ** (1 / ex(gc)) : 1;
  const V19a0 = why || !fanFlows ? 0 : Math.sqrt((2 / (gc.gamma - 1)) * (pt19p19 ** (1 / ex(gc)) - 1) * T19T0);
  // 7-52aa: the two streams' thrust per kilogram of all the air
  const p = 1 - fig.p0p9;
  const Fcore = why ? 0 : a0 * (m * V9a0 - M0 + (m * (Rt * T9T0) / (Rc * V9a0) * p) / gc.gamma);
  const Ffan = why ? 0 : alpha * a0 * (V19a0 - M0 + (V19a0 > 0 ? (T19T0 / V19a0) * p / gc.gamma : 0));
  const F = (Fcore + Ffan) / (1 + alpha);
  if (!why && F <= 0) why = 'no-thrust';
  const ok = why === null;
  const ke = m * V9a0 ** 2 + alpha * V19a0 ** 2 - (1 + alpha) * M0 ** 2;
  // propulsive efficiency from the thrust itself, as the book computes it in Example 7-6 (pressure thrust
  // included); with fully expanded nozzles it is Eq. 7-52ad
  const etaP = ok && ke > 0 ? (2 * M0 * (1 + alpha) * F) / (a0 * ke) : 0;
  const etaT = ok ? (a0 * a0 * ke) / (2 * f * HPR) : 0; // 7-52ae

  // T–s: entropy added leg by leg in the gas of each leg, from the free stream, as in the turbojet
  const { s2, s3, s4, s5, s13 } = core(fig, tc, pic, Tt4 / Tt3, pt > 0 ? tt : 1, pt > 0 ? pt : 1, pid, tf, pif);
  const ts: [Station, number, number][] = [[0, 0, T0], [2, s2, Tt2], [3, s3, Tt3], [4, s4, Tt4], [5, s5, Tt5], [9, s5 + ds(gt, 1, fig.pin), ok ? T9T0 * T0 : Tt5]];
  const fan: FanResult = {
    alpha, tf, V19: V19a0 * a0, mixed: false, share: Fcore + Ffan > 0 ? Ffan / (Fcore + Ffan) : 0,
    ts: [[0, 0, T0], [13, s13, Tt13], [19, s13 - Rc * Math.log(fig.pifn), fanFlows && ok ? T19T0 * T0 : T0]],
  };
  return {
    ok, status: ok ? 'ok' : why === 'no-thrust' || why === 'at-rest' ? 'no-thrust' : 'no-cycle', why,
    stations: [0, 2, 3, 4, 5, 9],
    T: { 0: T0, 2: Tt2, 3: Tt3, 4: Tt4, 5: Tt5, 7: Tt5, 9: Tt5, 13: Tt13, 19: Tt13 },
    ts, T0, a0, tr, tl: Tt4 / T0, tlAB: null, tc, tt, F, f,
    S: ok ? (f / ((1 + alpha) * F)) * 1e6 : 0, // 7-52ab
    etaT, etaP, eta0: etaT * etaP, V0: a0 * M0, V9: V9a0 * a0, fan, prop: null,
    real: { pid, etaC, etaTurb: match ? (1 - tt) / (1 - pt ** (1 / ex(gt))) : turbineEta(tt, fig.et), etaF, pt9p9, M9, pt19p19 },
  };
}

function mixed(i: CycleInputs, fig: Figures, match?: FanMatch): CycleResult {
  const { M0, Tt4, T0, Tt7 } = i;
  const { gc, gt, gAB } = fig;
  const Rc = gasR(gc);
  const { a0, tr, pr, pid, tl, tc, tf, etaC, etaF, f, m, pic, pif } = front(i, fig, match);
  // 7-91: the turbine drops the core to the fan's total pressure, πt = πf/(πc·πb)
  const pt = match?.pt ?? pif / (pic * fig.pib);
  const tt = match?.tt ?? pt ** (fig.et / ex(gt));
  // 7-92: the turbine balance then fixes the bypass ratio
  const alpha = match ? match.alpha : tf > 1 ? (fig.etam * m * (tl / tr) * (1 - tt) - (tc - 1)) / (tf - 1) : -1;
  const a = Math.max(0, alpha);
  const Tt2 = T0 * tr, Tt3 = Tt2 * tc, Tt5 = Tt4 * tt, Tt13 = Tt2 * tf;
  // 1 + f kilograms of gas mix with α of air (7-73c, 7-74); here station 6 is the mixed stream (the book's 6A)
  const a1 = a / m;
  const g6 = mix(gt, gc, a1);
  const Tt6 = (gt.cp * Tt5 + a1 * gc.cp * Tt13) / ((1 + a1) * g6.cp);
  const piMi = match ? match.piM! / fig.piM : alpha > 0 && Tt4 > Tt3 ? idealMixer(gt, gc, g6, fig.M6, a1, Tt13 / Tt5, Tt6 / Tt5) : 1;
  const piM = fig.piM * (piMi ?? 1); // 7-68
  const lit = Tt7 !== undefined;
  let why: Reason | null = null;
  if (Tt3 >= Tt4) why = 'compressor-too-hot';
  else if (tr * tc <= 1) why = 'at-rest';
  else if (!(alpha >= 0) || !(pt < 1)) why = 'mixer-pressure';
  else if (piMi === null) why = 'mixer-sonic';
  else if (lit && Tt7 <= Tt6) why = 'afterburner-cold';
  // fuel per kilogram of all the air: the core's f/(1+α), plus the afterburner's (7-89)
  const fc = f / (1 + a);
  const mm = fig.fuelMass ? 1 + fc : 1;
  const fAB = lit && !why
    ? (fig.fuelMass ? (mm * (gAB.cp * Tt7 - g6.cp * Tt6)) / (fig.etaAB * HPR - gAB.cp * Tt7) : (gAB.cp * Tt7 - g6.cp * Tt6) / (fig.etaAB * HPR))
    : 0;
  const f0 = fc + fAB, m0 = fig.fuelMass ? 1 + f0 : 1;
  const g9 = lit ? gAB : g6, R9 = gasR(g9), Tt9 = lit ? Tt7 : Tt6;
  const pt6 = match ? pic * fig.pib * pt : pif; // equal at the design; off it, the core's total pressure is the reference
  const pt9p9 = fig.p0p9 * pr * pid * pt6 * piM * (lit ? fig.piAB : 1) * fig.pin;
  if (!why && pt9p9 <= 1) why = 'no-thrust';
  const M9 = why ? 0 : Math.sqrt((2 / (g9.gamma - 1)) * (pt9p9 ** (1 / ex(g9)) - 1));
  const T9T0 = why ? 1 : Tt9 / T0 / pt9p9 ** (1 / ex(g9));
  const V9a0 = why ? 0 : M9 * Math.sqrt((g9.gamma * R9 * T9T0) / (gc.gamma * Rc));
  const F = why ? 0 : a0 * (m0 * V9a0 - M0 + (m0 * (R9 * T9T0) / (Rc * V9a0) * (1 - fig.p0p9)) / gc.gamma); // 7-95at
  if (!why && F <= 0) why = 'no-thrust';
  const ok = why === null;
  const ke = m0 * V9a0 ** 2 - M0 ** 2;
  const etaP = ok && ke > 0 ? (2 * a0 * M0 * F) / (a0 * a0 * ke) : 0; // 7-95av
  const etaT = ok ? (a0 * a0 * ke) / (2 * f0 * HPR) : 0; // 7-95aw

  // T–s, leg by leg. The mixed stream's entropy is the mass average of its two parts, each taken to Tt6 and
  // Pt6: above that average by the mixing, but below the hot core's, since the bypass air enters with less
  const { s2, s3, s4, s5, s13 } = core(fig, tc, pic, Tt4 / Tt3, tt, pt, pid, tf, pif);
  const s6 = (s5 + ds(gt, Tt6 / Tt5, piM) + a1 * (s13 + ds(gc, Tt6 / Tt13, (piM * pt6) / pif))) / (1 + a1);
  const s7 = lit ? s6 + ds(gAB, Tt7 / Tt6, fig.piAB) : s6;
  const ts: [Station, number, number][] = [[0, 0, T0], [2, s2, Tt2], [3, s3, Tt3], [4, s4, Tt4], [5, s5, Tt5], [6, s6, Tt6]];
  if (lit) ts.push([7, s7, Tt7]);
  ts.push([9, s7 + ds(g9, 1, fig.pin), ok ? T9T0 * T0 : Tt9]);
  const stations: Station[] = lit ? [0, 2, 3, 4, 5, 6, 7, 9] : [0, 2, 3, 4, 5, 6, 9];
  return {
    ok, status: ok ? 'ok' : why === 'no-thrust' || why === 'at-rest' ? 'no-thrust' : 'no-cycle', why, stations,
    T: { 0: T0, 2: Tt2, 3: Tt3, 4: Tt4, 5: Tt5, 6: Tt6, 7: Tt9, 9: Tt9, 13: Tt13, 19: Tt13 },
    ts, T0, a0, tr, tl: Tt4 / T0, tlAB: lit ? Tt7 / T0 : null, tc, tt, F,
    // fuel per kilogram of core air, as the ideal cycles report it
    f: f0 * (1 + a),
    S: ok ? (f0 / F) * 1e6 : 0, // 7-95au
    etaT, etaP, eta0: etaT * etaP, V0: a0 * M0, V9: V9a0 * a0,
    fan: { alpha: a, tf, V19: V9a0 * a0, mixed: true, share: null, ts: [[0, 0, T0], [13, s13, Tt13], [19, s13, T0]] },
    prop: null,
    real: { pid, etaC, etaTurb: match ? (1 - tt) / (1 - pt ** (1 / ex(gt))) : turbineEta(tt, fig.et), etaF, pt9p9, M9 },
  };
}
