import type { CycleInputs } from '../types';
import type { Figures } from '../real/figures';
import { matchedTurbofan, realTurbofan, type FanMatch } from '../real/turbofan';
import { exp, inletOf, PIC_MARGIN, root, stopped, throat, type Flight, type FlyResult, type Limits } from './common';

/**
 * The built engine: its ratios at the design point, split between the two spools. The fan and the low-pressure turbine
 * turn on one, the core compressor and the high-pressure turbine on the other. The fan's root feeds the core, so
 * τc = τf·τcH and πc = πf·πcH (Mattingly's station 13 is also his 2.5).
 */
export interface FanCore {
  /** total temperature at the compressor inlet, K, and the throttle, K */
  Tt2: number;
  Tt4: number;
  /** Pt2 over ambient */
  Pt2P0: number;
  pif: number; tf: number;
  picH: number; tcH: number;
  /** turbines, high and low pressure */
  ttH: number; ptH: number;
  ttL: number; ptL: number;
  alpha: number;
  /** adiabatic efficiencies, fixed */
  etaF: number; etaCH: number; etaTL: number;
}

export interface FanPoint extends FanMatch { choked: boolean }

/**
 * Where that engine settles with other air at the inlet or another throttle (Sec. 8-5, Eqs. 8-52). Fixed: the throat areas
 * at the inlet of each turbine and at the two nozzles, and the adiabatic efficiencies.
 * - Both turbine inlets are choked, so the high-pressure turbine keeps its design ratio, and its shaft balance sets
 *   the core compressor (8-48).
 * - The low-pressure turbine keeps its ratio too while the core nozzle is choked; once it unchokes it expands the gas less.
 * - The core flow follows the choked turbine and the bypass flow the fan nozzle: their ratio is α (8-46).
 * - The low-pressure shaft balance sets the fan (8-50).
 * For a given fan temperature ratio the rest follows in order, so one unknown is left. null: the engine does not hold itself.
 * As in the book, the change in 1 + f is left out of the matching.
 */
export function settleFan(R: FanCore, X: { Tt2: number; Tt4: number; Pt2P0: number }, fig: Figures): FanPoint | null {
  const { gc, gt } = fig;
  const heat = X.Tt4 / X.Tt2 / (R.Tt4 / R.Tt2);
  const piL = (tt: number) => Math.max(0, 1 - (1 - tt) / R.etaTL) ** exp(gt);
  const flowL = (tt: number) => piL(tt) / Math.sqrt(tt);
  const coreNozzle = (Pt2P0: number, pf: number, pcH: number, ptL: number) => throat(Pt2P0 * pf * pcH * fig.pib * R.ptH * ptL * fig.pin, gt);
  const fanNozzle = (Pt2P0: number, pf: number) => throat(Pt2P0 * pf * fig.pifn, gc);
  const K = flowL(R.ttL) * coreNozzle(R.Pt2P0, R.pif, R.picH, R.ptL), fanR = fanNozzle(R.Pt2P0, R.pif);
  if (!(K > 0) || !(fanR > 0)) return null;
  // the turbine with the core nozzle choked: the design one, unless the design nozzle is itself not choked
  const ttMin = flowL(R.ttL) === K ? R.ttL : root((tt) => flowL(tt) - K, 1 - R.etaTL + 1e-9, R.ttL);

  const at = (tf: number) => {
    const tcH = 1 + (R.tcH - 1) * heat * (R.tf / tf);
    const pf = (1 + R.etaF * (tf - 1)) ** exp(gc), pcH = (1 + R.etaCH * (tcH - 1)) ** exp(gc);
    // the low-pressure turbine passes its choked inlet flow through the core nozzle: the flow rises with τtL, so one solution
    const flow = (tt: number) => flowL(tt) * coreNozzle(X.Pt2P0, pf, pcH, piL(tt));
    const choked = coreNozzle(X.Pt2P0, pf, pcH, piL(ttMin)) === 1, open = !choked && flow(1) <= K;
    const ttL = choked ? ttMin : open ? 1 : root((tt) => flow(tt) - K, ttMin, 1);
    const alpha = R.alpha * (R.picH / pcH) * Math.sqrt(heat * (R.tf / tf)) * (fanNozzle(X.Pt2P0, pf) / fanR);
    const balance = 1 + (R.tf - 1) * ((1 - ttL) / (1 - R.ttL)) * heat * ((1 + R.alpha) / (1 + alpha));
    return { tf, pf, tcH, pcH, ttL, ptL: piL(ttL), alpha, open, balance };
  };
  // the balance asks for less than any large τf and, where the engine runs, for more than 1: one crossing
  const p = at(root((tf) => tf - at(tf).balance, 1, 1 + (R.tf - 1) * heat * (1 + R.alpha) / (1 - R.ttL) + 1e-9));
  if (p.open || !(p.tf > 1 + 1e-9)) return null;
  return {
    tf: p.tf, pf: p.pf, tc: p.tf * p.tcH, pc: p.pf * p.pcH, tt: R.ttH * p.ttL, pt: R.ptH * p.ptL, alpha: p.alpha,
    choked: coreNozzle(X.Pt2P0, p.pf, p.pcH, p.ptL) === 1,
  };
}

/** The built engine's reference, from its design cycle: the single turbine of the design, split between the two shafts. */
function coreOf(d: CycleInputs, fig: Figures, Tt2: number, Pt2P0: number): FanCore | null {
  const r = realTurbofan({ ...d, mixed: false }, fig), { gc, gt } = fig;
  const pic = d.pic ?? 1, pif = d.pif ?? 1, alpha = d.alpha ?? 0, tf = r.fan!.tf;
  if (!(pif > 1) || !(pic > pif)) return null;
  const tcH = r.tc / tf, picH = pic / pif;
  // the work of the whole turbine is (τc − 1) + α(τf − 1); the core compressor's part is τc − τf
  const ttH = 1 - (1 - r.tt) * ((r.tc - tf) / (r.tc - 1 + alpha * (tf - 1))), ttL = r.tt / ttH;
  const poly = exp(gt) / fig.et, ptL = ttL ** poly;
  return {
    Tt2, Tt4: d.Tt4, Pt2P0, pif, tf, picH, tcH, ttH, ptH: ttH ** poly, ttL, ptL, alpha,
    etaF: (pif ** (1 / exp(gc)) - 1) / (tf - 1), etaCH: (picH ** (1 / exp(gc)) - 1) / (tcH - 1), etaTL: (1 - ttL) / (1 - ptL ** (1 / exp(gt))),
  };
}

/**
 * A two-spool turbofan with separate exhausts, built at `design` and flown at `flight` (Mattingly 1996, Sec. 8-5).
 * The fan pressure ratio and the bypass ratio are results too: they come back in `fan`. πc is the overall pressure ratio.
 */
export function flyTurbofan(
  design: CycleInputs & { P0: number }, flight: Flight, fig: Figures,
  limits: Limits = { Tt4: design.Tt4, pic: (design.pic ?? 1) * PIC_MARGIN },
): FlyResult {
  const picR = design.pic ?? 1, fanR = { pif: design.pif ?? 1, alpha: design.alpha ?? 0 };
  const built = realTurbofan({ ...design, mixed: false }, fig);
  const grounded = (cycle: FlyResult['cycle']): FlyResult => ({ cycle, Tt4: design.Tt4, limit: null, pic: picR, mdot: 1, mc2: 1, choked: false, fan: fanR });
  if (!built.ok) return grounded(built);
  const A = inletOf(fig, design.M0, design.T0, design.P0), X = inletOf(fig, flight.M0, flight.T0, flight.P0);
  const R = coreOf(design, fig, A.Tt2, A.Pt2P0);
  // as with the turbojet, a design with little compression may be a balance the engine does not hold
  const home = R && settleFan(R, R, fig);
  if (!R || !home || Math.abs(home.tf - R.tf) > 1e-6) return grounded(stopped(built, 'low-compression'));

  const settle = (Tt4: number) => settleFan(R, { Tt2: X.Tt2, Pt2P0: X.Pt2P0, Tt4 }, fig);
  let Tt4 = Math.min(flight.Tt4, limits.Tt4);
  let limit: FlyResult['limit'] = flight.Tt4 > limits.Tt4 ? 'Tt4' : null;
  let m = settle(Tt4);
  if (m && m.pc > limits.pic * (1 + 1e-12)) {
    // πc rises with Tt4: ease the throttle until the compressor is back at its limit
    Tt4 = root((T) => (settle(T)?.pc ?? 0) - limits.pic, X.Tt2, Tt4);
    limit = 'pic';
    m = settle(Tt4);
    if (m && m.pc > limits.pic * (1 + 1e-6)) m = null;
  }
  const M = m ?? { tc: 1, pc: 1, tf: 1, pf: 1, tt: 1, pt: 1, alpha: fanR.alpha, choked: false };
  let cycle = matchedTurbofan({ M0: flight.M0, T0: flight.T0, Tt4 }, fig, M);
  if (!m) cycle = stopped(cycle, 'below-idle');
  // the choked turbine sets the core flow; the bypass comes on top of it (8-52x)
  const mdot = m ? ((X.P0 * X.Pt2P0 * m.pc) / (A.P0 * A.Pt2P0 * picR)) * Math.sqrt(design.Tt4 / Tt4) * ((1 + m.alpha) / (1 + fanR.alpha)) : 0;
  return {
    cycle, Tt4, limit, pic: M.pc, mdot,
    mc2: mdot * Math.sqrt(X.Tt2 / A.Tt2) * ((A.P0 * A.Pt2P0) / (X.P0 * X.Pt2P0)),
    choked: M.choked, fan: { pif: M.pf, alpha: M.alpha },
  };
}
