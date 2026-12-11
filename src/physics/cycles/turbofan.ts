import { GAMMA, PI_EXP } from '../gas';
import type { CycleInputs, CycleResult, Reason, Station } from '../types';
import { finish, ramRatio } from './common';

/**
 * Ideal turbofan with separate exhausts (Mattingly, Sec. 5-9).
 * The core compresses by πc (fan root included), the bypass air only by πf.
 * One turbine drives both: τt = 1 − (τr/τλ)·[(τc − 1) + α·(τf − 1)].
 * Core jet: (V9/a0)² = 2/(γ−1) · τλ/(τr·τc) · (τr·τc·τt − 1).
 * Fan jet, compressed and expanded without heat: (V19/a0)² = 2/(γ−1) · (τr·τf − 1).
 */
export function turbofan(inputs: CycleInputs): CycleResult {
  return inputs.mixed ? mixedTurbofan(inputs) : separate(inputs);
}

function separate({ M0, Tt4, T0, pic = 1, pif = 1, alpha = 0 }: CycleInputs): CycleResult {
  const tr = ramRatio(M0);
  const tl = Tt4 / T0;
  const tc = pic ** (1 / PI_EXP);
  const tf = pif ** (1 / PI_EXP);
  const tt = 1 - (tr / tl) * (tc - 1 + alpha * (tf - 1));
  let why: Reason | null = null;
  if (T0 * tr * tc >= Tt4) why = 'compressor-too-hot';
  else if (tr * tc <= 1) why = 'at-rest';
  else if (!(tt > 0)) why = 'turbine-work';
  // the turbine drives the fan and compressor but leaves the core below ambient pressure
  else if (!(tr * tc * tt > 1)) why = 'nozzle-pressure';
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

/**
 * Ideal mixed-flow turbofan, with an optional afterburner (Mattingly, Sec. 5-12).
 * The streams can only mix at equal total pressure, pt16 = pt6, so the turbine must drop the core
 * pressure to the fan's: πt = πf/πc, τt = τf/τc. The turbine balance then fixes the bypass ratio:
 * α = [τλ·(1 − τf/τc) − τr·(τc − 1)] / [τr·(τf − 1)].
 * Mixing at constant pressure: Tt6 = (Tt5 + α·Tt13)/(1 + α). The afterburner heats all 1 + α kilograms
 * to Tt7. One nozzle expands from πr·πf to p0: (V9/a0)² = 2/(γ−1) · (Tt9/T0)/(τr·τf) · (τr·τf − 1).
 */
function mixedTurbofan({ M0, Tt4, T0, pic = 1, pif = 1, Tt7 }: CycleInputs): CycleResult {
  const tr = ramRatio(M0);
  const tl = Tt4 / T0;
  const tc = pic ** (1 / PI_EXP);
  const tf = pif ** (1 / PI_EXP);
  const tt = tf / tc;
  const alpha = tf > 1 ? (tl * (1 - tt) - tr * (tc - 1)) / (tr * (tf - 1)) : -1;
  const Tt2 = T0 * tr, Tt3 = Tt2 * tc, Tt5 = Tt4 * tt, Tt13 = Tt2 * tf;
  const a = Math.max(0, alpha);
  const Tt6 = (Tt5 + a * Tt13) / (1 + a);
  const lit = Tt7 !== undefined;
  let why: Reason | null = null;
  if (T0 * tr * tc >= Tt4) why = 'compressor-too-hot';
  else if (tr * tc <= 1) why = 'at-rest';
  else if (!(alpha >= 0)) why = 'mixer-pressure';
  else if (lit && Tt7 <= Tt6) why = 'afterburner-cold';
  const Tt9 = lit ? Tt7 : Tt6;
  const V9a0 = why ? 0 : Math.sqrt((2 / (GAMMA - 1)) * (Tt9 / T0 / (tr * tf)) * Math.max(0, tr * tf - 1));
  const stations: Station[] = lit ? [0, 2, 3, 4, 5, 6, 7, 9] : [0, 2, 3, 4, 5, 6, 9];
  const prc = tr * tc;
  return finish({
    M0, T0, tr, tl, tlAB: lit ? Tt7 / T0 : null, tc, tt, V9a0, why, stations,
    T: { 0: T0, 2: Tt2, 3: Tt3, 4: Tt4, 5: Tt5, 6: Tt6, 7: Tt9, 9: Tt9, 13: Tt13, 19: Tt13 },
    fan: { alpha: a, tf, V19a0: V9a0, mixed: true },
    tp: { 2: tr, 3: prc, 4: prc, 5: tr * tf, 6: tr * tf, 7: tr * tf, 13: tr * tf },
    heatMass: { 7: 1 + a },
  });
}
