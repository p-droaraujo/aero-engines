import { HPR } from '../gas';
import type { CycleInputs, CycleResult, Reason, Station } from '../types';
import { gasR, type Figures, type Gas } from './figures';

/** π = τ^(γ/(γ−1)) and back */
const exp = (g: Gas): number => g.gamma / (g.gamma - 1);

/** Ram recovery of the standard supersonic inlet (Mattingly Eqs. 7-20d, 7-20e). */
export const ramRecovery = (M0: number): number => (M0 <= 1 ? 1 : 1 - 0.075 * (M0 - 1) ** 1.35);

interface Shape {
  /** the engine has a compressor and a turbine (turbojet) or neither (ramjet) */
  core: boolean;
}

/**
 * Real turbojet, with an optional afterburner, and the real ramjet as the same cycle without a
 * compressor or turbine. Mattingly 1996, Sec. 7-4, Eqs. 7-20a to 7-20y; the afterburner as in Sec. 7-5.
 * The ideal turbojet (Sec. 5-7) is this cycle with IDEAL_FIGURES.
 */
function realCore({ M0, Tt4, T0, pic = 1, Tt7 }: CycleInputs, fig: Figures, { core }: Shape): CycleResult {
  const { gc, gt, gAB } = fig;
  const Rc = gasR(gc), Rt = gasR(gt), RAB = gasR(gAB);
  const a0 = Math.sqrt(gc.gamma * Rc * T0); // 7-20c
  const V0 = a0 * M0;
  const tr = 1 + ((gc.gamma - 1) / 2) * M0 * M0; // 7-20d
  const pr = tr ** exp(gc);
  const pid = fig.pid * (fig.ramRecovery ? ramRecovery(M0) : 1); // 7-20e, f
  const tl = (gt.cp * Tt4) / (gc.cp * T0); // 7-20g, τλ with the gas change
  const pc = core ? pic : 1;
  const tc = pc ** (1 / (exp(gc) * fig.ec)); // 7-20h
  const etaC = tc > 1 ? (pc ** (1 / exp(gc)) - 1) / (tc - 1) : 1; // 7-20i
  const burn = (fig.etab * HPR) / (gc.cp * T0);
  // 7-20j; the ideal cycle neglects the fuel mass and keeps one gas, f = cp·T0·(τλ − τr·τc)/(ηb·hPR)
  const f = fig.fuelMass ? (tl - tr * tc) / (burn - tl) : (tl - tr * tc) / burn;
  const m = fig.fuelMass ? 1 + f : 1;
  // 7-20k: the turbine drives the compressor through the shaft, ηm, with 1 + f through the turbine
  const tt = core ? 1 - (1 / (fig.etam * m)) * (tr / tl) * (tc - 1) : 1;
  const pt = core && tt > 0 ? tt ** (exp(gt) / fig.et) : 1; // 7-20l
  const etaTurb = core && tt > 0 && tt < 1 ? (1 - tt) / (1 - tt ** (1 / fig.et)) : 1; // 7-20m

  const Tt2 = T0 * tr, Tt3 = Tt2 * tc, Tt5 = Tt4 * tt;
  const lit = Tt7 !== undefined;
  let why: Reason | null = null;
  // the same order of checks as the ideal cycles
  if (!core && tr <= 1) why = 'at-rest';
  else if (Tt3 >= Tt4) why = core ? 'compressor-too-hot' : 'ram-too-hot';
  else if (tr * tc <= 1) why = 'at-rest';
  else if (core && !(tt > 0)) why = 'turbine-work';
  else if (lit && Tt7 <= Tt5) why = 'afterburner-cold';

  // afterburner: heats 1 + f of gas from Tt5 to Tt7 at πAB (Sec. 7-5)
  const tlAB = lit ? (gAB.cp * Tt7) / (gc.cp * T0) : 0;
  const fAB = lit && !why
    ? (fig.fuelMass ? m * (tlAB - tl * tt) / ((fig.etaAB * HPR) / (gc.cp * T0) - tlAB) : (tlAB - tl * tt) / ((fig.etaAB * HPR) / (gc.cp * T0)))
    : 0;
  const f0 = f + fAB, m0 = fig.fuelMass ? 1 + f0 : 1;
  const gj = lit ? gAB : gt, Rj = lit ? RAB : Rt;
  // 7-20n: total to static pressure ratio across the nozzle exit
  const pt9p9 = fig.p0p9 * pr * pid * pc * fig.pib * pt * (lit ? fig.piAB : 1) * fig.pin;
  if (!why && pt9p9 <= 1) why = core ? 'turbine-work' : 'no-thrust';
  const tl9 = lit ? tlAB : tl * tt; // cp·Tt9/(cpc·T0)
  const M9 = why ? 0 : Math.sqrt((2 / (gj.gamma - 1)) * (pt9p9 ** (1 / exp(gj)) - 1)); // 7-20o
  const T9T0 = why ? 1 : (tl9 / pt9p9 ** (1 / exp(gj))) * (gc.cp / gj.cp); // 7-20p
  const V9a0 = why ? 0 : M9 * Math.sqrt((gj.gamma * Rj * T9T0) / (gc.gamma * Rc)); // 7-20q
  // 7-20r: momentum plus the pressure thrust of an under-expanded nozzle
  const F = why ? 0 : a0 * (m0 * V9a0 - M0 + (m0 * (Rj * T9T0) / (Rc * V9a0) * (1 - fig.p0p9)) / gc.gamma);
  if (!why && F <= 0) why = 'no-thrust';
  const ok = why === null;
  const ke = m0 * V9a0 ** 2 - M0 ** 2;
  const etaT = ok ? (a0 * a0 * ke) / (2 * f0 * HPR) : 0; // 7-20t
  const etaP = ok && ke > 0 ? (2 * V0 * F) / (a0 * a0 * ke) : 0; // 7-20u

  // T–s: entropy from each station's total state, s = cp·ln(Tt/Tt,prev) − R·ln(Pt/Pt,prev), in the gas of that leg
  const Tt9 = lit ? Tt7 : Tt5;
  const stations: Station[] = core ? (lit ? [0, 2, 3, 4, 5, 7, 9] : [0, 2, 3, 4, 5, 9]) : [0, 2, 4, 9];
  const T: Partial<Record<Station, number>> = core ? { 0: T0, 2: Tt2, 3: Tt3, 4: Tt4, 5: Tt5, 7: Tt9, 9: Tt9 } : { 0: T0, 2: Tt2, 4: Tt4, 9: Tt4 };
  const leg: Partial<Record<Station, [Gas, number, number]>> = {
    // [gas, total temperature ratio, total pressure ratio] from the previous station
    2: [gc, 1, pid], // Tt2 = Tt0; the ram rise itself is isentropic
    3: [gc, tc, pc],
    4: [gt, Tt4 / (core ? Tt3 : Tt2), fig.pib],
    5: [gt, tt, pt],
    7: [gAB, Tt7 !== undefined ? Tt7 / Tt5 : 1, fig.piAB],
  };
  let s = 0;
  const ts: [Station, number, number][] = [[0, 0, T0]];
  for (const st of stations.slice(1)) {
    if (st === 9) {
      // the nozzle: adiabatic, loses πn; the jet leaves at p9, static temperature T9
      s += -gasR(gj) * Math.log(fig.pin);
      ts.push([9, s, ok ? T9T0 * T0 : Tt9]);
      break;
    }
    const [g, tau, pi] = leg[st]!;
    s += g.cp * Math.log(tau) - gasR(g) * Math.log(pi);
    ts.push([st, s, T[st]!]);
  }

  return {
    ok,
    status: ok ? 'ok' : why === 'no-thrust' || why === 'at-rest' ? 'no-thrust' : 'no-cycle',
    why,
    stations,
    T,
    ts,
    T0,
    a0,
    tr,
    tl: Tt4 / T0,
    tlAB: lit ? Tt7 / T0 : null,
    tc,
    tt,
    F,
    f: f0,
    S: ok ? (f0 / F) * 1e6 : 0,
    etaT,
    etaP,
    eta0: etaT * etaP,
    V0,
    V9: V9a0 * a0,
    fan: null,
    prop: null,
    real: { pid, etaC: core ? etaC : null, etaTurb: core ? etaTurb : null, pt9p9, M9 },
  };
}

export const realTurbojet = (i: CycleInputs, fig: Figures): CycleResult => realCore(i, fig, { core: true });
export const realRamjet = (i: CycleInputs, fig: Figures): CycleResult => realCore(i, fig, { core: false });
