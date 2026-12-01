import { CP, GAMMA, HPR, speedOfSound } from '../gas';
import type { CycleResult, Reason, Station } from '../types';

/** Ram temperature ratio: τr = 1 + (γ − 1)/2 · M0². */
export const ramRatio = (M0: number): number => 1 + ((GAMMA - 1) / 2) * M0 * M0;

interface Core {
  M0: number;
  T0: number;
  tr: number;
  tl: number;
  tc: number;
  tt: number;
  /** V9/a0, or 0 when there is no cycle */
  V9a0: number;
  /** total temperature entering the combustor */
  Tin: number;
  why: Reason | null;
  stations: Station[];
  T: Partial<Record<Station, number>>;
  heatFrom: Station;
}

/**
 * Performance shared by every ideal cycle (Mattingly Sec. 5-4):
 * F/ṁ0 = a0·(V9/a0 − M0), f = cp·T0·(τλ − Tin/T0)/hPR, S = f/(F/ṁ0),
 * ηT = 1 − 1/(τr·τc), ηP = 2·M0/(V9/a0 + M0).
 */
export function finish(c: Core): CycleResult {
  const a0 = speedOfSound(c.T0);
  const F = a0 * (c.V9a0 - c.M0);
  const f = (CP * c.T0 * (c.tl - c.Tin / c.T0)) / HPR;
  const why: Reason | null = c.why ?? (F <= 0 ? 'no-thrust' : null);
  const ok = why === null;
  const etaT = 1 - 1 / (c.tr * c.tc);
  const etaP = c.V9a0 + c.M0 > 0 ? (2 * c.M0) / (c.V9a0 + c.M0) : 0;
  const Th = c.T[c.heatFrom] ?? c.T0;
  const Tt4 = c.T[4] ?? c.T0;
  // T–s: isentropic 0 → heatFrom, constant-pressure heating to 4, isentropic expansion to the
  // static T9 at p0, which shares the pressure of station 0, so T9 = T0 · Tt4/Th.
  const s4 = CP * Math.log(Tt4 / Th);
  const ts: [Station, number, number][] = c.stations.map((st) => {
    if (st === 0) return [0, 0, c.T0];
    if (st === 9) return [9, s4, (c.T0 * Tt4) / Th];
    const T = c.T[st] ?? c.T0;
    return [st, st === 4 || st === 5 ? s4 : 0, T];
  });
  return {
    ok,
    status: ok ? 'ok' : why === 'no-thrust' || why === 'at-rest' ? 'no-thrust' : 'no-cycle',
    why,
    stations: c.stations,
    T: c.T,
    ts,
    heatFrom: c.heatFrom,
    T0: c.T0,
    a0,
    tr: c.tr,
    tl: c.tl,
    tc: c.tc,
    tt: c.tt,
    F,
    f,
    S: (f / F) * 1e6,
    etaT,
    etaP,
    eta0: etaT * etaP,
    V0: c.M0 * a0,
    V9: c.V9a0 * a0,
  };
}
