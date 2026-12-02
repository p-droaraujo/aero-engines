import { GAMMA, PI_EXP } from '../gas';
import type { CycleInputs, CycleResult, Reason, Station } from '../types';
import { finish, ramRatio } from './common';

/**
 * Ideal turbojet (Mattingly Sec. 5-7), with an optional afterburner.
 * τc = πc^((γ−1)/γ); the turbine gives the compressor its work: τt = 1 − (τr/τλ)(τc − 1).
 * The nozzle expands from Tt9 to p0 across the pressure ratio τr·τc·τt (in temperature terms), so
 * (V9/a0)² = 2/(γ−1) · (Tt9/T0)/(τr·τc·τt) · (τr·τc·τt − 1), with Tt9 = Tt5 = Tt4·τt when dry
 * and Tt9 = Tt7 with the afterburner lit (it heats at constant pressure, so the ratio is unchanged).
 */
export function turbojet({ M0, Tt4, T0, pic = 1, Tt7 }: CycleInputs): CycleResult {
  const tr = ramRatio(M0);
  const tl = Tt4 / T0;
  const tc = pic ** (1 / PI_EXP);
  const tt = 1 - (tr / tl) * (tc - 1);
  const Tt2 = T0 * tr;
  const Tt3 = Tt2 * tc;
  const Tt5 = Tt4 * tt;
  const lit = Tt7 !== undefined;
  let why: Reason | null = null;
  if (T0 * tr * tc >= Tt4) why = 'compressor-too-hot';
  else if (tr * tc <= 1) why = 'at-rest';
  else if (!(tt > 0 && tr * tc * tt > 1)) why = 'turbine-work';
  else if (lit && Tt7 <= Tt5) why = 'afterburner-cold';
  const Tt9 = lit ? Tt7 : Tt5;
  const prt = tr * tc * tt;
  const V9a0 = why ? 0 : Math.sqrt((2 / (GAMMA - 1)) * (Tt9 / T0 / prt) * (prt - 1));
  const stations: Station[] = lit ? [0, 2, 3, 4, 5, 7, 9] : [0, 2, 3, 4, 5, 9];
  // dry, Tt7 = Tt5 (nothing burns between 5 and 7); station 7 joins the cycle only when lit
  const T: Partial<Record<Station, number>> = { 0: T0, 2: Tt2, 3: Tt3, 4: Tt4, 5: Tt5, 7: Tt9, 9: Tt9 };
  return finish({ M0, T0, tr, tl, tlAB: lit ? Tt7 / T0 : null, tc, tt, V9a0, why, stations, T });
}

/** τc that maximizes specific thrust: τc = √τλ/τr (Mattingly Eq. 5-33a). Returned as πc. */
export const optimumPic = (tr: number, tl: number): number => (Math.sqrt(tl) / tr) ** PI_EXP;
/**
 * With the afterburner lit, V9 depends on τr·τc·τt alone, which peaks at τc = (τλ/τr + 1)/2
 * (set d(τr·τc·τt)/dτc = 0 with τt from the turbine balance). Returned as πc.
 */
export const optimumPicAB = (tr: number, tl: number): number => ((tl / tr + 1) / 2) ** PI_EXP;
/** M0 that maximizes ramjet specific thrust: τr = τλ^(1/3) (Mattingly p. 253). */
export const optimumRamjetMach = (tl: number): number => Math.sqrt((2 / (GAMMA - 1)) * (Math.cbrt(tl) - 1));
