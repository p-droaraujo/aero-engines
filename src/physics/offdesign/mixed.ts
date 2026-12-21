import type { CycleInputs } from '../types';
import type { Figures, Gas } from '../real/figures';
import { mfp, mix, mixStreams, realTurbofan, tT } from '../real/turbofan';
import { exp, root, throat } from './common';
import { coreOf, type FanCore, type FanPoint } from './turbofan';

/** The built mixed turbofan: the two spools, and the mixer between the turbine and the nozzle. */
export interface MixedCore extends FanCore {
  /** 1 + f at the design: the core gas per kilogram of core air */
  m: number;
  /** core Mach number into the mixer, and the bypass over the core area there; M6 = 0 is a mixer so wide that nothing moves in it */
  M6: number;
  A16A6: number;
  /** what the nozzle throat passes */
  nozzle: number;
}

/** Subsonic Mach number of a mass flow parameter given over its sonic value. */
function machOf(g: Gas, x: number): number {
  if (x >= 1) return 1;
  const top = mfp(g, 1) * x;
  let M = x * 0.6;
  for (let n = 0; n < 30; n++) {
    const y = mfp(g, M) - top, d = (mfp(g, M) * (1 - M * M)) / (M * tT(g, M)), next = Math.min((M + 1) / 2, Math.max(M / 2, M - y / d));
    if (Math.abs(next - M) < 1e-14) return next;
    M = next;
  }
  return M;
}

interface Air { Tt2: number; Tt4: number; Pt2P0: number }

/** What the mixer and the nozzle make of a pair of spool states. */
function after(R: MixedCore, X: Air, fig: Figures, p: { tf: number; pf: number; pcH: number; ttL: number; ptL: number; alpha: number; M6: number; M16: number }) {
  const { gc, gt } = fig, a1 = p.alpha / R.m, g = mix(gt, gc, a1);
  const t16 = (X.Tt2 * p.tf) / (X.Tt4 * R.ttH * p.ttL);
  const tm = ((gt.cp + a1 * gc.cp * t16) / ((1 + a1) * g.cp));
  const ideal = p.M6 > 0 && a1 > 0 ? mixStreams(gt, gc, g, p.M6, p.M16, R.A16A6, a1, t16, tm)?.pi ?? null : 1;
  if (ideal === null) return null;
  const piM = fig.piM * ideal, pt = R.ptH * p.ptL;
  // (1 + α')·√Tt/Pt at the throat, over what a choked throat passes: equal to the built area
  const open = throat(X.Pt2P0 * p.pf * p.pcH * fig.pib * pt * piM * fig.pin, g);
  const asks = ((1 + a1) * Math.sqrt(p.ttL * tm)) / (p.ptL * piM) / mfp(g, 1);
  return { piM, open, asks };
}

/**
 * Where the mixed turbofan settles (Mattingly 1996, Sec. 8-6, Eqs. 8-58 to 8-66), with its nozzle area as built: a lit
 * afterburner opens the nozzle just enough to leave everything before it alone.
 * - The low-pressure turbine no longer ends at a nozzle but at the mixer. Its choked inlet makes its temperature ratio
 *   τtL set the core Mach number M6 there (8-61).
 * - Both streams meet at one static pressure, so the bypass Mach number M16 gives Pt16, and with it πcH (8-62).
 * - The high-pressure spool is that of the separate turbofan: a choked turbine at its design ratio. πcH gives τf (8-48).
 * - The mixer's two areas fix how much bypass air enters (8-58). It must equal the one that leaves the fan its work (8-50).
 * - The nozzle throat passes both streams (8-66).
 * The book iterates on τtL and the bypass ratio. Here M16 is found inside and τtL outside, each from an equation with a
 * single root; τf would not do for the search, since one τf can hold two balances.
 * A reason instead of a point: the throttle is too low, or the core's pressure keeps all the bypass air out.
 */
export function settleMixed(R: MixedCore, X: Air, fig: Figures): (FanPoint & { M6: number; M16: number }) | 'below-idle' | 'no-bypass' {
  const { gc, gt } = fig, xc = exp(gc), xt = exp(gt), heat = X.Tt4 / X.Tt2 / (R.Tt4 / R.Tt2);
  const piL = (tt: number) => Math.max(0, 1 - (1 - tt) / R.etaTL) ** xt;
  // MFP(M6)·πtL/√τtL is constant
  const lp = R.M6 > 0 ? ((mfp(gt, R.M6) / mfp(gt, 1)) * R.ptL) / Math.sqrt(R.ttL) : 0;

  const at = (ttL: number) => {
    const ptL = piL(ttL), M6 = lp > 0 ? machOf(gt, (lp * Math.sqrt(ttL)) / ptL) : 0;
    const p6 = tT(gt, M6) ** xt / (fig.pib * R.ptH * ptL), q6 = lp > 0 ? (R.m * R.A16A6) / (mfp(gt, M6) * fig.pib * R.ptH * ptL) : 0;
    const spools = (M16: number) => {
      const pcH = p6 / tT(gc, M16) ** xc, tcH = 1 + (pcH ** (1 / xc) - 1) / R.etaCH;
      const tf = tcH > 1 ? (R.tf * (R.tcH - 1) * heat) / (tcH - 1) : Infinity;
      const alpha = tf > 1 ? (1 + R.alpha) * ((1 - ttL) / (1 - R.ttL)) * heat * ((R.tf - 1) / (tf - 1)) - 1 : Infinity;
      return { pcH, tcH, tf, alpha };
    };
    let M16 = 0;
    if (lp > 0) {
      // a faster bypass stream asks for more air, and leaves the fan less work per kilogram
      M16 = root((M) => {
        const { pcH, tf, alpha } = spools(M);
        if (!(alpha < Infinity)) return -1;
        const flow = (q6 * mfp(gc, M) * Math.sqrt((X.Tt4 * R.ttH * ttL) / (X.Tt2 * tf))) / pcH;
        return (flow - alpha) / (1 + flow + Math.abs(alpha));
      }, 0, 1);
    }
    const q = spools(M16), p = { ...q, pf: (1 + R.etaF * (q.tf - 1)) ** xc, ttL, ptL, M6, M16 };
    return { ...p, out: q.alpha >= 0 && q.alpha < Infinity && M16 < 1 && M6 < 1 ? after(R, X, fig, p) : null };
  };
  /** the nozzle's built area against what it is asked to pass: short while the turbine takes too much, and the bypass is large */
  const spare = (ttL: number) => {
    const p = at(ttL);
    if (!p.out) return p.alpha < 0 ? 1 : -1;
    const built = p.out.open * R.nozzle;
    return (built - p.out.asks) / (built + p.out.asks);
  };
  const p = at(root(spare, 1 - R.etaTL + 1e-9, 1));
  if (!p.out || Math.abs(spare(p.ttL)) > 1e-9) {
    // the search closed on the edge where the bypass stops: the core alone is already more than the nozzle passes
    const shut = Math.abs(p.alpha) < 1e-6 && after(R, X, fig, { ...p, alpha: 0 });
    return shut && shut.open === 1 ? 'no-bypass' : 'below-idle';
  }
  return {
    tf: p.tf, pf: p.pf, tc: p.tf * p.tcH, pc: p.pf * p.pcH, tt: R.ttH * p.ttL, pt: R.ptH * p.ptL, alpha: p.alpha, piM: p.out.piM,
    choked: p.out.open === 1, M6: p.M6, M16: p.M16,
  };
}

/** The built mixed turbofan from its design cycle, dry. */
export function mixedCore(d: CycleInputs, fig: Figures, Tt2: number, Pt2P0: number): MixedCore | null {
  const base = coreOf(d, fig, Tt2, Pt2P0);
  return base && fitMixer(base, fig.fuelMass ? 1 + realTurbofan(d, fig).f : 1, fig);
}

/** The mixer and the nozzle that fit two spools at their design point, where the streams meet at one total pressure. */
export function fitMixer(R: FanCore, m: number, fig: Figures): MixedCore | null {
  const { gc, gt } = fig, M6 = fig.M6;
  const M16 = M6 > 0 ? Math.sqrt((2 / (gc.gamma - 1)) * (tT(gt, M6) ** (exp(gt) / exp(gc)) - 1)) : 0;
  const t16 = (R.Tt2 * R.tf) / (R.Tt4 * R.ttH * R.ttL);
  const A16A6 = M6 > 0 ? ((R.alpha / m) * Math.sqrt(t16) * mfp(gt, M6)) / mfp(gc, M16) : 0;
  const fitted: MixedCore = { ...R, m, M6, A16A6, nozzle: 1 };
  const o = after(fitted, R, fig, { tf: R.tf, pf: R.pif, pcH: R.picH, ttL: R.ttL, ptL: R.ptL, alpha: R.alpha, M6, M16 });
  return o && o.open > 0 ? { ...fitted, nozzle: o.asks / o.open } : null;
}
