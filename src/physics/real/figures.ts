/**
 * Component figures of merit for the real cycles (Mattingly 1996, Sec. 6-8 and ch. 7).
 * Each one is 1 for a perfect component; the ideal cycle is the real one with every figure at 1,
 * one gas throughout, no ram loss and the fuel mass neglected.
 */
export interface Gas {
  gamma: number;
  /** J/(kg·K) */
  cp: number;
}

/** Gas constant from γ and cp, never typed separately: R = (γ − 1)/γ · cp. */
export const gasR = (g: Gas): number => ((g.gamma - 1) / g.gamma) * g.cp;

export interface Figures {
  /** diffuser total pressure ratio at subsonic flight (πd max); supersonic flight multiplies it by ηr */
  pid: number;
  /** apply the standard supersonic ram recovery ηr = 1 − 0.075(M0 − 1)^1.35 (Eq. 7-20h) */
  ramRecovery: boolean;
  /** compressor polytropic efficiency */
  ec: number;
  /** fan polytropic efficiency */
  ef: number;
  /** burner total pressure ratio and efficiency */
  pib: number;
  etab: number;
  /** turbine polytropic efficiency (the gas generator turbine of a turboprop) */
  et: number;
  /** power turbine polytropic efficiency (turboprop), uncooled */
  etL: number;
  /** mechanical efficiency of each shaft */
  etam: number;
  /** gearbox efficiency, power turbine to propeller (turboprop) */
  etg: number;
  /** core nozzle and fan nozzle total pressure ratios */
  pin: number;
  pifn: number;
  /** mixer total pressure ratio, friction only (mixed-flow turbofan) */
  piM: number;
  /** core Mach number at the mixer entry, which sizes the mixer; 0 is mixing at rest, with no mixing loss */
  M6: number;
  /** afterburner total pressure ratio and efficiency */
  piAB: number;
  etaAB: number;
  /** air before the burner (c), gas after it (t), and in the afterburner (AB) */
  gc: Gas;
  gt: Gas;
  gAB: Gas;
  /** count the fuel mass in the jet, (1 + f); false is the ideal assumption f ≪ 1 */
  fuelMass: boolean;
  /** P0/P9: 1 for a fully expanded nozzle */
  p0p9: number;
}

const AIR: Gas = { gamma: 1.4, cp: 1004 };
/** Combustion gas of Mattingly's examples (Example 7-1): γt = 1.3, cpt = 1.239 kJ/(kg·K). */
const GAS: Gas = { gamma: 1.3, cp: 1239 };

/** Every component perfect: the real cycle reduces to the ideal one. */
export const IDEAL_FIGURES: Figures = {
  pid: 1, ramRecovery: false, ec: 1, ef: 1, pib: 1, etab: 1, et: 1, etL: 1, etam: 1, etg: 1, pin: 1, pifn: 1, piM: 1, M6: 0, piAB: 1, etaAB: 1,
  gc: AIR, gt: AIR, gAB: AIR, fuelMass: false, p0p9: 1,
};

/**
 * Typical figures of current engines: level of technology 4 of Mattingly's Table 6-2 (cooled turbine).
 * Diffuser and nozzle depend on the installation; these are for a supersonic engine in the airframe with
 * a variable convergent-divergent nozzle (types C and F). Subsonic engines in nacelles with a fixed
 * convergent nozzle reach 0.995 on both (types A and D). Mechanical efficiency: Example 7-1. Power turbine:
 * the uncooled figure of the same level. Gearbox: Example 7-12.
 * Mixer friction loss and core Mach number: Example 7-10.
 */
export const TYPICAL_FIGURES: Figures = {
  pid: 0.96, ramRecovery: true, ec: 0.9, ef: 0.89, pib: 0.95, etab: 0.99, et: 0.89, etL: 0.9, etam: 0.99, etg: 0.99, pin: 0.97, pifn: 0.97, piM: 0.98, M6: 0.4,
  piAB: 0.95, etaAB: 0.99, gc: AIR, gt: GAS, gAB: GAS, fuelMass: true, p0p9: 1,
};

/**
 * The same level for a subsonic engine in a nacelle with a fixed convergent nozzle (Table 6-2, types A and D):
 * the inlet and the nozzles keep 0.995 of their total pressure. The turbofan and the turboprop.
 */
export const SUBSONIC_FIGURES: Figures = { ...TYPICAL_FIGURES, pid: 0.995, pin: 0.995, pifn: 0.995 };
