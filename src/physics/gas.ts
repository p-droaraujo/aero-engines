/**
 * Air and fuel constants of the ideal cycle (Mattingly 1996, Sec. 5-5 and Example 5-1).
 * One source per constant: R is derived from γ and cp, never typed separately.
 */
export const GAMMA = 1.4;
/** Specific heat at constant pressure, J/(kg·K). */
export const CP = 1004;
/** Gas constant of air, J/(kg·K): R = (γ − 1)/γ · cp ≈ 286.9. */
export const R = ((GAMMA - 1) / GAMMA) * CP;
/** Heating value of jet fuel, J/kg. */
export const HPR = 42.8e6;

/** Speed of sound, m/s, at static temperature T (K). */
export const speedOfSound = (T: number): number => Math.sqrt(GAMMA * R * T);

/** Exponent that turns a total temperature ratio into a pressure ratio: π = τ^(γ/(γ−1)). */
export const PI_EXP = GAMMA / (GAMMA - 1);
