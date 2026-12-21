import { HPR } from '../gas';
import type { CycleInputs, CycleResult, Reason, Station } from '../types';
import { gasR, type Figures, type Gas } from './figures';
import { ramRecovery } from './turbojet';

/** γ/(γ−1): π = τ^(γ/(γ−1)) */
const ex = (g: Gas): number => g.gamma / (g.gamma - 1);
/** entropy change of a leg in its own gas, from its total temperature and pressure ratios */
const ds = (g: Gas, tau: number, pi: number): number => g.cp * Math.log(tau) - gasR(g) * Math.log(pi);
const turbineEta = (tt: number, et: number) => (tt > 0 && tt < 1 ? (1 - tt) / (1 - tt ** (1 / et)) : 1);

/** Where a fixed turboprop settles: its compression, its two turbines, and the propeller efficiency at that speed. */
export interface PropMatch {
  tc: number; pc: number;
  ttH: number; ptH: number;
  ttL: number; ptL: number;
  etaProp: number;
}

/** What the cycle fixes before the power turbine: everything but τtL. */
function core({ M0, Tt4, T0, pic = 1 }: CycleInputs, fig: Figures, match?: PropMatch) {
  const { gc, gt } = fig;
  const a0 = Math.sqrt(gc.gamma * gasR(gc) * T0); // 7-114c
  const tr = 1 + ((gc.gamma - 1) / 2) * M0 * M0; // 7-114e
  const pr = tr ** ex(gc); // 7-114f
  const pid = fig.pid * (fig.ramRecovery ? ramRecovery(M0) : 1); // 7-114g to 7-114i
  const tl = (gt.cp * Tt4) / (gc.cp * T0); // 7-114j
  const tc = match?.tc ?? pic ** (1 / (ex(gc) * fig.ec)); // 7-114k
  const etaC = tc > 1 ? (pic ** (1 / ex(gc)) - 1) / (tc - 1) : 1; // 7-114l
  const burn = (fig.etab * HPR) / (gc.cp * T0);
  const f = fig.fuelMass ? (tl - tr * tc) / (burn - tl) : (tl - tr * tc) / burn; // 7-114m
  const m = fig.fuelMass ? 1 + f : 1;
  const ttH = match?.ttH ?? 1 - (1 / (fig.etam * m)) * (tr / tl) * (tc - 1); // 7-114n: the gas generator turbine drives the compressor
  const ptH = match?.ptH ?? (ttH > 0 ? ttH ** (ex(gt) / fig.et) : 0); // 7-114o
  // total to static pressure at the nozzle exit before the power turbine's share, P0/P9 = 1
  const pre = fig.p0p9 * pr * pid * pic * fig.pib * ptH * fig.pin;
  return { a0, tr, pr, pid, tl, tc, etaC, f, m, ttH, ptH, pre };
}

/**
 * Real turboprop (Mattingly 1996, Sec. 7-7, Eqs. 7-114). The gas generator turbine drives the compressor;
 * the power turbine, through a gearbox, drives the propeller. The design choice is the total turbine
 * temperature ratio τt = τtH·τtL, as in the ideal turboprop (Sec. 5-13), which is this cycle with IDEAL_FIGURES.
 * Work coefficients, C = power/(ṁ0·cpc·T0), per kilogram of core air:
 *   propeller  Cprop = ηprop·ηg·ηm·(1 + f)·τλ·τtH·(1 − τtL)
 *   core jet   Cc = (γc − 1)·M0·((1 + f)·V9/a0 − M0)
 * The nozzle is fully expanded, P9 = P0; the book's convergent nozzle may choke instead.
 */
export const realTurboprop = (inputs: CycleInputs, fig: Figures): CycleResult => run(inputs, fig);

/** Off-design: the turboprop at the ratios its built hardware settles at. */
export const matchedTurboprop = (i: Pick<CycleInputs, 'M0' | 'T0' | 'Tt4'>, fig: Figures, match: PropMatch): CycleResult =>
  run({ ...i, pic: match.pc, tt: match.ttH * match.ttL, etaProp: match.etaProp }, fig, match);

function run(inputs: CycleInputs, fig: Figures, match?: PropMatch): CycleResult {
  const { M0, Tt4, T0, tt = 0.5, etaProp = 0.83 } = inputs;
  const { gc, gt } = fig;
  const Rc = gasR(gc), Rt = gasR(gt);
  const { a0, tr, pid, tl, tc, etaC, f, m, ttH, ptH, pre } = core(inputs, fig, match);
  const ttL = match?.ttL ?? tt / ttH;
  const ptL = match?.ptL ?? (ttL > 0 ? ttL ** (ex(gt) / fig.etL) : 0); // 7-114v
  const pt9p9 = pre * ptL; // 7-114x
  const Tt2 = T0 * tr, Tt3 = Tt2 * tc, Tt45 = Tt4 * ttH, Tt5 = Tt45 * ttL;
  let why: Reason | null = null;
  // the same order of checks as the ideal turboprop
  if (Tt3 >= Tt4) why = 'compressor-too-hot';
  else if (tr * tc <= 1 || M0 <= 0) why = 'at-rest';
  else if (!(ttH > 0)) why = 'turbine-work';
  else if (ttL >= 1) why = 'no-shaft-power';
  else if (pt9p9 <= 1) why = 'exhaust-pressure';
  const M9 = why ? 0 : Math.sqrt((2 / (gt.gamma - 1)) * (pt9p9 ** (1 / ex(gt)) - 1));
  const T9T0 = why ? 1 : ((tl * tt) / pt9p9 ** (1 / ex(gt))) * (gc.cp / gt.cp);
  // 7-114ab: (V9/a0)² = 2·τλ·τt/(γc − 1)·[1 − (Pt9/P9)^−((γt−1)/γt)]
  const V9a0 = why ? 0 : M9 * Math.sqrt((gt.gamma * Rt * T9T0) / (gc.gamma * Rc));
  const Cprop = why ? 0 : etaProp * fig.etg * fig.etam * m * tl * ttH * (1 - ttL); // 7-114ac
  const Cc = why ? 0 : (gc.gamma - 1) * M0 * (m * V9a0 - M0); // 7-114ad; its pressure term drops out with P0/P9 = 1
  const C = Cprop + Cc; // 7-114ae
  const F = M0 > 0 ? (C * gc.cp * T0) / (a0 * M0) : 0; // 7-114af
  if (!why && F <= 0) why = 'no-thrust';
  const ok = why === null;
  const fuel = (f * HPR) / (gc.cp * T0);
  // what the engine makes: shaft power into the propeller plus the jet's kinetic energy gain. ηT is that over the
  // fuel, as for the other engines, so ηT·ηP = η0; the book's Eq. 7-104 divides Ctot by the fuel instead, which is η0
  const made = Cprop / etaProp + ((gc.gamma - 1) / 2) * (m * V9a0 ** 2 - M0 ** 2);
  const etaT = ok ? made / fuel : 0;
  const etaP = ok ? C / made : 0; // 7-105 (7-114ak)
  // T–s: entropy added leg by leg in the gas of each leg, from the free stream, as in the turbojet
  const s2 = ds(gc, 1, pid), s3 = s2 + ds(gc, tc, inputs.pic ?? 1), s4 = s3 + ds(gt, Tt4 / Tt3, fig.pib);
  const s5 = s4 + (ptH > 0 && ptL > 0 ? ds(gt, tt, ptH * ptL) : 0);
  const ts: [Station, number, number][] = [[0, 0, T0], [2, s2, Tt2], [3, s3, Tt3], [4, s4, Tt4], [5, s5, Tt5], [9, s5 + ds(gt, 1, fig.pin), ok ? T9T0 * T0 : Tt5]];
  return {
    ok, status: ok ? 'ok' : why === 'no-thrust' || why === 'at-rest' ? 'no-thrust' : 'no-cycle', why,
    stations: [0, 2, 3, 4, 5, 9],
    T: { 0: T0, 2: Tt2, 3: Tt3, 4: Tt4, 5: Tt5, 7: Tt5, 9: Tt5 },
    ts, T0, a0, tr, tl: Tt4 / T0, tlAB: null, tc, tt, F, f,
    S: ok ? (f / F) * 1e6 : 0, // 7-114ag
    etaT, etaP, eta0: etaT * etaP, V0: a0 * M0, V9: V9a0 * a0, fan: null,
    prop: {
      Cprop, Ccore: Cc, share: C > 0 ? Cprop / C : 0,
      // shaft power into the propeller, after the gearbox, kW per kg/s of core air
      power: ok ? (Cprop / etaProp) * gc.cp * T0 / 1000 : 0, ttH, ttL,
    },
    real: { pid, etaC, etaTurb: match ? (1 - ttH) / (1 - ptH ** (1 / ex(gt))) : turbineEta(ttH, fig.et), etaL: match && ttL < 1 ? (1 - ttL) / (1 - ptL ** (1 / ex(gt))) : turbineEta(ttL, fig.etL), pt9p9, M9 },
  };
}

/**
 * τt = τtH·τtL* that maximizes the work coefficient, so the thrust, at a fixed fuel flow (Mattingly Eqs. 7-114q
 * to 7-114t, for P9 = P0). τtL* appears on both sides, so it is iterated from the value it takes for etL = 1.
 * With IDEAL_FIGURES it is the ideal optimumTt.
 */
export function realOptimumTt(inputs: CycleInputs, fig: Figures): number {
  const { M0, etaProp = 0.83 } = inputs;
  const { gc, gt } = fig;
  const { tl, ttH, pre, ptH } = core(inputs, fig);
  const x = 1 / ex(gt);
  const Pi = (pre / ptH) ** x; // 7-114r: (πr·πd·πc·πb·πn)^((γt−1)/γt)
  const A = (((gc.gamma - 1) / 2) * M0 * M0) / (tl * ttH * (etaProp * fig.etg * fig.etam) ** 2); // 7-114q
  const hp = ttH ** (-1 / fig.et) / Pi;
  let t = hp + A; // 7-114s
  for (let i = 0; i < 200; i++) {
    const next = hp * t ** (-(1 - fig.etL) / fig.etL) + A * (1 + ((1 - fig.etL) / fig.etL) * hp * t ** (-1 / fig.etL)) ** 2; // 7-114t
    if (Math.abs(next - t) < 1e-12) { t = next; break; }
    t = next;
  }
  return ttH * t;
}
