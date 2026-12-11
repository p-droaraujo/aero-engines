import { CP, GAMMA, HPR, speedOfSound } from '../gas';
import type { CycleResult, FanResult, Reason, Station } from '../types';

/** Ram temperature ratio: τr = 1 + (γ − 1)/2 · M0². */
export const ramRatio = (M0: number): number => 1 + ((GAMMA - 1) / 2) * M0 * M0;

/** Heat is added at constant pressure on the way into these stations: the combustor and the afterburner. */
const HEATED: ReadonlySet<Station> = new Set([4, 7]);

interface Core {
  M0: number;
  T0: number;
  tr: number;
  tl: number;
  tlAB?: number | null;
  tc: number;
  tt: number;
  /** V9/a0, or 0 when there is no cycle */
  V9a0: number;
  why: Reason | null;
  stations: Station[];
  /** total temperature per station (static at 0); entries for 4 and 7 end a heating */
  T: Partial<Record<Station, number>>;
  /** turbofan bypass stream: ratio, τf and V19/a0 (for mixed exhausts, V19/a0 = V9/a0: one jet) */
  fan?: { alpha: number; tf: number; V19a0: number; mixed?: boolean };
  /**
   * Pt/P0 per station, written as the temperature ratio it is worth: τp = (Pt/P0)^((γ−1)/γ). When given,
   * entropy comes from the state, s = cp·ln(Tt/(T0·τp)), which also covers mixing; else from the heatings.
   */
  tp?: Partial<Record<Station, number>>;
  /** mass that each heating warms, per kg of core air (the afterburner of a mixed turbofan heats 1 + α) */
  heatMass?: Partial<Record<Station, number>>;
}

/**
 * Performance shared by every ideal cycle (Mattingly Sec. 5-4).
 * F/ṁ0 = a0·(V9/a0 − M0); S = f/(F/ṁ0); ηP = 2·M0/(V9/a0 + M0).
 * With a fan (Mattingly, Sec. 5-9), ṁ0 counts core and bypass air: F/ṁ0 = a0/(1+α)·[(V9/a0 − M0) + α(V19/a0 − M0)],
 * S = f/((1+α)·F/ṁ0), and ηP = 2·M0·Σ(Vj/a0 − M0)/Σ((Vj/a0)² − M0²) over both jets, weighted by mass.
 * Fuel: each constant-pressure heating adds cp·ΔTt/hPR. With one heating (no afterburner) that is
 * f = cp·T0·(τλ − Tt,in/T0)/hPR, and ηT = 1 − 1/(τr·τc). With an afterburner, ηT comes from its
 * definition: the kinetic energy gained over the fuel energy, (V9² − V0²)/(2·f·hPR).
 * T–s: entropy rises only on the heatings, s += cp·ln(Tt,out/Tt,in), or comes from each station's
 * Tt and Pt when the cycle gives them; the jet leaves at p0, the pressure of station 0, so its static
 * temperature is T9 = T0·e^(s9/cp).
 * Mixed exhausts (Mattingly, Sec. 5-12): one jet carries core and bypass air, so it enters as two equal jets.
 */
export function finish(c: Core): CycleResult {
  const a0 = speedOfSound(c.T0);
  const al = c.fan?.alpha ?? 0, V19a0 = c.fan?.V19a0 ?? 0;
  const Fcore = a0 * (c.V9a0 - c.M0), Ffan = al * a0 * (V19a0 - c.M0);
  const F = (Fcore + Ffan) / (1 + al);
  const why: Reason | null = c.why ?? (F <= 0 ? 'no-thrust' : null);
  const ok = why === null;
  let s = 0, heat = 0, heatings = 0;
  const ts: [Station, number, number][] = [];
  c.stations.forEach((st, i) => {
    const T = c.T[st] ?? c.T0;
    if (i > 0 && HEATED.has(st)) {
      const Tin = c.T[c.stations[i - 1]!] ?? c.T0;
      s += CP * Math.log(T / Tin);
      heat += (c.heatMass?.[st] ?? 1) * (T - Tin);
      heatings++;
    }
    if (c.tp && st !== 0 && st !== 9) s = CP * Math.log(T / (c.T0 * (c.tp[st] ?? 1)));
    ts.push([st, st === 0 ? 0 : s, st === 9 ? c.T0 * Math.exp(s / CP) : T]);
  });
  const f = (CP * heat) / HPR;
  const V0 = c.M0 * a0, V9 = c.V9a0 * a0;
  const ke = c.V9a0 ** 2 - c.M0 ** 2 + al * (V19a0 ** 2 - c.M0 ** 2);
  // kinetic energy gained per kg of core air, both jets; with one heating it reduces to 1 − 1/(τr·τc)
  // (mixing two streams at different temperatures loses some of it, so mixed engines use the definition too)
  const etaT = heatings > 1 || c.fan?.mixed ? (ok ? (ke * a0 * a0) / (2 * f * HPR) : 0) : 1 - 1 / (c.tr * c.tc);
  const etaP = c.fan
    ? (ke > 0 ? (2 * c.M0 * (c.V9a0 - c.M0 + al * (V19a0 - c.M0))) / ke : 0)
    : c.V9a0 + c.M0 > 0 ? (2 * c.M0) / (c.V9a0 + c.M0) : 0;
  const fan: FanResult | null = c.fan
    ? { alpha: al, tf: c.fan.tf, V19: V19a0 * a0, mixed: !!c.fan.mixed,
        share: c.fan.mixed ? null : Fcore + Ffan > 0 ? Ffan / (Fcore + Ffan) : 0,
        ts: [[0, 0, c.T0], [13, 0, c.T[13] ?? c.T0], [19, 0, c.T0]] }
    : null;
  return {
    ok,
    status: ok ? 'ok' : why === 'no-thrust' || why === 'at-rest' ? 'no-thrust' : 'no-cycle',
    why,
    stations: c.stations,
    T: c.T,
    ts,
    T0: c.T0,
    a0,
    tr: c.tr,
    tl: c.tl,
    tlAB: c.tlAB ?? null,
    tc: c.tc,
    tt: c.tt,
    F,
    f,
    S: (f / ((1 + al) * F)) * 1e6,
    etaT,
    etaP,
    eta0: etaT * etaP,
    V0,
    V9,
    fan,
    prop: null,
  };
}
