import { CP, GAMMA, HPR, PI_EXP } from '../gas';
import type { CycleInputs, CycleResult, Reason, Station } from '../types';
import { finish, ramRatio } from './common';

/**
 * Ideal turboprop (Mattingly, Sec. 5-13). The gas generator turbine drives the compressor,
 * τtH = 1 − (τr/τλ)(τc − 1); the power turbine takes the gas on to τt = τtH·τtL and turns the propeller.
 * Work coefficients, C = F·V0/(ṁ0·cp·T0):
 *   propeller  Cprop = ηprop·τλ·τtH·(1 − τtL)
 *   core jet   Ccore = (γ − 1)·M0·(V9/a0 − M0), with (V9/a0)² = 2/(γ−1)·τλ/(τr·τc)·(τr·τc·τt − 1).
 * F/ṁ0 = (Cprop + Ccore)·cp·T0/V0, so the model needs flight speed (M0 > 0). ṁ0 is the core air only.
 */
export function turboprop({ M0, Tt4, T0, pic = 1, tt = 0.5, etaProp = 0.83 }: CycleInputs): CycleResult {
  const tr = ramRatio(M0);
  const tl = Tt4 / T0;
  const tc = pic ** (1 / PI_EXP);
  const ttH = 1 - (tr / tl) * (tc - 1);
  const ttL = tt / ttH;
  let why: Reason | null = null;
  if (T0 * tr * tc >= Tt4) why = 'compressor-too-hot';
  else if (tr * tc <= 1 || M0 <= 0) why = 'at-rest';
  else if (!(ttH > 0)) why = 'turbine-work';
  else if (ttL >= 1) why = 'no-shaft-power';
  else if (tr * tc * tt <= 1) why = 'exhaust-pressure';
  const V9a0 = why ? 0 : Math.sqrt((2 / (GAMMA - 1)) * (tl / (tr * tc)) * (tr * tc * tt - 1));
  const Tt2 = T0 * tr, Tt3 = Tt2 * tc, Tt5 = Tt4 * tt;
  const stations: Station[] = [0, 2, 3, 4, 5, 9];
  const base = finish({ M0, T0, tr, tl, tc, tt, V9a0, why, stations, T: { 0: T0, 2: Tt2, 3: Tt3, 4: Tt4, 5: Tt5, 7: Tt5, 9: Tt5 } });
  const Cprop = why ? 0 : etaProp * tl * ttH * (1 - ttL);
  const Ccore = why ? 0 : (GAMMA - 1) * M0 * (V9a0 - M0);
  const F = M0 > 0 ? ((Cprop + Ccore) * CP * T0) / (M0 * base.a0) : 0;
  const finalWhy: Reason | null = why ?? (F <= 0 ? 'no-thrust' : null);
  const ok = finalWhy === null;
  const eta0 = ok ? (F * base.V0) / (base.f * HPR) : 0;
  return {
    ...base,
    ok,
    status: ok ? 'ok' : finalWhy === 'no-thrust' || finalWhy === 'at-rest' ? 'no-thrust' : 'no-cycle',
    why: finalWhy,
    F,
    S: (base.f / F) * 1e6,
    eta0,
    etaP: ok ? eta0 / base.etaT : 0,
    prop: {
      Cprop, Ccore, share: Cprop + Ccore > 0 ? Cprop / (Cprop + Ccore) : 0,
      power: (CP * Tt4 * ttH * Math.max(0, 1 - ttL)) / 1000, ttH, ttL,
    },
  };
}

/** τt that maximizes thrust: τt = 1/(τr·τc) + (γ − 1)·M0²/(2·τλ·ηprop²) (Mattingly, Eq. 5-106). */
export const optimumTt = (M0: number, tr: number, tl: number, tc: number, etaProp: number): number =>
  1 / (tr * tc) + ((GAMMA - 1) * M0 * M0) / (2 * tl * etaProp * etaProp);
