import { GAMMA, PI_EXP } from '../gas';
import type { CycleInputs, CycleResult, Reason, Station } from '../types';
import { finish, ramRatio } from './common';

/**
 * Ideal turbofan with separate exhausts (Mattingly Sec. 5-9).
 * The core compresses by πc (fan root included), the bypass air only by πf.
 * One turbine drives both: τt = 1 − (τr/τλ)·[(τc − 1) + α·(τf − 1)].
 * Core jet: (V9/a0)² = 2/(γ−1) · τλ/(τr·τc) · (τr·τc·τt − 1).
 * Fan jet, compressed and expanded without heat: (V19/a0)² = 2/(γ−1) · (τr·τf − 1).
 */
export function turbofan({ M0, Tt4, T0, pic = 1, pif = 1, alpha = 0 }: CycleInputs): CycleResult {
  const tr = ramRatio(M0);
  const tl = Tt4 / T0;
  const tc = pic ** (1 / PI_EXP);
  const tf = pif ** (1 / PI_EXP);
  const tt = 1 - (tr / tl) * (tc - 1 + alpha * (tf - 1));
  let why: Reason | null = null;
  if (T0 * tr * tc >= Tt4) why = 'compressor-too-hot';
  else if (tr * tc <= 1) why = 'at-rest';
  else if (!(tt > 0 && tr * tc * tt > 1)) why = 'turbine-work';
  const V9a0 = why ? 0 : Math.sqrt((2 / (GAMMA - 1)) * (tl / (tr * tc)) * (tr * tc * tt - 1));
  const V19a0 = why ? 0 : Math.sqrt((2 / (GAMMA - 1)) * Math.max(0, tr * tf - 1));
  const Tt2 = T0 * tr, Tt3 = Tt2 * tc, Tt5 = Tt4 * tt, Tt13 = Tt2 * tf;
  const stations: Station[] = [0, 2, 3, 4, 5, 9];
  return finish({
    M0, T0, tr, tl, tc, tt, V9a0, why, stations,
    T: { 0: T0, 2: Tt2, 3: Tt3, 4: Tt4, 5: Tt5, 7: Tt5, 9: Tt5, 13: Tt13, 19: Tt13 },
    fan: { alpha, tf, V19a0 },
  });
}

/**
 * Fan pressure ratio that maximizes thrust (and so minimizes S, since f does not depend on it):
 * both jets leave at the same speed, V9 = V19, which gives
 * τf = [τλ − τr(τc − 1) − τλ/(τr·τc) + α·τr + 1] / [τr·(1 + α)]. Returned as πf.
 */
export const optimumPif = (tr: number, tl: number, tc: number, alpha: number): number =>
  ((tl - tr * (tc - 1) - tl / (tr * tc) + alpha * tr + 1) / (tr * (1 + alpha))) ** PI_EXP;

/**
 * Bypass ratio that minimizes S at fixed πf: the core jet leaves at the mean of the fan jet and the
 * flight speed, V9 = (V19 + V0)/2, which gives
 * α = [τλ − τr(τc − 1) − τλ/(τr·τc) − (γ−1)/8·(V19/a0 + M0)²] / [τr·(τf − 1)].
 */
export function optimumAlpha(M0: number, tr: number, tl: number, tc: number, tf: number): number {
  const V19a0 = Math.sqrt((2 / (GAMMA - 1)) * Math.max(0, tr * tf - 1));
  return (tl - tr * (tc - 1) - tl / (tr * tc) - ((GAMMA - 1) / 8) * (V19a0 + M0) ** 2) / (tr * (tf - 1));
}
