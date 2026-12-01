import { GAMMA, PI_EXP } from '../gas';
import type { CycleInputs, CycleResult, Reason } from '../types';
import { finish, ramRatio } from './common';

/**
 * Ideal turbojet (Mattingly Sec. 5-7).
 * τc = πc^((γ−1)/γ); the turbine gives the compressor its work: τt = 1 − (τr/τλ)(τc − 1).
 * (V9/a0)² = 2/(γ−1) · τλ/(τr·τc) · (τr·τc·τt − 1).
 */
export function turbojet({ M0, Tt4, T0, pic = 1 }: CycleInputs): CycleResult {
  const tr = ramRatio(M0);
  const tl = Tt4 / T0;
  const tc = pic ** (1 / PI_EXP);
  const tt = 1 - (tr / tl) * (tc - 1);
  let why: Reason | null = null;
  if (T0 * tr * tc >= Tt4) why = 'compressor-too-hot';
  else if (tr * tc <= 1) why = 'at-rest';
  else if (!(tt > 0 && tr * tc * tt > 1)) why = 'turbine-work';
  const V9a0 = why ? 0 : Math.sqrt((2 / (GAMMA - 1)) * (tl / (tr * tc)) * (tr * tc * tt - 1));
  const Tt2 = T0 * tr;
  const Tt3 = Tt2 * tc;
  const Tt5 = Tt4 * tt;
  return finish({
    M0, T0, tr, tl, tc, tt, V9a0, Tin: Tt3, why,
    stations: [0, 2, 3, 4, 5, 9],
    T: { 0: T0, 2: Tt2, 3: Tt3, 4: Tt4, 5: Tt5, 9: Tt5 },
    heatFrom: 3,
  });
}

/** τc that maximizes specific thrust: τc = √τλ/τr (Mattingly Eq. 5-33a). Returned as πc. */
export const optimumPic = (tr: number, tl: number): number => (Math.sqrt(tl) / tr) ** PI_EXP;
/** M0 that maximizes ramjet specific thrust: τr = τλ^(1/3) (Mattingly p. 253). */
export const optimumRamjetMach = (tl: number): number => Math.sqrt((2 / (GAMMA - 1)) * (Math.cbrt(tl) - 1));
