import { GAMMA } from '../gas';
import type { CycleInputs, CycleResult } from '../types';
import { finish, ramRatio } from './common';

/**
 * Ideal ramjet (Mattingly Sec. 5-6). All compression comes from flight speed.
 * V9/a0 = M0·√(τλ/τr), so F/ṁ0 = a0·M0·(√(τλ/τr) − 1): positive for every M0 > 0 once Tt4 > Tt2.
 */
export function ramjet({ M0, Tt4, T0 }: CycleInputs): CycleResult {
  const tr = ramRatio(M0);
  const tl = Tt4 / T0;
  // "at rest" means no compression at all (τr = 1), the same rule as the turbojet with πc = 1
  const why = tr <= 1 ? 'at-rest' : T0 * tr >= Tt4 ? 'ram-too-hot' : null;
  const V9a0 = why ? 0 : Math.sqrt((2 / (GAMMA - 1)) * (tl / tr) * (tr - 1));
  const Tt2 = T0 * tr;
  return finish({
    M0, T0, tr, tl, tc: 1, tt: 1, V9a0, Tin: Tt2, why,
    stations: [0, 2, 4, 9],
    T: { 0: T0, 2: Tt2, 4: Tt4, 9: Tt4 },
    heatFrom: 2,
  });
}
