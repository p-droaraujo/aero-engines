import type { CycleInputs } from '../types';
import type { Figures } from '../real/figures';
import { matchedTurbojet, realTurbojet, type Match } from '../real/turbojet';
import { bisect, exp, inletOf, PIC_MARGIN, stopped, throat, type Flight, type FlyResult, type Limits } from './common';

/**
 * A turbojet built at `design` and flown at `flight` (Mattingly 1996, Sec. 8-3, Eqs. 8-32).
 * Fixed: the turbine inlet and nozzle throat areas, and the adiabatic efficiencies of the design point.
 * - The turbine inlet is choked, so ṁ ∝ P0·πr·πd·πc/√Tt4.
 * - The same gas leaves through the nozzle throat, so πt/√τt · MFP(M8) is constant. While the nozzle is
 *   choked, τt and πt therefore keep their design values; once it unchokes the turbine expands the gas less.
 * - The shaft balance then sets the compressor: τc − 1 ∝ (Tt4/Tt2)·(1 − τt).
 * An afterburner leaves the core alone (Sec. 8-4, Eq. 8-39): lit, its variable nozzle opens to keep the turbine exit as it
 * is with the afterburner off. So the core is matched dry, and Tt7 acts only after it.
 * As in the book, the change in 1 + f is left out of the matching.
 */
export function flyTurbojet(
  design: CycleInputs & { P0: number }, flight: Flight, fig: Figures,
  limits: Limits = { Tt4: design.Tt4, pic: (design.pic ?? 1) * PIC_MARGIN }, p0p9 = fig.p0p9,
): FlyResult {
  const { gc, gt } = fig;
  const built = realTurbojet(design, fig);
  // the same core without its afterburner: what the turbine and the nozzle throat are sized by
  const ref = design.Tt7 === undefined ? built : realTurbojet({ ...design, Tt7: undefined }, fig);
  const picR = design.pic ?? 1;
  if (!built.ok) return { cycle: built, Tt4: design.Tt4, limit: null, pic: picR, mdot: 1, mc2: 1, choked: false };
  const { etaC, etaTurb } = ref.real!;

  const R = inletOf(fig, design.M0, design.T0, design.P0), X = inletOf(fig, flight.M0, flight.T0, flight.P0);
  const piT = (tt: number) => Math.max(0, 1 - (1 - tt) / etaTurb!) ** exp(gt);
  const piC = (tc: number) => (1 + etaC! * (tc - 1)) ** exp(gc);
  const flowT = (tt: number) => piT(tt) / Math.sqrt(tt);
  // Pt9 over ambient, not over the exit pressure P9
  const overAmbient = (Pt2P0: number, pc: number, pt: number) => Pt2P0 * pc * fig.pib * pt * fig.pin;
  const nozzleR = throat(overAmbient(R.Pt2P0, picR, piT(ref.tt)), gt);
  const K = flowT(ref.tt) * nozzleR;
  // the turbine with its nozzle choked: the design one, unless the design nozzle is itself not choked
  const ttMin = nozzleR === 1 ? ref.tt : bisect((tt) => flowT(tt) - K, 1 - etaTurb!, ref.tt);

  const settle = (Tt4: number, Y = X): { m: Match; choked: boolean } | null => {
    const at = (tt: number): Match => {
      const tc = 1 + (ref.tc - 1) * ((Tt4 / Y.Tt2) / (design.Tt4 / R.Tt2)) * ((1 - tt) / (1 - ref.tt));
      return { tt, pt: piT(tt), tc, pc: piC(tc) };
    };
    const nozzle = (m: Match) => throat(overAmbient(Y.Pt2P0, m.pc, m.pt), gt);
    const m0 = at(ttMin);
    if (nozzle(m0) === 1) return { m: m0, choked: true };
    // unchoked: the first τt above the choked one that passes the turbine's flow
    const g = (tt: number) => flowT(tt) * nozzle(at(tt)) - K;
    const N = 200;
    for (let n = 0, a = ttMin; n < N; n++) {
      const b = ttMin + ((1 - ttMin) * (n + 1)) / N;
      if (g(b) > 0) return { m: at(bisect(g, a, b)), choked: false };
      a = b;
    }
    return null;
  };

  // With little compression and an unchoked nozzle, the flow balance has two solutions. The design is then the one that
  // does not hold: a little more speed gives the turbine more work than the compressor takes, and the engine runs away.
  const home = picR > 1 ? (nozzleR === 1 ? ref : settle(design.Tt4, R)?.m) : undefined;
  if (!home || Math.abs(home.tt - ref.tt) > 1e-6) {
    return { cycle: stopped(built, 'low-compression'), Tt4: design.Tt4, limit: null, pic: picR, mdot: 1, mc2: 1, choked: false };
  }

  let Tt4 = Math.min(flight.Tt4, limits.Tt4);
  let limit: FlyResult['limit'] = flight.Tt4 > limits.Tt4 ? 'Tt4' : null;
  let s = settle(Tt4);
  if (s && s.m.pc > limits.pic * (1 + 1e-12)) {
    // πc rises with Tt4: ease the throttle until the compressor is back at its limit
    Tt4 = bisect((T) => (settle(T)?.m.pc ?? 0) - limits.pic, X.Tt2, Tt4);
    limit = 'pic';
    s = settle(Tt4);
    // a weak compressor at low speed can jump from not turning to past its limit: no throttle holds it in between
    if (s && s.m.pc > limits.pic * (1 + 1e-6)) s = null;
  }
  const m = s?.m ?? { tc: 1, pc: 1, tt: 1, pt: 1 };
  let cycle = matchedTurbojet({ M0: flight.M0, T0: flight.T0, Tt4, Tt7: flight.Tt7 }, { ...fig, p0p9 }, m);
  if (!s) cycle = stopped(cycle, 'below-idle');
  const mdot = s ? ((X.P0 * X.Pt2P0 * m.pc) / (R.P0 * R.Pt2P0 * picR)) * Math.sqrt(design.Tt4 / Tt4) : 0;
  return {
    cycle, Tt4, limit, pic: m.pc, mdot,
    mc2: mdot * Math.sqrt(X.Tt2 / R.Tt2) * ((R.P0 * R.Pt2P0) / (X.P0 * X.Pt2P0)),
    choked: s?.choked ?? false,
  };
}
