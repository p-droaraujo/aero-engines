import type { CycleInputs } from '../types';
import type { Figures } from '../real/figures';
import { matchedTurboprop, realTurboprop, type PropMatch } from '../real/turboprop';
import { exp, inletOf, PIC_MARGIN, root, stopped, throat, type Flight, type FlyResult, type Limits } from './common';

/**
 * Propeller efficiency over its best, against flight Mach (Sec. 8-7): constant from Mach 0.1 to 0.7, where the blade
 * tips near the speed of sound. Below Mach 0.1 it falls to zero at rest, and the thrust stays that of Mach 0.1.
 * The book ends the line at Mach 0.85.
 */
export const propShape = (M0: number): number => (M0 <= 0.1 ? 10 * M0 : M0 <= 0.7 ? 1 : 1 - (M0 - 0.7) / 3);

/**
 * A turboprop built at `design` and flown at `flight` (Mattingly 1996, Sec. 8-7, Eqs. 8-76).
 * - Both turbine inlets are choked, so the gas generator turbine keeps its design ratios and the compressor follows
 *   Tt4/Tt2, as in a turbojet with a choked nozzle (8-73); the turbine inlet sets the air flow (8-72).
 * - The free power turbine sits between that throat and the exhaust nozzle: πtL/√τtL times the nozzle's mass flow
 *   parameter is constant (8-75). While the nozzle is choked, it keeps its design ratio too.
 * - Whatever it gives goes to the propeller, whose pitch takes it up at any speed. `etaProp` is the design's, at its speed.
 * As for the other engines, the change in 1 + f is left out of the matching and the nozzle expands the gas fully.
 */
export function flyTurboprop(
  design: CycleInputs & { P0: number }, flight: Flight, fig: Figures,
  limits: Limits = { Tt4: design.Tt4, pic: (design.pic ?? 1) * PIC_MARGIN },
): FlyResult {
  const { gc, gt } = fig, picR = design.pic ?? 1, etaR = design.etaProp ?? 0.83;
  const built = realTurboprop(design, fig), here = { tt: design.tt ?? 0.5, etaProp: etaR };
  const grounded = (cycle: FlyResult['cycle']): FlyResult => ({ cycle, Tt4: design.Tt4, limit: null, pic: picR, mdot: 1, mc2: 1, choked: false, prop: here });
  if (!built.ok) return grounded(built);
  // no compression: nothing for the gas generator turbine to hold
  if (!(built.tc > 1)) return grounded(stopped(built, 'low-compression'));
  const { etaC, etaTurb, etaL } = built.real!, { ttH, ttL } = built.prop!;

  const R = inletOf(fig, design.M0, design.T0, design.P0), X = inletOf(fig, flight.M0, flight.T0, flight.P0);
  const turbine = (tt: number, eta: number) => Math.max(0, 1 - (1 - tt) / eta) ** exp(gt);
  const ptH = turbine(ttH, etaTurb!), ptLR = turbine(ttL, etaL!);
  const ahead = (Pt2P0: number, pc: number) => Pt2P0 * pc * fig.pib * ptH * fig.pin; // Pt9/P0 without the power turbine
  const K = throat(ahead(R.Pt2P0, picR) * ptLR, gt) * (ptLR / Math.sqrt(ttL));
  const etaProp = Math.min(1, (etaR * propShape(flight.M0)) / propShape(design.M0));

  const settle = (Tt4: number): (PropMatch & { choked: boolean }) | null => {
    const tc = 1 + (built.tc - 1) * ((Tt4 / X.Tt2) / (design.Tt4 / R.Tt2)), pc = (1 + etaC! * (tc - 1)) ** exp(gc);
    const open = (t: number) => throat(ahead(X.Pt2P0, pc) * turbine(t, etaL!), gt);
    const spare = (t: number) => open(t) * (turbine(t, etaL!) / Math.sqrt(t)) - K;
    if (!(spare(1) > 0)) return null;
    const t = root(spare, 1 - etaL! + 1e-9, 1);
    return { tc, pc, ttH, ptH, ttL: t, ptL: turbine(t, etaL!), etaProp, choked: open(t) === 1 };
  };

  let Tt4 = Math.min(flight.Tt4, limits.Tt4);
  let limit: FlyResult['limit'] = flight.Tt4 > limits.Tt4 ? 'Tt4' : null;
  let m = settle(Tt4);
  if (m && m.pc > limits.pic * (1 + 1e-12)) {
    // πc depends on Tt4/Tt2 alone: the throttle that puts the compressor back at its limit
    const tc = 1 + (limits.pic ** (1 / exp(gc)) - 1) / etaC!;
    Tt4 = X.Tt2 * ((tc - 1) / (built.tc - 1)) * (design.Tt4 / R.Tt2);
    limit = 'pic';
    m = settle(Tt4);
  }
  const at: PropMatch = m ?? { tc: 1, pc: 1, ttH: 1, ptH: 1, ttL: 1, ptL: 1, etaProp };
  let cycle = matchedTurboprop({ M0: flight.M0, T0: flight.T0, Tt4 }, fig, at);
  if (!m) cycle = stopped(cycle, 'below-idle');
  const mdot = m ? ((X.P0 * X.Pt2P0 * m.pc) / (R.P0 * R.Pt2P0 * picR)) * Math.sqrt(design.Tt4 / Tt4) : 0;
  return {
    cycle, Tt4, limit, pic: at.pc, mdot,
    mc2: mdot * Math.sqrt(X.Tt2 / R.Tt2) * ((R.P0 * R.Pt2P0) / (X.P0 * X.Pt2P0)),
    choked: m?.choked ?? false, prop: { tt: at.ttH * at.ttL, etaProp },
  };
}
