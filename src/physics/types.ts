/** Station numbers, the same in every textbook (Mattingly Sec. 5-2). */
/** 13 fan exit and 19 fan nozzle exit carry the bypass stream of a turbofan; 6 is the mixer exit (Mattingly's 6A). */
export type Station = 0 | 2 | 3 | 4 | 5 | 6 | 7 | 9 | 13 | 19;

/**
 * Why a design has no cycle or no thrust. A code, never a sentence: the text lives in Content.
 * - ram-too-hot: ram compression alone heats the air past Tt4 (ramjet).
 * - compressor-too-hot: the air leaves the compressor hotter than Tt4.
 * - turbine-work: the turbine cannot drive the compressor.
 * - at-rest: no flight speed and no compressor, so nothing compresses the air.
 * - no-thrust: the jet is not faster than the flight.
 * - afterburner-cold: Tt7 is not above the gas entering the afterburner, so it has nothing to heat.
 * - mixer-pressure: expanding the core gas only down to the bypass pressure, the turbine cannot pay for the compression (πf too high for πc), so the streams cannot mix (α would be negative).
 * - no-shaft-power: the turbine stops at or above what the compressor needs, so nothing is left for the propeller.
 * - mixer-sonic: the mixer is too small for the flow (M6 too high): a stream entering or leaving it would be sonic.
 * - exhaust-pressure: the turbine expands the gas below ambient pressure, so it cannot leave the nozzle (turboprop, τt too low).
 * - low-compression: off-design only: πc is so low that the design point is not a balance the engine holds.
 * - below-idle: off-design only: the throttle is too low for the fixed engine to keep itself turning.
 * - no-bypass: off-design only: in a mixed turbofan, the core's pressure at the mixer keeps all the bypass air out.
 * - nozzle-pressure: the gas reaches the nozzle below ambient pressure while the turbine still drives what it must.
 */
export type Reason = 'ram-too-hot' | 'compressor-too-hot' | 'turbine-work' | 'at-rest' | 'no-thrust' | 'afterburner-cold' | 'mixer-pressure' | 'no-shaft-power' | 'exhaust-pressure' | 'nozzle-pressure' | 'mixer-sonic' | 'below-idle' | 'no-bypass' | 'low-compression';

export type Status = 'ok' | 'no-cycle' | 'no-thrust';

/** Flight condition and design choices. `pic` only matters to engines with a compressor. */
export interface CycleInputs {
  /** flight Mach number */
  M0: number;
  /** combustor exit total temperature, K */
  Tt4: number;
  /** free-stream static temperature, K (from the atmosphere) */
  T0: number;
  /** compressor pressure ratio */
  pic?: number;
  /** afterburner exit total temperature, K; undefined when the afterburner is off */
  Tt7?: number;
  /** fan pressure ratio (turbofan) */
  pif?: number;
  /** bypass ratio α = ṁ bypass / ṁ core (turbofan); ignored when the exhausts mix, where it follows from the pressures */
  alpha?: number;
  /** turbofan with the two streams mixed before one nozzle */
  mixed?: boolean;
  /** turboprop: total turbine temperature ratio τt = τtH·τtL (how far the turbines expand the gas) */
  tt?: number;
  /** turboprop: propeller efficiency, shaft power to thrust power */
  etaProp?: number;
}

/** The propeller of a turboprop. */
export interface PropResult {
  /** work coefficients C = F·V0/(ṁ0·cp·T0) of the propeller and of the core jet */
  Cprop: number;
  Ccore: number;
  /** share of the thrust from the propeller, 0 … 1 */
  share: number;
  /** shaft power to the propeller per kg/s of air, kW/(kg/s) */
  power: number;
  /** temperature ratios of the gas generator turbine (drives the compressor) and of the power turbine */
  ttH: number;
  ttL: number;
}

/** The bypass stream of a turbofan. */
export interface FanResult {
  alpha: number;
  /** fan temperature ratio τf */
  tf: number;
  /** fan jet speed, m/s */
  V19: number;
  /** share of the thrust from the bypass stream, 0 … 1 (null when the streams mix into one jet) */
  share: number | null;
  /** the streams mix before one nozzle; α then follows from matching pressures */
  mixed: boolean;
  /** T–s of the bypass stream: isentropic up to 13 and back down to p0 at 19 */
  ts: [Station, number, number][];
}

/** One result shape for every engine, so views draw any engine without knowing which one it is. */
export interface CycleResult {
  ok: boolean;
  status: Status;
  why: Reason | null;
  /** stations this engine uses, in flow order */
  stations: Station[];
  /** temperature per station, K: static at 0, total elsewhere; may hold stations the cycle skips (dry Tt7 = Tt5) */
  T: Partial<Record<Station, number>>;
  /** T–s points: [station, s − s0 in J/(kg·K), T in K]; static temperature at 0 and 9 */
  ts: [Station, number, number][];
  T0: number;
  a0: number;
  /** ram temperature ratio τr = Tt0/T0 */
  tr: number;
  /** τλ = Tt4/T0 */
  tl: number;
  /** τλAB = Tt7/T0, or null without an afterburner */
  tlAB: number | null;
  /** compressor temperature ratio τc (1 without a compressor) */
  tc: number;
  /** turbine temperature ratio τt (1 without a turbine) */
  tt: number;
  /** specific thrust F/ṁ0, N·s/kg (per kg/s of all the air, core and bypass) */
  F: number;
  /** fuel–air ratio of the core stream */
  f: number;
  /** thrust-specific fuel consumption, mg/(N·s) */
  S: number;
  etaT: number;
  etaP: number;
  /** overall efficiency η0 = ηT·ηP */
  eta0: number;
  /** flight speed, m/s */
  V0: number;
  /** jet speed, m/s */
  V9: number;
  /** the bypass stream, or null for engines without a fan */
  fan: FanResult | null;
  /** the propeller, or null for engines without one */
  prop: PropResult | null;
  /** real cycles only: what the losses leave */
  real?: RealResult;
}

/** What a real cycle adds (Mattingly ch. 7). */
export interface RealResult {
  /** diffuser total pressure ratio, πd max times the ram recovery ηr */
  pid: number;
  /** compressor and turbine adiabatic efficiencies that the polytropic ones give, or null without them */
  etaC: number | null;
  etaTurb: number | null;
  /** power turbine adiabatic efficiency (turboprop) */
  etaL?: number;
  /** fan adiabatic efficiency, for engines with a fan */
  etaF?: number;
  /** fan nozzle exit total-to-static pressure ratio, Pt19/P19 (separate exhausts) */
  pt19p19?: number;
  /** nozzle exit total-to-static pressure ratio, Pt9/P9 */
  pt9p9: number;
  /** jet Mach number */
  M9: number;
}

export type Cycle = (inputs: CycleInputs) => CycleResult;
