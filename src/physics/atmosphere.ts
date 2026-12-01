/**
 * ISA standard atmosphere (U.S. Standard Atmosphere 1976), 0–20 km geopotential altitude.
 * Troposphere: T falls 6.5 K/km up to 11 km. Lower stratosphere: isothermal at 216.65 K up to 20 km.
 * The cycle only needs T0; p and ρ are here for absolute thrust later (roadmap).
 */
const T_SL = 288.15; // K
const P_SL = 101_325; // Pa
const LAPSE = 0.0065; // K/m
const H_TROPO = 11_000; // m
const G0 = 9.80665; // m/s²
const R_AIR = 287.0528; // J/(kg·K), the ISA value (the cycle uses R from gas.ts)

export const ALT_MIN = 0;
export const ALT_MAX = 20_000;

export interface Atmosphere {
  /** static temperature, K */
  T: number;
  /** static pressure, Pa */
  p: number;
  /** density, kg/m³ */
  rho: number;
}

export function isa(h: number): Atmosphere {
  const z = Math.min(ALT_MAX, Math.max(ALT_MIN, h));
  const T11 = T_SL - LAPSE * H_TROPO;
  const p11 = P_SL * (T11 / T_SL) ** (G0 / (LAPSE * R_AIR));
  let T: number, p: number;
  if (z <= H_TROPO) {
    T = T_SL - LAPSE * z;
    p = P_SL * (T / T_SL) ** (G0 / (LAPSE * R_AIR));
  } else {
    T = T11;
    p = p11 * Math.exp((-G0 * (z - H_TROPO)) / (R_AIR * T11));
  }
  return { T, p, rho: p / (R_AIR * T) };
}
