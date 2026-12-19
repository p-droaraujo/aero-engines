import type { CycleResult, Reason } from '../types';
import type { Figures, Gas } from '../real/figures';
import { ramRecovery } from '../real/turbojet';

/** What the pilot chooses once the engine is built: the flight condition and the throttle. */
export interface Flight {
  M0: number;
  /** ambient static temperature, K, and pressure, Pa */
  T0: number;
  P0: number;
  /** throttle: the combustor exit temperature asked for, K */
  Tt4: number;
  /** afterburner exit temperature, K; absent when it is off */
  Tt7?: number;
}

/** What the hardware tolerates. */
export interface Limits {
  Tt4: number;
  pic: number;
}

/** Default compressor limit, as a multiple of the design πc (Mattingly's Example 8-6 allows 12.3 for a design πc of 10). */
export const PIC_MARGIN = 1.2;

export interface FlyResult {
  /** the cycle at the operating point, in the same shape as a design */
  cycle: CycleResult;
  /** the throttle in effect, K: the one asked for, or less when a limit holds it back */
  Tt4: number;
  /** the limit holding the engine back, or null when the throttle asked for is in effect */
  limit: 'Tt4' | 'pic' | null;
  /** compressor pressure ratio the engine settles at */
  pic: number;
  /** air flow, as a multiple of the design air flow */
  mdot: number;
  /** air flow corrected to the compressor inlet, ṁ·√Tt2/Pt2, as a multiple of its design value */
  mc2: number;
  /** the exhaust nozzle throat (the core's, in a turbofan) is sonic */
  choked: boolean;
  /** a turbofan also settles its fan pressure ratio and its bypass ratio */
  fan?: { pif: number; alpha: number };
  /** the bypass ratio it was built with: with a mixer, a result of the design too */
  alphaR?: number;
  /** a turboprop settles how far its turbines expand the gas, and its propeller answers to the flight speed */
  prop?: { tt: number; etaProp: number };
}

/** γ/(γ−1): π = τ^(γ/(γ−1)) */
export const exp = (g: Gas): number => g.gamma / (g.gamma - 1);

/** Mass flow through a throat with Pt/P across it, over the choked flow (mass flow parameter, MFP(M)/MFP(1)); 1 once sonic. */
export function throat(ptp: number, g: Gas): number {
  if (ptp <= 1) return 0;
  const k = (g.gamma - 1) / 2;
  const M2 = (ptp ** (1 / exp(g)) - 1) / k;
  return M2 >= 1 ? 1 : Math.sqrt(M2) * ((1 + k * M2) / (1 + k)) ** (-(g.gamma + 1) / (4 * k));
}

/** Root of g between a (g ≤ 0) and b (g > 0). */
export function bisect(g: (x: number) => number, a: number, b: number): number {
  for (let n = 0; n < 60; n++) {
    const x = (a + b) / 2;
    if (g(x) > 0) b = x; else a = x;
  }
  return (a + b) / 2;
}

/**
 * The same root, in a handful of evaluations: Chandrupatla's method, inverse quadratic steps where they are safe and
 * halving where they are not. For equations solved many times per point. With no sign change, the nearer end.
 */
export function root(g: (x: number) => number, a: number, b: number): number {
  let fa = g(a), fb = g(b);
  if (fa === 0) return a;
  if (!(fa < 0) || !(fb > 0)) return fb <= 0 ? b : a;
  let c = a, fc = fa, t = 0.5;
  for (let n = 0; n < 100; n++) {
    const x = a + t * (b - a), y = g(x);
    if (y > 0 === fa > 0) { c = a; fc = fa; } else { c = b; fc = fb; b = a; fb = fa; }
    a = x; fa = y;
    const near = Math.abs(fa) < Math.abs(fb) ? a : b;
    const tol = 2e-15 * Math.abs(near) / Math.abs(b - a);
    if (fa === 0 || tol > 0.5 || Math.abs(fa) < 1e-14) return near;
    const xi = (a - b) / (c - b), phi = (fa - fb) / (fc - fb);
    t = phi * phi < xi && (1 - phi) ** 2 < 1 - xi
      ? (fa / (fb - fa)) * (fc / (fb - fc)) + ((c - a) / (b - a)) * (fa / (fc - fa)) * (fb / (fc - fb))
      : 0.5;
    t = Math.min(1 - tol, Math.max(tol, t));
  }
  return a;
}

/** Total temperature and pressure at the compressor inlet, the pressure as Pt2/P0. */
export function inletOf(fig: Figures, M0: number, T0: number, P0: number) {
  const { gc } = fig, tr = 1 + ((gc.gamma - 1) / 2) * M0 * M0;
  return { Tt2: T0 * tr, Pt2P0: tr ** exp(gc) * fig.pid * (fig.ramRecovery ? ramRecovery(M0) : 1), P0 };
}

/** A cycle that does not run, for the reason given. */
export const stopped = (c: CycleResult, why: Reason): CycleResult =>
  ({ ...c, ok: false, status: 'no-cycle', why, F: 0, S: 0, etaT: 0, etaP: 0, eta0: 0, V9: 0 });
