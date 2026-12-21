import { figuresOf, type Control, type Ctx, type CycleMode, type Engine, type FlyInputs, type Inputs } from '../content';
import { IDEAL_FIGURES, PIC_MARGIN, isa, type CycleResult, type Figures, type FlyResult } from '../physics';

/**
 * One engine's cycle at the inputs given, in the mode given; T0 from the ISA at the altitude.
 * The real cycle runs with the engine's typical figures, overridden by the figures among the inputs.
 */
export function compute(e: Engine, i: Inputs, m: CycleMode = 'ideal', base: Figures = e.figures): CycleResult {
  const x = { ...i, T0: isa(i.h * 1000).T };
  return m === 'real' ? e.real(x, figuresOf(base, i)) : e.cycle(x);
}

/** The engine's defaults in a mode: the real cycle changes a few. */
export const defaultsOf = (e: Engine, m: CycleMode): Inputs => (m === 'real' ? { ...e.defaults, ...e.realDefaults } : e.defaults);

/** A cycle, and how the built engine runs it when it is flying (null: the cycle is a design). */
export interface Run { results: CycleResult; op: FlyResult | null }

/** Throttle range in flight, K: from near idle up to the design Tt4, the hottest the turbine was built for. */
export const TT4_IDLE = 800;
/** The coolest afterburner the slider offers, K; below the turbine exit it has nothing to heat, and the cycle says so. */
export const TT7_MIN = 1000;
/** The highest compressor limit the panel accepts. */
export const PIC_LIMIT_MAX = 60;

/** The compressor's limit on πc: the one set, or the default margin over the design; never below the design. */
export const picLimit = (i: Inputs, f: FlyInputs): number => Math.max(i.pic ?? 1, f.picMax ?? +((i.pic ?? 1) * PIC_MARGIN).toFixed(2));

export const canFly = (e: Engine, i: Inputs): boolean => !!e.fly?.can(i);

/** The afterburner's Tt7 in flight, up to the design's: 0 when it is off, or when the engine has none. */
export const flightTt7 = (i: Inputs, f: FlyInputs): number => (i.ab === 1 ? Math.min(i.Tt7!, f.Tt7 ?? i.Tt7!) : 0);

/** The design at its own point, ready to fly; the values given go over it. */
export function flyFrom(i: Inputs, over: Partial<FlyInputs> = {}): FlyInputs {
  const { Tt7: _, ...f } = { M0: i.M0, h: i.h, ...over, Tt4: Math.min(i.Tt4, over.Tt4 ?? i.Tt4) };
  return i.ab === 1 ? { ...f, Tt7: flightTt7(i, { ...f, Tt7: over.Tt7 }) } : f;
}

/**
 * An engine designed at `i` and, when `f` is given, flown there with its hardware fixed.
 * The ideal engine flies by the same equations as the real one, with perfect components.
 */
export function solve(e: Engine, i: Inputs, m: CycleMode, f?: FlyInputs | null): Run {
  if (!f || !e.fly?.can(i)) return { results: compute(e, i, m), op: null };
  const D = isa(i.h * 1000), X = isa(f.h * 1000);
  const op = e.fly.run({ ...i, T0: D.T, P0: D.p }, { M0: f.M0, Tt4: f.Tt4, T0: X.T, P0: X.p, Tt7: flightTt7(i, f) || undefined }, m === 'real' ? figuresOf(e.figures, i) : IDEAL_FIGURES, { Tt4: i.Tt4, pic: picLimit(i, f) });
  return { results: op.cycle, op };
}

/** Air mass flow in effect, kg/s: the design's, or what the built engine swallows where it flies. */
export const airFlow = (i: Inputs, op: FlyResult | null): number => (i.mdot ?? 0) * (op?.mdot ?? 1);

/** The inputs in effect: in flight, the flight's with the πc, air flow and, in a turbofan, πf and α, or in a turboprop τt and ηprop, the engine settles at (an afterburner that is off reads as absent). */
export function inEffect(i: Inputs, f: FlyInputs | null, op: FlyResult | null): Inputs {
  if (!f || !op) return i;
  const Tt7 = flightTt7(i, f);
  return { ...i, M0: f.M0, h: f.h, Tt4: op.Tt4, pic: op.pic, mdot: airFlow(i, op), ...op.fan, ...op.prop, ...(i.ab === 1 ? (Tt7 ? { Tt7 } : { ab: 0 }) : {}) };
}

/** The controls of a flight: M0, altitude, the throttle up to the design Tt4 and, with an afterburner, Tt7 up to the design's. */
export const flightControls = (e: Engine, i: Inputs): Control[] =>
  e.controls.flatMap((c) => (c.k === 'M0' || c.k === 'h' ? [c]
    : c.k === 'Tt4' ? [{ ...c, min: TT4_IDLE, max: i.Tt4 }]
    : c.k === 'Tt7' && i.ab === 1 ? [{ ...c, min: TT7_MIN, max: i.Tt7! }] : []));

/** What an item's rows can ask: the mode, where a built engine settles, and the same cycle with some inputs changed (in flight, the flight's). */
export const ctxOf = (e: Engine, i: Inputs, m: CycleMode, f: FlyInputs | null = null, op: FlyResult | null = null): Ctx => ({
  real: m === 'real',
  again: (over) => (f ? solve(e, i, m, { ...f, ...over }).results : compute(e, { ...i, ...over }, m)),
  ...(op ? { op } : {}),
});

/**
 * Inputs carried into the other mode: a value still at the old mode's default moves to the new one's,
 * so switching never lands on a design the new cycle cannot run only because of a default.
 */
export function carry(e: Engine, i: Inputs, to: CycleMode): Inputs {
  const from = defaultsOf(e, to === 'real' ? 'ideal' : 'real'), d = defaultsOf(e, to), out = { ...i };
  for (const k of Object.keys(e.realDefaults ?? {}) as (keyof Inputs)[]) if (i[k] === from[k]) out[k] = d[k]!;
  return out;
}
