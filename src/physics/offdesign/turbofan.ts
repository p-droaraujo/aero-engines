import type { CycleInputs } from '../types';
import type { Figures } from '../real/figures';
import { realTurbofan, type FanMatch } from '../real/turbofan';
import { exp, root, throat } from './common';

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
export function coreOf(d: CycleInputs, fig: Figures, Tt2: number, Pt2P0: number): FanCore | null {
  const r = realTurbofan(d, fig), { gc, gt } = fig;
  const pic = d.pic ?? 1, pif = d.pif ?? 1, alpha = r.fan!.alpha, tf = r.fan!.tf;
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
