/** Navigator invariants (ARCHITECTURE §6): URL round trip, robust parsing, results = cycle(inputs). */
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { ENGINES, ENGINE_ORDER, type EngineId, type Inputs } from '../content';
import { format, parse, type Route } from './route';
import { compute, inputsOf, useApp } from './store';
import { toCsv } from './csv';

/** any state the UI can reach: an engine, a lens, an item, every slider on one of its steps */
const reachable: fc.Arbitrary<Route> = fc.constantFrom(...ENGINE_ORDER).chain((engine: EngineId) => {
  const e = ENGINES[engine];
  return fc.integer({ min: 0, max: e.lenses.length - 1 }).chain((lens) =>
    fc.record({
      mode: fc.constant('engine' as const),
      engine: fc.constant(engine),
      lens: fc.constant(lens),
      item: fc.integer({ min: 0, max: e.lenses[lens]!.items.length - 1 }),
      inputs: fc.record(Object.fromEntries(e.controls.map((c) => [c.k, fc.integer({ min: 0, max: Math.round((c.max - c.min) / c.step) }).map((n) => +(c.min + n * c.step).toFixed(6))]))) as fc.Arbitrary<Partial<Inputs>>,
    }),
  );
});

describe('route', () => {
  it('parse(format(route)) = route for every reachable state', () =>
    fc.assert(fc.property(reachable, (r) => { expect(parse(format(r))).toEqual(r); }), { numRuns: 3000 }));

  it('theory routes round-trip', () => {
    for (const r of [{ mode: 'theory', section: null }, { mode: 'theory', section: 'brayton' }] as Route[]) expect(parse(format(r))).toEqual(r);
  });

  it('any text parses to a valid route with inputs inside their ranges', () =>
    fc.assert(fc.property(fc.string(), fc.string(), fc.string(), fc.string(), (a, b, c, q) => {
      const r = parse(`#/${a}/${b}/${c}?${q}&M0=${a}&Tt4=${q}`);
      if (r.mode === 'theory') return true;
      const e = ENGINES[r.engine];
      expect(e.lenses[r.lens]?.items[r.item]).toBeDefined();
      for (const ctl of e.controls) {
        const v = r.inputs[ctl.k];
        if (v !== undefined) expect(v >= ctl.min && v <= ctl.max && Number.isFinite(v)).toBe(true);
      }
      return true;
    }), { numRuns: 3000 }));

  it('blank or junk values are ignored, out-of-range values are clamped', () => {
    const r = parse('#/turbojet/cycle/compression?M0=%20&pic=999&Tt4=abc&h=-4');
    expect(r).toMatchObject({ mode: 'engine', engine: 'turbojet', inputs: { pic: 40, h: 0 } });
    expect(r.mode === 'engine' && r.inputs.M0).toBeUndefined();
  });
});

describe('store', () => {
  it('results always equal the cycle of the current inputs, after any sequence of actions', () => {
    const action = fc.oneof(
      reachable.map((r) => () => useApp.getState().applyRoute(r)),
      fc.constantFrom('M0', 'Tt4', 'h', 'pic').chain((k) => fc.double({ min: 0, max: 40, noNaN: true }).map((v) => () => {
        const s = useApp.getState();
        const c = ENGINES[s.engine].controls.find((x) => x.k === k);
        if (c) s.setInput(c.k, Math.min(c.max, Math.max(c.min, v)));
      })),
      fc.constantFrom(1, -1).map((d) => () => useApp.getState().step(d as 1 | -1)),
      fc.constant(() => useApp.getState().pickStation(4)),
      fc.constant(() => useApp.getState().pickPart('burner', null)),
    );
    fc.assert(fc.property(fc.array(action, { maxLength: 30 }), (acts) => {
      for (const a of acts) a();
      const s = useApp.getState();
      expect(s.results).toEqual(compute(ENGINES[s.engine], inputsOf(s)));
      expect(ENGINES[s.engine].lenses[s.lens]?.items[s.item]).toBeDefined();
    }), { numRuns: 500 });
  });

  it('a new item sets the explode of its scene and clears the pick', () => {
    const s = useApp.getState();
    s.applyRoute(parse('#/turbojet/anatomy/exploded'));
    expect(useApp.getState().view.explode).toBe(1);
    useApp.getState().pickPart('shaft', 'bearing');
    expect(useApp.getState()).toMatchObject({ item: 6, pickedTag: 'bearing' });
  });
});

describe('csv', () => {
  it('uses "." as the decimal mark and one row per quantity', () => {
    const e = ENGINES.turbojet, i = e.defaults, text = toCsv(e, i, compute(e, i));
    expect(text).toContain('Tt4,1670.0,K');
    expect(text.split('\n')[0]).toBe('quantity,value,unit');
    for (const row of text.trim().split('\n').slice(1)) {
      const [, value, unit] = row.split(',');
      expect(row.split(',').length, row).toBe(3); // no thousands separators splitting a number
      if (unit === 'K') expect(Number.isFinite(Number(value)), row).toBe(true);
    }
  });
});
