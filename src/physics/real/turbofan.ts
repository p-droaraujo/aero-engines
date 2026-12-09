import { HPR } from '../gas';
import type { CycleInputs, CycleResult, FanResult, Reason, Station } from '../types';
import { gasR, type Figures, type Gas } from './figures';
import { ramRecovery } from './turbojet';

/** γ/(γ−1): π = τ^(γ/(γ−1)) */
const ex = (g: Gas): number => g.gamma / (g.gamma - 1);
/** a perfect-gas mixture of a mass of `a` with b kilograms of `b` per kilogram of a */
const mix = (a: Gas, b: Gas, kb: number): Gas => {
  const cp = (a.cp + kb * b.cp) / (1 + kb), R = (gasR(a) + kb * gasR(b)) / (1 + kb);
  return { cp, gamma: cp / (cp - R) };
};
/** entropy of a total state relative to the free stream, in the station's own gas */
const sOf = (g: Gas, Tt: number, T0: number, Pt: number): number => g.cp * Math.log(Tt / T0) - gasR(g) * Math.log(Pt);

/**
 * Real turbofan (Mattingly 1996, ch. 7). Separate exhausts: Sec. 7-4, Eqs. 7-52a to 7-52af.
 * Mixed exhausts, with an optional afterburner: Sec. 7-6, Eqs. 7-95; the bypass ratio follows from
 * equal total pressures at the mixer, Pt16 = Pt6 (Eq. 7-92). One simplification against the book:
 * the streams mix at constant pressure, as in the ideal cycle (Mattingly's πM ideal = 1), and only
 * the friction loss πM max remains; the book's constant-area mixer model needs the core Mach M6.
 * The ideal turbofans (ch. 5) are these cycles with IDEAL_FIGURES.
 */
export function realTurbofan(inputs: CycleInputs, fig: Figures): CycleResult {
  return inputs.mixed ? mixed(inputs, fig) : separate(inputs, fig);
}

/** what both turbofans share up to the turbine */
function front({ M0, Tt4, T0, pic = 1, pif = 1 }: CycleInputs, fig: Figures) {
  const { gc, gt } = fig;
  const a0 = Math.sqrt(gc.gamma * gasR(gc) * T0); // 7-52c
  const tr = 1 + ((gc.gamma - 1) / 2) * M0 * M0;
  const pr = tr ** ex(gc);
  const pid = fig.pid * (fig.ramRecovery ? ramRecovery(M0) : 1);
  const tl = (gt.cp * Tt4) / (gc.cp * T0); // 7-52h
  const tc = pic ** (1 / (ex(gc) * fig.ec)); // 7-52i
  const tf = pif ** (1 / (ex(gc) * fig.ef)); // 7-52k
  const etaC = tc > 1 ? (pic ** (1 / ex(gc)) - 1) / (tc - 1) : 1; // 7-52j
  const etaF = tf > 1 ? (pif ** (1 / ex(gc)) - 1) / (tf - 1) : 1; // 7-52l
  const burn = (fig.etab * HPR) / (gc.cp * T0);
  const f = fig.fuelMass ? (tl - tr * tc) / (burn - tl) : (tl - tr * tc) / burn; // 7-52m
  const m = fig.fuelMass ? 1 + f : 1;
  return { a0, tr, pr, pid, tl, tc, tf, etaC, etaF, f, m, pic, pif };
}

const turbineEta = (tt: number, et: number) => (tt > 0 && tt < 1 ? (1 - tt) / (1 - tt ** (1 / et)) : 1);

function separate(i: CycleInputs, fig: Figures): CycleResult {
  const { M0, Tt4, T0, alpha = 0 } = i;
  const { gc, gt } = fig;
  const Rc = gasR(gc), Rt = gasR(gt);
  const { a0, tr, pr, pid, tl, tc, tf, etaC, etaF, f, m, pic, pif } = front(i, fig);
  // 7-52n: one turbine drives compressor and fan
  const tt = 1 - (1 / (fig.etam * m)) * (tr / tl) * (tc - 1 + alpha * (tf - 1));
  const pt = tt > 0 ? tt ** (ex(gt) / fig.et) : 0; // 7-52o
  const Tt2 = T0 * tr, Tt3 = Tt2 * tc, Tt5 = Tt4 * tt, Tt13 = Tt2 * tf;
  const pt9p9 = fig.p0p9 * pr * pid * pic * fig.pib * pt * fig.pin; // 7-52q
  let why: Reason | null = null;
  if (Tt3 >= Tt4) why = 'compressor-too-hot';
  else if (tr * tc <= 1) why = 'at-rest';
  else if (!(tt > 0 && pt9p9 > 1)) why = 'turbine-work';
  const M9 = why ? 0 : Math.sqrt((2 / (gt.gamma - 1)) * (pt9p9 ** (1 / ex(gt)) - 1)); // 7-52r
  const T9T0 = why ? 1 : ((tl * tt) / pt9p9 ** (1 / ex(gt))) * (gc.cp / gt.cp); // 7-52s
  const V9a0 = why ? 0 : M9 * Math.sqrt((gt.gamma * Rt * T9T0) / (gc.gamma * Rc)); // 7-52t
  // fan stream: compressed by πf, expanded through its own nozzle, no heat (7-52u to 7-52x)
  const pt19p19 = fig.p0p9 * pr * pid * pif * fig.pifn;
  const fanFlows = pt19p19 > 1;
  const T19T0 = fanFlows ? (tr * tf) / pt19p19 ** (1 / ex(gc)) : 1;
  const V19a0 = why || !fanFlows ? 0 : Math.sqrt((2 / (gc.gamma - 1)) * (pt19p19 ** (1 / ex(gc)) - 1) * T19T0);
  // 7-52y: the two streams' thrust per kilogram of all the air
  const p = 1 - fig.p0p9;
  const Fcore = why ? 0 : a0 * (m * V9a0 - M0 + (m * (Rt * T9T0) / (Rc * V9a0) * p) / gc.gamma);
  const Ffan = why ? 0 : alpha * a0 * (V19a0 - M0 + (V19a0 > 0 ? (T19T0 / V19a0) * p / gc.gamma : 0));
  const F = (Fcore + Ffan) / (1 + alpha);
  if (!why && F <= 0) why = 'no-thrust';
  const ok = why === null;
  const ke = m * V9a0 ** 2 + alpha * V19a0 ** 2 - (1 + alpha) * M0 ** 2;
  // propulsive efficiency from the thrust itself, as the book computes it in Example 7-6 (pressure thrust
  // included); with fully expanded nozzles it is Eq. 7-52ab
  const etaP = ok && ke > 0 ? (2 * M0 * (1 + alpha) * F) / (a0 * ke) : 0;
  const etaT = ok ? (a0 * a0 * ke) / (2 * f * HPR) : 0; // 7-52ac

  const P = { 2: pr * pid, 3: pr * pid * pic, 4: pr * pid * pic * fig.pib, 5: pr * pid * pic * fig.pib * pt };
  const ts: [Station, number, number][] = [[0, 0, T0], [2, sOf(gc, Tt2, T0, P[2]), Tt2], [3, sOf(gc, Tt3, T0, P[3]), Tt3],
    [4, sOf(gt, Tt4, T0, P[4]), Tt4], [5, sOf(gt, Tt5, T0, P[5]), Tt5]];
  const s9 = sOf(gt, Tt5, T0, P[5] * fig.pin);
  ts.push([9, s9, ok ? T9T0 * T0 : Tt5]);
  const s13 = sOf(gc, Tt13, T0, pr * pid * pif);
  const fan: FanResult = {
    alpha, tf, V19: V19a0 * a0, mixed: false, share: Fcore + Ffan > 0 ? Ffan / (Fcore + Ffan) : 0,
    ts: [[0, 0, T0], [13, s13, Tt13], [19, s13 - Rc * Math.log(fig.pifn), fanFlows && ok ? T19T0 * T0 : T0]],
  };
  return {
    ok, status: ok ? 'ok' : why === 'no-thrust' || why === 'at-rest' ? 'no-thrust' : 'no-cycle', why,
    stations: [0, 2, 3, 4, 5, 9],
    T: { 0: T0, 2: Tt2, 3: Tt3, 4: Tt4, 5: Tt5, 7: Tt5, 9: Tt5, 13: Tt13, 19: Tt13 },
    ts, T0, a0, tr, tl: Tt4 / T0, tlAB: null, tc, tt, F, f,
    S: ok ? (f / ((1 + alpha) * F)) * 1e6 : 0, // 7-52z
    etaT, etaP, eta0: etaT * etaP, V0: a0 * M0, V9: V9a0 * a0, fan, prop: null,
    real: { pid, etaC, etaTurb: turbineEta(tt, fig.et), etaF, pt9p9, M9, pt19p19 },
  };
}

function mixed(i: CycleInputs, fig: Figures): CycleResult {
  const { M0, Tt4, T0, Tt7 } = i;
  const { gc, gt, gAB } = fig;
  const Rc = gasR(gc);
  const { a0, tr, pr, pid, tl, tc, tf, etaC, etaF, f, m, pic, pif } = front(i, fig);
  // 7-91: the turbine drops the core to the fan's total pressure, πt = πf/(πc·πb)
  const pt = pif / (pic * fig.pib);
  const tt = pt ** (fig.et / ex(gt));
  // 7-92: the turbine balance then fixes the bypass ratio
  const alpha = tf > 1 ? (fig.etam * m * (tl / tr) * (1 - tt) - (tc - 1)) / (tf - 1) : -1;
  const a = Math.max(0, alpha);
  const Tt2 = T0 * tr, Tt3 = Tt2 * tc, Tt5 = Tt4 * tt, Tt13 = Tt2 * tf;
  // constant-pressure mixing of 1 + f kilograms of gas with α of air (7-73c, 7-74)
  const a1 = a / m;
  const g6 = mix(gt, gc, a1);
  const Tt6 = (gt.cp * Tt5 + a1 * gc.cp * Tt13) / ((1 + a1) * g6.cp);
  const lit = Tt7 !== undefined;
  let why: Reason | null = null;
  if (Tt3 >= Tt4) why = 'compressor-too-hot';
  else if (tr * tc <= 1) why = 'at-rest';
  else if (!(alpha >= 0) || !(pt < 1)) why = 'mixer-pressure';
  else if (lit && Tt7 <= Tt6) why = 'afterburner-cold';
  // fuel per kilogram of all the air: the core's f/(1+α), plus the afterburner's (7-89)
  const fc = f / (1 + a);
  const mm = fig.fuelMass ? 1 + fc : 1;
  const fAB = lit && !why
    ? (fig.fuelMass ? (mm * (gAB.cp * Tt7 - g6.cp * Tt6)) / (fig.etaAB * HPR - gAB.cp * Tt7) : (gAB.cp * Tt7 - g6.cp * Tt6) / (fig.etaAB * HPR))
    : 0;
  const f0 = fc + fAB, m0 = fig.fuelMass ? 1 + f0 : 1;
  const g9 = lit ? gAB : g6, R9 = gasR(g9), Tt9 = lit ? Tt7 : Tt6;
  const pt9p9 = fig.p0p9 * pr * pid * pif * fig.piM * (lit ? fig.piAB : 1) * fig.pin;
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

  const P2 = pr * pid, P3 = P2 * pic, P4 = P3 * fig.pib, P5 = P4 * pt, P6 = P5 * fig.piM, P7 = P6 * (lit ? fig.piAB : 1);
  const ts: [Station, number, number][] = [[0, 0, T0], [2, sOf(gc, Tt2, T0, P2), Tt2], [3, sOf(gc, Tt3, T0, P3), Tt3],
    [4, sOf(gt, Tt4, T0, P4), Tt4], [5, sOf(gt, Tt5, T0, P5), Tt5], [6, sOf(g6, Tt6, T0, P6), Tt6]];
  if (lit) ts.push([7, sOf(gAB, Tt7, T0, P7), Tt7]);
  ts.push([9, sOf(g9, Tt9, T0, P7 * fig.pin), ok ? T9T0 * T0 : Tt9]);
  const s13 = sOf(gc, Tt13, T0, P2 * pif);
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
    real: { pid, etaC, etaTurb: turbineEta(tt, fig.et), etaF, pt9p9, M9 },
  };
}
