import { figuresOf, type Ctx, type CycleMode, type Engine, type Inputs } from '../content';
import { isa, type CycleResult, type Figures } from '../physics';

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

/** What an item's rows can ask: the mode, and the same cycle with some inputs changed. */
export const ctxOf = (e: Engine, i: Inputs, m: CycleMode): Ctx => ({ real: m === 'real', again: (over) => compute(e, { ...i, ...over }, m) });

/**
 * Inputs carried into the other mode: a value still at the old mode's default moves to the new one's,
 * so switching never lands on a design the new cycle cannot run only because of a default.
 */
export function carry(e: Engine, i: Inputs, to: CycleMode): Inputs {
  const from = defaultsOf(e, to === 'real' ? 'ideal' : 'real'), d = defaultsOf(e, to), out = { ...i };
  for (const k of Object.keys(e.realDefaults ?? {}) as (keyof Inputs)[]) if (i[k] === from[k]) out[k] = d[k]!;
  return out;
}
