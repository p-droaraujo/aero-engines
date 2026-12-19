import type { CycleInputs, Reason } from '../types';
import type { Figures } from '../real/figures';
import { matchedTurbofan, realTurbofan } from '../real/turbofan';
import { inletOf, PIC_MARGIN, root, stopped, type Flight, type FlyResult, type Limits } from './common';
import { mixedCore, settleMixed } from './mixed';
import { coreOf, settleFan, type FanPoint } from './turbofan';

/**
 * A two-spool turbofan built at `design` and flown at `flight` (Mattingly 1996): separate exhausts, Sec. 8-5, or mixed,
 * Sec. 8-6, with an optional afterburner. The fan pressure ratio and the bypass ratio are results too: they come back in
 * `fan`. πc is the overall pressure ratio. The core is matched dry: a lit afterburner acts only after it.
 */
export function flyTurbofan(
  design: CycleInputs & { P0: number }, flight: Flight, fig: Figures,
  limits: Limits = { Tt4: design.Tt4, pic: (design.pic ?? 1) * PIC_MARGIN },
): FlyResult {
  const picR = design.pic ?? 1, mixes = !!design.mixed, dry = { ...design, Tt7: undefined };
  const built = realTurbofan(design, fig);
  const fanR = { pif: design.pif ?? 1, alpha: built.fan!.alpha };
  const grounded = (cycle: FlyResult['cycle']): FlyResult => ({ cycle, Tt4: design.Tt4, limit: null, pic: picR, mdot: 1, mc2: 1, choked: false, fan: fanR, alphaR: fanR.alpha });
  if (!built.ok) return grounded(built);
  const A = inletOf(fig, design.M0, design.T0, design.P0), X = inletOf(fig, flight.M0, flight.T0, flight.P0);
  type At = { Tt2: number; Tt4: number; Pt2P0: number };
  type Held = FanPoint | Reason;
  let hold: ((x: At) => Held) | null = null;
  if (mixes) { const R = mixedCore(dry, fig, A.Tt2, A.Pt2P0); if (R) hold = (x) => settleMixed(R, x, fig); }
  else { const R = coreOf(dry, fig, A.Tt2, A.Pt2P0); if (R) hold = (x) => settleFan(R, x, fig) ?? 'below-idle'; }
  // as with the turbojet, a design with little compression may be a balance the engine does not hold
  const home = hold?.({ Tt2: A.Tt2, Pt2P0: A.Pt2P0, Tt4: design.Tt4 });
  if (!hold || !home || typeof home === 'string' || Math.abs(home.pf / fanR.pif - 1) > 1e-6) return grounded(stopped(built, 'low-compression'));

  const settle = (Tt4: number) => hold({ Tt2: X.Tt2, Pt2P0: X.Pt2P0, Tt4 });
  let Tt4 = Math.min(flight.Tt4, limits.Tt4);
  let limit: FlyResult['limit'] = flight.Tt4 > limits.Tt4 ? 'Tt4' : null;
  let m = settle(Tt4);
  if (m === 'no-bypass' || (typeof m !== 'string' && m.pc > limits.pic * (1 + 1e-12))) {
    // πc rises with Tt4: ease the throttle until the compressor is back at its limit
    const T = root((x) => { const p = settle(x); return typeof p === 'string' ? (p === 'no-bypass' ? limits.pic : -limits.pic) : p.pc - limits.pic; }, X.Tt2, Tt4);
    const p = settle(T);
    if (typeof p !== 'string' && Math.abs(p.pc / limits.pic - 1) < 1e-6) { Tt4 = T; limit = 'pic'; m = p; }
    else if (typeof m !== 'string') m = 'below-idle';
  }
  const M: FanPoint = typeof m !== 'string' ? m : { tc: 1, pc: 1, tf: 1, pf: 1, tt: 1, pt: 1, alpha: fanR.alpha, choked: false, ...(mixes ? { piM: fig.piM } : {}) };
  let cycle = matchedTurbofan({ M0: flight.M0, T0: flight.T0, Tt4, Tt7: mixes ? flight.Tt7 : undefined }, fig, M);
  if (typeof m === 'string') cycle = stopped(cycle, m);
  // the choked turbine sets the core flow; the bypass comes on top of it (8-52x)
  const mdot = typeof m !== 'string' ? ((X.P0 * X.Pt2P0 * m.pc) / (A.P0 * A.Pt2P0 * picR)) * Math.sqrt(design.Tt4 / Tt4) * ((1 + m.alpha) / (1 + fanR.alpha)) : 0;
  return {
    cycle, Tt4, limit, pic: M.pc, mdot,
    mc2: mdot * Math.sqrt(X.Tt2 / A.Tt2) * ((A.P0 * A.Pt2P0) / (X.P0 * X.Pt2P0)),
    choked: M.choked, fan: { pif: M.pf, alpha: M.alpha }, alphaR: fanR.alpha,
  };
}
