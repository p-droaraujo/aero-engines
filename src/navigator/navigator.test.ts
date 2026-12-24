/** Navigator invariants: URL round trip, robust parsing, results = cycle(inputs). */
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { ENGINES, ENGINE_ORDER, shown, type EngineId, type Inputs } from '../content';
import { format, parse, type Route } from './route';
import { change, compute, effectiveOf, flyOf, inputsOf, pinnedCycleOf, pinnedOf, pinnedResult, routeOf, tabOf, useApp } from './store';
import { ctxOf, solve } from './cycle';
import { envelope, flightPoint, operating, throttle } from './flight';
import { t } from '../i18n';
import { absolute, csvFileName, toCsv } from './csv';
import { CMP_LENSES, COMPARE_DEFAULT, FLIGHT_RANGE, compareCsv, compareCsvName, run } from './compare';
import { back, factorOf, units, type Quantity } from '../lib/units';

/**
 * any state the UI can reach: an engine, a lens, every control on one of its steps, and an item the
 * options show; controls an option hides are not in the URL, so they are left out
 */
const reachable: fc.Arbitrary<Route> = fc.constantFrom(...ENGINE_ORDER).chain((engine: EngineId) => {
  const e = ENGINES[engine];
  const values = fc.record(Object.fromEntries(e.controls.map((c) => [c.k, fc.integer({ min: 0, max: Math.round((c.max - c.min) / c.step) }).map((n) => +(c.min + n * c.step).toFixed(6))]))) as fc.Arbitrary<Inputs>;
  return fc.tuple(fc.integer({ min: 0, max: e.lenses.length - 1 }), values, fc.boolean()).chain(([lens, all, real]) => {
    // the component figures are in the link only in the real cycle, and only where they differ from the defaults
    const inputs = Object.fromEntries(e.controls.filter((c) => shown(c, all) && (!c.fig || (real && all[c.k] !== e.defaults[c.k]))).map((c) => [c.k, all[c.k]])) as Partial<Inputs>;
    const items = e.lenses[lens]!.items.flatMap((it, i) => (shown(it, all) ? [i] : []));
    return fc.constantFrom(...items).map((item) => ({ mode: 'engine' as const, engine, lens, item, inputs, ...(real ? { cycle: 'real' as const } : {}) }));
  });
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
      if (r.mode !== 'engine') return true;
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
      fc.constant(() => useApp.getState().pickPart('ab', null)),
      fc.constantFrom(0, 1).map((v) => () => {
        const s = useApp.getState();
        if (ENGINES[s.engine].controls.some((c) => c.k === 'ab')) s.setInput('ab', v);
      }),
      fc.constantFrom('ideal', 'real').map((m) => () => useApp.getState().setCycle(m as 'ideal' | 'real')),
    );
    fc.assert(fc.property(fc.array(action, { maxLength: 30 }), (acts) => {
      for (const a of acts) a();
      const s = useApp.getState();
      expect(s.results).toEqual(compute(ENGINES[s.engine], inputsOf(s), s.cycle));
      const it = ENGINES[s.engine].lenses[s.lens]?.items[s.item];
      expect(it).toBeDefined();
      expect(shown(it!, inputsOf(s)), it!.id).toBe(true);
    }), { numRuns: 500 });
  });

  it('a new item sets the explode of its scene and clears the pick', () => {
    const s = useApp.getState();
    s.applyRoute(parse('#/turbojet/anatomy/exploded'));
    expect(useApp.getState().view.explode).toBe(1);
    useApp.getState().pickPart('shaft', 'bearing');
    const shaft = ENGINES.turbojet.lenses[0]!.items.findIndex((it) => it.id === 'shaft');
    expect(useApp.getState()).toMatchObject({ item: shaft, pickedTag: 'bearing' });
  });

  it('switching the afterburner off leaves its items for the first item of the lens', () => {
    useApp.getState().applyRoute(parse('#/turbojet/cycle/reheat?ab=1'));
    expect(useApp.getState().item).toBe(ENGINES.turbojet.lenses[1]!.items.findIndex((it) => it.id === 'reheat'));
    useApp.getState().setInput('ab', 0);
    expect(ENGINES.turbojet.lenses[1]!.items[useApp.getState().item]!.id).toBe('compression');
    expect(useApp.getState().results.stations).not.toContain(7);
  });

  it('a link to an afterburner item with it off opens the first item instead', () => {
    useApp.getState().applyRoute(parse('#/turbojet/perf/tt7?ab=0'));
    expect(ENGINES.turbojet.lenses[2]!.items[useApp.getState().item]!.id).toBe('pic');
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

  it('follows the shown units: imperial values convert back to the SI ones', () => {
    const e = ENGINES.turbojet, i = e.defaults, r = compute(e, i);
    const si = new Map(toCsv(e, i, r).trim().split('\n').map((x) => x.split(',')).map(([k, v, u]) => [k, { v: Number(v), u }]));
    units.sys = 'imp';
    try {
      const imp = toCsv(e, i, r).trim().split('\n').slice(1).map((x) => x.split(','));
      expect(csvFileName(e, i)).toMatch(/-imp\.csv$/);
      const q: Record<string, Quantity> = { '°R': 'T', kft: 'h', 'ft/s': 'V', 'lbf·s/lbm': 'Fs', 'lbm/(lbf·h)': 'S', lbf: 'F', 'lbm/s': 'mdot', 'lbm/h': 'mf' };
      let n = 0;
      for (const [k, v, u] of imp) {
        const s = si.get(k!)!;
        if (!q[u!]) { expect(u, k).toBe(s.u); continue; }
        expect(back(q[u!]!, Number(v)) * factorOf(q[u!]!, 'si') / s.v, k).toBeCloseTo(1, 3); // SI shows thrust in kN
        n++;
      }
      expect(n).toBeGreaterThan(8);
    } finally { units.sys = 'si'; }
  });
});

describe('compare', () => {
  /** any comparison the UI can reach: a lens, flight values on their steps, hidden engines, design inputs that differ */
  const step = (min: number, max: number, s: number) => fc.integer({ min: 0, max: Math.round((max - min) / s) }).map((n) => +(min + n * s).toFixed(6));
  const reachableCompare: fc.Arbitrary<Route> = fc.record({
    lens: fc.constantFrom(...CMP_LENSES),
    M0: step(FLIGHT_RANGE.M0.min, FLIGHT_RANGE.M0.max, FLIGHT_RANGE.M0.step),
    h: step(FLIGHT_RANGE.h.min, FLIGHT_RANGE.h.max, FLIGHT_RANGE.h.step),
    Tt4: step(FLIGHT_RANGE.Tt4.min, FLIGHT_RANGE.Tt4.max, FLIGHT_RANGE.Tt4.step),
    hidden: fc.subarray(ENGINE_ORDER),
    pic: step(ENGINES.turbojet.controls.find((c) => c.k === 'pic')!.min, 40, 1),
    alpha: fc.option(step(1, 10, 0.5), { nil: undefined }),
  }).map((x) => ({
    mode: 'compare' as const, lens: x.lens, flight: { M0: x.M0, h: x.h, Tt4: x.Tt4 }, hidden: x.hidden,
    inputs: { turbojet: { pic: x.pic }, ...(x.alpha !== undefined ? { turbofan: { alpha: x.alpha } } : {}) },
  }));

  it('parse(format(route)) = route for compare routes', () =>
    fc.assert(fc.property(reachableCompare, (r) => { expect(parse(format(r))).toEqual(r); }), { numRuns: 1000 }));

  it('junk is ignored and values are clamped', () => {
    const r = parse('#/compare/nope?M0=99&h=abc&hide=ramjet,x&turbojet.pic=999&turbojet.M0=2&x.pic=3');
    expect(r).toEqual({ mode: 'compare', lens: 'map', flight: { M0: FLIGHT_RANGE.M0.max }, hidden: ['ramjet'], inputs: { turbojet: { pic: 40 } } });
  });

  it('the link carries the comparison and the designs that differ from the defaults', () => {
    // start from the defaults: the property tests above leave random designs in the store
    useApp.setState({ inputs: Object.fromEntries(ENGINE_ORDER.map((id) => [id, { ...ENGINES[id].defaults }])) as Record<EngineId, Inputs> });
    useApp.getState().applyRoute(parse('#/compare/eta?M0=1.2&hide=turboprop&turbofan.alpha=8'));
    useApp.getState().setInputOf('turbojet', 'ab', 1);
    const s = useApp.getState();
    expect(s.mode).toBe('compare');
    expect(s.compare).toMatchObject({ lens: 'eta', flight: { M0: 1.2 }, hidden: ['turboprop'] });
    expect(format(routeOf(s))).toContain('turbofan.alpha=8');
    expect(format(routeOf(s))).toContain('turbojet.ab=1');
    expect(format(routeOf(s))).not.toContain('ramjet.');
  });

  it('an input changed in Compare is the input of the engine tab, and its results follow', () => {
    useApp.getState().applyRoute(parse('#/turbojet/anatomy/overview'));
    useApp.getState().applyRoute(parse('#/compare/map'));
    useApp.getState().setInputOf('turbojet', 'pic', 17);
    const s = useApp.getState();
    expect(s.inputs.turbojet.pic).toBe(17);
    expect(s.results).toEqual(compute(ENGINES.turbojet, s.inputs.turbojet));
  });

  it('the CSV has one row per engine shown, with "." decimals', () => {
    const inputs = Object.fromEntries(ENGINE_ORDER.map((id) => [id, { ...ENGINES[id].defaults }])) as Record<EngineId, Inputs>;
    const text = compareCsv(inputs, { ...COMPARE_DEFAULT, hidden: ['ramjet'] });
    const rows = text.trim().split('\n');
    expect(rows).toHaveLength(4);
    const n = rows[0]!.split(',').length;
    for (const row of rows) expect(row.split(',').length, row).toBe(n);
    expect(rows.find((r) => r.startsWith('Turboprop'))).toMatch(/,,[\d.]+,/); // no F/ṁ0 for the turboprop
  });

  it('the CSV follows the shown units', () => {
    const inputs = Object.fromEntries(ENGINE_ORDER.map((id) => [id, { ...ENGINES[id].defaults }])) as Record<EngineId, Inputs>;
    units.sys = 'imp';
    try {
      const rows = compareCsv(inputs, COMPARE_DEFAULT).trim().split('\n');
      expect(rows[0]).toContain('h_kft,Tt4_°R');
      expect(rows[0]).toContain('S_lbm/(lbf.h)');
      expect(compareCsvName(COMPARE_DEFAULT.flight)).toMatch(/-imp\.csv$/);
      const tt4 = Number(rows[1]!.split(',')[4]);
      expect(back('T', tt4)).toBeCloseTo(COMPARE_DEFAULT.flight.Tt4, 0);
    } finally { units.sys = 'si'; }
  });

  it('the ramjet equals the turbojet at πc = 1', () => {
    const f = COMPARE_DEFAULT.flight;
    const a = run('ramjet', ENGINES.ramjet.defaults, { ...f, M0: 2 }), b = run('turbojet', { ...ENGINES.turbojet.defaults, pic: 1, ab: 0 }, { ...f, M0: 2 });
    expect(a.F).toBeCloseTo(b.F, 6);
    expect(a.S).toBeCloseTo(b.S, 6);
  });
});

describe('absolute thrust', () => {
  it('F = ṁ0·F/ṁ0, and the fuel flow is f times the core air (ṁ0, or ṁ0/(1+α) with a fan)', () => {
    fc.assert(fc.property(fc.constantFrom('turbojet', 'turbofan', 'ramjet') as fc.Arbitrary<EngineId>, fc.double({ min: 0.5, max: 500, noNaN: true }), (id, mdot) => {
      const e = ENGINES[id], i = { ...e.defaults, mdot }, r = compute(e, i);
      const { F, mf } = absolute(r, mdot);
      expect(F).toBeCloseTo(mdot * r.F, 6);
      const core = mdot / (1 + (r.fan?.alpha ?? 0));
      expect(mf / 3600).toBeCloseTo(r.f * core, 6);
    }), { numRuns: 300 });
  });

  it('the air flow sizes the engine and never changes the cycle', () => {
    const e = ENGINES.turbofan;
    expect(compute(e, { ...e.defaults, mdot: 3 })).toEqual(compute(e, { ...e.defaults, mdot: 300 }));
  });
});

/** a full design of an engine, every control on one of its steps */
const design = (engine: EngineId) => {
  const e = ENGINES[engine];
  return fc.record(Object.fromEntries(e.controls.map((c) => [c.k, fc.integer({ min: 0, max: Math.round((c.max - c.min) / c.step) }).map((n) => +(c.min + n * c.step).toFixed(6))]))) as fc.Arbitrary<Inputs>;
};
/** a pin's design as a link holds it: the component figures go through their own test (below) */
const shownOf = (engine: EngineId, i: Inputs): Partial<Inputs> =>
  Object.fromEntries(ENGINES[engine].controls.filter((c) => shown(c, i) && !c.fig).map((c) => [c.k, i[c.k]])) as Partial<Inputs>;

describe('pinned reference', () => {
  it('a route with a pin round-trips', () =>
    fc.assert(fc.property(reachable.chain((r) => design((r as Extract<Route, { mode: 'engine' }>).engine).map((p) => ({ r, p }))), ({ r, p }) => {
      const er = r as Extract<Route, { mode: 'engine' }>, e = ENGINES[er.engine], pin = shownOf(er.engine, p);
      // where the link has no ref.* for a figure, the pin takes the current one (as for any input)
      const full = { ...e.defaults, ...er.inputs, ...pin } as Inputs;
      for (const c of e.controls) if (c.fig && er.inputs[c.k] !== undefined && shown(c, full)) pin[c.k] = er.inputs[c.k];
      const withPin = { ...er, pinned: pin };
      expect(parse(format(withPin))).toEqual(withPin);
    }), { numRuns: 1000 }));

  it('junk ref values are ignored, out-of-range ones are clamped, unknown keys are dropped', () => {
    const r = parse('#/turbojet/anatomy/overview?pic=20&Tt4=1500&ref&ref.pic=999&ref.Tt4=abc&ref.nope=3&ref.M0=');
    expect(r).toMatchObject({ mode: 'engine', inputs: { pic: 20 }, pinned: { pic: ENGINES.turbojet.controls.find((c) => c.k === 'pic')!.max, Tt4: 1500 } });
    // ref.* without the ref mark is not a pin
    expect(parse('#/turbojet/anatomy/overview?pic=20&ref.pic=10')).not.toHaveProperty('pinned');
    expect(parse('#/turbojet/anatomy/overview?pic=20')).not.toHaveProperty('pinned');
  });

  it('pin, change, link, unpin: the pin keeps the old design and goes in and out of the URL', () => {
    const s = useApp.getState();
    s.applyRoute(parse('#/turbojet/anatomy/overview?pic=10'));
    s.setPinned(true);
    useApp.getState().setInput('pic', 30);
    const st = useApp.getState();
    expect(pinnedOf(st)!.pic).toBe(10);
    expect(inputsOf(st).pic).toBe(30);
    const link = format(routeOf(st));
    expect(link).toContain('&ref&ref.pic=10');
    expect(link).not.toContain('ref.Tt4');
    // a fresh open of the link restores the pin
    useApp.getState().setPinned(false);
    expect(format(routeOf(useApp.getState()))).not.toContain('ref.');
    useApp.getState().applyRoute(parse(link));
    expect(pinnedOf(useApp.getState())!.pic).toBe(10);
    // a link without ref.* has no pin
    useApp.getState().applyRoute(parse('#/turbojet/anatomy/overview?pic=10'));
    expect(pinnedOf(useApp.getState())).toBeNull();
  });

  it('a pin belongs to its engine', () => {
    const s = useApp.getState();
    s.applyRoute(parse('#/turbofan/anatomy/overview'));
    s.setPinned(true);
    useApp.getState().applyRoute(parse('#/ramjet/anatomy/overview'));
    expect(pinnedOf(useApp.getState())).toBeNull();
    useApp.getState().setPinned(false);
  });

  it('the pinned result is the cycle of the pinned inputs', () =>
    fc.assert(fc.property(fc.constantFrom(...ENGINE_ORDER).chain((id) => design(id).map((i) => ({ id, i }))), ({ id, i }) => {
      expect(pinnedResult(ENGINES[id], i)).toEqual(compute(ENGINES[id], i));
    }), { numRuns: 300 }));

  it('change: sign and size of the step from the reference', () => {
    expect(change(88, 100)).toBeCloseTo(-12);
    expect(change(108, 100)).toBeCloseTo(8);
    expect(change(5, 5)).toBe(0);
    expect(change(1, 0)).toBeNull();
    expect(change(NaN, 1)).toBeNull();
    fc.assert(fc.property(fc.double({ min: 1e-3, max: 1e6, noNaN: true }), fc.double({ min: 1e-3, max: 1e6, noNaN: true }), (a, b) => {
      expect(Math.sign(change(a, b)!)).toBe(a === b ? 0 : Math.sign(a - b));
    }));
  });
});

describe('cycle mode', () => {
  const st = () => useApp.getState();
  it('a link without cycle=real opens the ideal cycle; with it, the real one, and the URL keeps it', () => {
    st().applyRoute(parse('#/turbojet/cycle/brayton?pic=10'));
    expect(st().cycle).toBe('ideal');
    expect(st().results.real).toBeUndefined();
    st().applyRoute(parse('#/turbojet/cycle/brayton?cycle=real&pic=10'));
    expect(st().cycle).toBe('real');
    expect(st().results).toEqual(ENGINES.turbojet.real({ ...inputsOf(st()), T0: st().results.T0 }, ENGINES.turbojet.figures));
    expect(format(routeOf(st()))).toMatch(/\?cycle=real&/);
    st().setCycle('ideal');
    expect(format(routeOf(st()))).not.toContain('cycle=');
  });

  it('switching carries a value still at the old default to the new one, and leaves a chosen value alone', () => {
    st().applyRoute(parse('#/turboprop/perf/tt'));
    expect(inputsOf(st()).tt).toBe(ENGINES.turboprop.defaults.tt);
    st().setCycle('real');
    expect(inputsOf(st()).tt).toBe(ENGINES.turboprop.realDefaults!.tt);
    expect(st().results.ok).toBe(true);
    st().setCycle('ideal');
    expect(inputsOf(st()).tt).toBe(ENGINES.turboprop.defaults.tt);
    st().setInput('tt', 0.7);
    st().setCycle('real');
    expect(inputsOf(st()).tt).toBe(0.7);
    st().setCycle('ideal');
  });

  it('every engine runs a real cycle at its defaults', () => {
    for (const id of ENGINE_ORDER) {
      st().applyRoute(parse(`#/${id}/anatomy/overview?cycle=real`));
      expect(st().results.ok, id).toBe(true);
      expect(st().results.real, id).toBeDefined();
    }
    st().setCycle('ideal');
  });

  it('a pin keeps the mode it was taken in, through a link', () => {
    st().applyRoute(parse('#/turbojet/anatomy/overview?pic=10'));
    st().setPinned(true);
    st().setCycle('real');
    const link = format(routeOf(st()));
    expect(link).toContain('cycle=real');
    expect(link).toContain('ref.cycle=ideal');
    st().setPinned(false);
    st().applyRoute(parse(link));
    expect(pinnedCycleOf(st())).toBe('ideal');
    expect(pinnedResult(ENGINES.turbojet, pinnedOf(st())!, pinnedCycleOf(st())).real).toBeUndefined();
    st().setPinned(false);
    st().setCycle('ideal');
  });

  it('Compare carries the mode in its link and runs every engine in it', () => {
    const r = parse('#/compare/map?cycle=real&M0=0.8');
    expect(r).toMatchObject({ mode: 'compare', cycle: 'real' });
    st().applyRoute(r);
    expect(st().cycle).toBe('real');
    expect(format(routeOf(st()))).toMatch(/^#\/compare\/map\?cycle=real/);
    expect(compareCsv(st().inputs, st().compare, 'real').split('\n')[1]).toContain(',real,');
    st().applyRoute(parse('#/compare/map'));
    expect(st().cycle).toBe('ideal');
  });

  it('the real optimum rows sit where the real cycle peaks', () => {
    const e = ENGINES.turbojet, i = { ...e.defaults, M0: 2, pic: 10 };
    const x = ctxOf(e, i, 'real');
    const it = e.lenses.flatMap((l) => l.items).find((k) => k.id === 'pic')!;
    const row = it.kv!(compute(e, i, 'real'), i, x).find(([k]) => k === t.rows.peakPic);
    const best = Number(row![1].replace(',', ''));
    const F = (p: number) => compute(e, { ...i, pic: p }, 'real').F;
    expect(F(best)).toBeGreaterThan(F(best * 0.97));
    expect(F(best)).toBeGreaterThan(F(best * 1.03));
  });
});

describe('component figures', () => {
  const st = () => useApp.getState();
  it('a figure changes the real cycle only, and the link carries it only in Real and only when it differs', () => {
    st().applyRoute(parse('#/turbojet/anatomy/overview?cycle=real'));
    const F0 = st().results.F;
    expect(format(routeOf(st()))).not.toMatch(/[?&]ec=/);
    st().setInput('ec', 0.85);
    expect(st().results.F).toBeLessThan(F0);
    const link = format(routeOf(st()));
    expect(link).toContain('ec=0.85');
    st().setCycle('ideal');
    expect(format(routeOf(st()))).not.toMatch(/[?&]ec=/);
    st().applyRoute(parse(link));
    expect(inputsOf(st()).ec).toBe(0.85);
    st().restore('figs');
    expect(inputsOf(st()).ec).toBe(ENGINES.turbojet.defaults.ec);
    expect(st().results.F).toBeCloseTo(F0, 9);
    st().setCycle('ideal');
  });

  it('a pin keeps its figures through a link', () => {
    st().applyRoute(parse('#/turbojet/anatomy/overview?cycle=real&ec=0.85'));
    st().setPinned(true);
    st().restore('figs');
    const link = format(routeOf(st()));
    expect(link).toContain('ref.ec=0.85');
    st().setPinned(false);
    st().applyRoute(parse(link));
    expect(pinnedOf(st())!.ec).toBe(0.85);
    expect(inputsOf(st()).ec).toBe(ENGINES.turbojet.defaults.ec);
    st().setPinned(false);
    st().setCycle('ideal');
  });

  it('restoring the parameters leaves the options and the figures alone', () => {
    st().applyRoute(parse('#/turbojet/anatomy/overview?cycle=real&pic=30&ab=1&ec=0.85'));
    st().restore('params');
    const i = inputsOf(st());
    expect([i.pic, i.ab, i.ec]).toEqual([ENGINES.turbojet.defaults.pic, 1, 0.85]);
    st().setCycle('ideal');
  });

  it('a real link applied in a session resets the figures it leaves out, as a fresh open does', () => {
    st().applyRoute(parse('#/turbojet/anatomy/overview?cycle=real&pic=14&ec=0.85'));
    const changed = st().results.F;
    st().applyRoute(parse('#/turbojet/anatomy/overview?cycle=real&pic=14'));
    expect(inputsOf(st()).ec).toBe(ENGINES.turbojet.defaults.ec);
    expect(st().results.F).toBeGreaterThan(changed);
    st().setCycle('ideal');
  });

  it('the mixed turbofan has the mixer Mach M6, typical 0.4, and it costs thrust', () => {
    st().applyRoute(parse('#/turbofan/anatomy/overview?cycle=real&mix=1'));
    expect(inputsOf(st()).M6).toBe(0.4);
    const F = st().results.F;
    st().setInput('M6', 0.6);
    expect(st().results.F).toBeLessThan(F);
    expect(format(routeOf(st()))).toContain('M6=0.6');
    st().setInput('M6', 0.8);
    expect(st().results.why).toBe('mixer-sonic');
    st().restore('figs');
    st().setCycle('ideal');
  });

  it('Compare carries the figures that differ, in Real only', () => {
    st().applyRoute(parse('#/compare/map?cycle=real&turbofan.ef=0.85'));
    expect(st().inputs.turbofan.ef).toBe(0.85);
    expect(format(routeOf(st()))).toContain('turbofan.ef=0.85');
    st().setCycle('ideal');
    expect(format(routeOf(st()))).not.toContain('ef=');
  });
});


describe('flying a built engine', () => {
  const st = () => useApp.getState();
  const open = (h: string) => st().applyRoute(parse(h));
  const J = ENGINES.turbojet;
  const num = (min: number, max: number) => fc.double({ min, max, noNaN: true });

  it('at its design point it gives the design, ideal and real', () =>
    fc.assert(fc.property(num(0.1, 2.2), num(0, 18), num(1300, 2000), num(2, 30), fc.constantFrom('ideal' as const, 'real' as const), fc.constantFrom(0, 1), (M0, h, Tt4, pic, m, ab) => {
      const i: Inputs = { ...J.defaults, M0, h, Tt4, pic, ab };
      const on = compute(J, i, m), { results: r, op } = solve(J, i, m, { M0, h, Tt4 });
      if (!on.ok || on.F < 1 || r.why === 'low-compression') return;
      expect(op!.mdot).toBeCloseTo(1, 6);
      for (const k of ['F', 'S', 'f', 'etaT', 'etaP', 'V9', 'tc', 'tt'] as const) expect(Math.abs(r[k] - on[k])).toBeLessThanOrEqual(1e-6 * Math.max(1, Math.abs(on[k])));
      r.ts.forEach(([s, x, T], n) => {
        expect(s).toBe(on.ts[n]![0]);
        expect(x).toBeCloseTo(on.ts[n]![1], 3);
        expect(T).toBeCloseTo(on.ts[n]![2], 3);
      });
    }), { numRuns: 1000 }));

  it('flying changes nothing of the design, and back to design restores the same screen', () => {
    open('#/turbojet/cycle/turbine?ab=0&cycle=real&M0=2&pic=10&Tt4=1670&h=11');
    const before = format(routeOf(st())), r = st().results, i = inputsOf(st());
    st().setFlying(true);
    st().setFlight({ M0: 0.8, Tt4: 1500 });
    expect(inputsOf(st())).toBe(i);
    expect(st().results.F).not.toBeCloseTo(r.F, 0);
    expect(effectiveOf(st()).pic).toBeCloseTo(12, 6);
    st().setFlying(false);
    expect(format(routeOf(st()))).toBe(before);
    expect(st().results).toEqual(r);
    expect(st().op).toBeNull();
  });

  it('the link reproduces the flight, its limit and a pin taken in flight', () =>
    fc.assert(fc.property(num(0, 3), num(0, 20), num(800, 1670), fc.option(num(10, 60), { nil: undefined }), fc.boolean(), fc.boolean(), (M0, h, Tt4, picMax, pin, real) => {
      open(`#/turbojet/perf/pic?${real ? 'cycle=real&' : ''}M0=2&pic=10&Tt4=1670&h=11`);
      st().goTab('fly');
      if (pin) st().setPinned(true);
      st().setFlight({ M0, h, Tt4, ...(picMax === undefined ? {} : { picMax }) });
      const link = format(routeOf(st())), was = { r: st().results, fly: flyOf(st()), pinnedFly: st().pinnedFly };
      open('#/turbojet');
      expect(flyOf(st())).toBeNull();
      expect(st().pinnedFly).toEqual({});
      open(link);
      expect(flyOf(st())).toEqual(was.fly);
      expect(st().results).toEqual(was.r);
      expect(st().pinnedFly).toEqual(was.pinnedFly);
      expect(format(routeOf(st()))).toBe(link);
    }), { numRuns: 300 }));

  it('the throttle stays at or below the design Tt4, from a link too', () => {
    open('#/turbojet/cycle/turbine?ab=0&Tt4=1500&fly&fly.Tt4=1900');
    expect(flyOf(st())!.Tt4).toBe(1500);
    st().setFlight({ Tt4: 3000 });
    expect(flyOf(st())!.Tt4).toBe(1500);
  });

  it('an item about choosing the engine gives way to one that is not', () => {
    open('#/turbojet/perf/pic?ab=0&M0=2&pic=10&Tt4=1670&h=11');
    st().setFlying(true);
    expect(J.lenses[st().lens]!.items[st().item]!.id).toBe('flight');
    open('#/turbojet/perf/pic?fly');
    expect(J.lenses[st().lens]!.items[st().item]!.id).toBe('flight');
    open('#/turbojet');
  });

  it('the turbofan flies with separate exhausts: πf and α settle too, in the HUD values, the CSV and the link', () => {
    const E = ENGINES.turbofan;
    open('#/turbofan/perf/alpha?cycle=real&M0=0.8&pic=24&pif=1.8&alpha=5&Tt4=1670&h=11&mix=0&fly&fly.M0=0.3&fly.h=0&fly.Tt4=1500');
    expect(E.lenses[st().lens]!.items[st().item]!.id).toBe('flight');
    const now = effectiveOf(st()), i = inputsOf(st());
    expect(now.alpha).toBeGreaterThan(5);
    expect(now.pif).toBeLessThan(1.8);
    expect([i.alpha, i.pif, i.pic]).toEqual([5, 1.8, 24]);
    expect(st().results.fan!.alpha).toBe(now.alpha);
    const csv = toCsv(E, i, st().results, 'real', undefined, { f: flyOf(st())!, op: st().op! });
    expect(csv).toMatch(/^design_alpha,5,$/m);
    expect(+/^alpha,(.*),$/m.exec(csv)![1]!).toBeCloseTo(now.alpha!, 3);
    const link = format(routeOf(st())), r = st().results;
    open('#/turbojet');
    open(link);
    expect(st().results).toEqual(r);
    // mixed and lit: its own items, the bypass ratio it was built with, and an afterburner that goes off and on
    st().setFlying(false);
    open('#/turbofan/perf/pifmix?cycle=real&M0=0.8&pic=24&pif=3&Tt4=1670&h=11&mix=1&ab=1&Tt7=2200&fly&fly.M0=1.4&fly.Tt7=2000');
    expect(E.lenses[st().lens]!.items[st().item]!.id).toBe('flightmix');
    const lit = st(), dry = solve(E, inputsOf(lit), 'real', { ...flyOf(lit)!, Tt7: 0 });
    expect(lit.op!.alphaR).toBeGreaterThan(0.5);
    expect(lit.op!.fan!.alpha).toBeGreaterThan(lit.op!.alphaR!);
    expect(lit.results.T[7]).toBe(2000);
    expect(lit.results.F).toBeGreaterThan(1.5 * dry.results.F);
    expect(dry.op!.fan).toEqual(lit.op!.fan);
    const hook = throttle(E, inputsOf(lit), 'real', flyOf(lit)!);
    expect(hook.wet[0]!.Tt7).toBeCloseTo(dry.results.T[6]! + 1, 6);
    st().setFlying(false);
    open('#/turbofan/anatomy/overview?mix=0');
    st().setFlying(false);
    open('#/turbojet');
  });

  it('the turboprop flies: τt and ηprop settle too, in the values in effect, the CSV and the link', () => {
    const E = ENGINES.turboprop;
    open('#/turboprop/perf/tt?cycle=real&M0=0.6&pic=15&Tt4=1500&tt=0.6&etaProp=0.83&h=6&fly&fly.M0=0.85&fly.h=0&fly.Tt4=1200');
    expect(E.lenses[st().lens]!.items[st().item]!.id).toBe('flight');
    const now = effectiveOf(st()), i = inputsOf(st()), r = st().results;
    expect(now.tt).toBeGreaterThan(0.6);
    expect(now.etaProp).toBeCloseTo(0.83 * 0.95, 9);
    expect([i.tt, i.etaProp, i.pic]).toEqual([0.6, 0.83, 15]);
    const csv = toCsv(E, i, r, 'real', undefined, { f: flyOf(st())!, op: st().op! });
    expect(csv).toMatch(/^design_tt,0\.6,$/m);
    expect(+/^tt,(.*),$/m.exec(csv)![1]!).toBeCloseTo(now.tt!, 4);
    const link = format(routeOf(st()));
    open('#/turbojet');
    open(link);
    expect(st().results).toEqual(r);
    st().setFlying(false);
    open('#/turbojet');
  });

  it('what cannot fly does not: the ramjet', () => {
    open('#/ramjet/anatomy/overview?fly&fly.M0=1');
    expect(flyOf(st())).toBeNull();
    st().setFlying(true);
    expect(st().op).toBeNull();
    expect(format(routeOf(st()))).not.toContain('fly');
  });

  it('the afterburner lights and goes out in flight, up to its design Tt7, and the link keeps it', () => {
    open('#/turbojet/anatomy/ab?cycle=real&M0=2&pic=10&Tt4=1670&h=11&ab=1&Tt7=2200&fly&fly.M0=1.2&fly.Tt7=2400');
    expect(flyOf(st())!.Tt7).toBe(2200);
    const wet = st().results, air = st().op!.mdot;
    st().setFlight({ Tt7: 0 });
    expect(st().op!.mdot).toBe(air);
    expect(st().results.F).toBeLessThan(wet.F);
    expect(st().results.S).toBeLessThan(wet.S);
    expect(st().results.stations).not.toContain(7);
    expect(effectiveOf(st()).ab).toBe(0);
    const link = format(routeOf(st())), dry = st().results;
    expect(link).toContain('fly.Tt7=0');
    open('#/turbojet');
    open(link);
    expect(st().results).toEqual(dry);
    expect(inputsOf(st()).ab).toBe(1);
    open('#/turbojet/anatomy/overview?ab=0');
  });

  it('a built engine keeps its stages; πc and air flow in the CSV are those in effect', () => {
    open('#/turbojet/anatomy/comp?cycle=real&M0=2&pic=10&Tt4=1670&h=11&fly&fly.M0=0.8');
    const i = inputsOf(st()), f = flyOf(st())!, op = st().op!;
    const csv = toCsv(J, i, st().results, 'real', undefined, { f, op });
    expect(csv).toMatch(/^pic,12,$/m);
    expect(csv).toMatch(/^design_pic,10,$/m);
    expect(csv).toMatch(/^M0,0.8,$/m);
    expect(csv).toContain('off-design');
    const rows = J.lenses[0]!.items.find((x) => x.id === 'comp')!.kv!(st().results, i, ctxOf(J, i, 'real', f, op));
    const onDesign = J.lenses[0]!.items.find((x) => x.id === 'comp')!.kv!(compute(J, i, 'real'), i, ctxOf(J, i, 'real'));
    expect(rows[1]).toEqual(onDesign[1]);
    expect(rows[2]![1]).not.toBe(onDesign[2]![1]);
    open('#/turbojet');
  });

  it('the panel tabs: Learn keeps its lens, Fly opens the flight items, Design leaves the flight', () => {
    open('#/turbojet/cycle/turbine?ab=0');
    expect(tabOf(st())).toBe('learn');
    st().goTab('fly');
    expect([tabOf(st()), J.lenses[st().lens]!.id, J.lenses[st().lens]!.items[st().item]!.id]).toEqual(['fly', 'perf', 'flight']);
    st().goTab('design');
    expect(flyOf(st())).toBeNull();
    expect([tabOf(st()), J.lenses[st().lens]!.items[st().item]!.id]).toEqual(['design', 'pic']);
    st().goTab('learn');
    expect(J.lenses[st().lens]!.id).toBe('cycle');
    // an old link to Matching, then in the Cycle, opens it in Fly; a link in flight always lands in Fly
    open('#/turbojet/cycle/matching?fly');
    expect([tabOf(st()), J.lenses[st().lens]!.items[st().item]!.id]).toEqual(['fly', 'matching']);
    open('#/turbojet/anatomy/comp?fly');
    expect([tabOf(st()), J.lenses[st().lens]!.items[st().item]!.id]).toEqual(['fly', 'flight']);
    st().goTab('learn');
    // the ramjet has no Fly tab to open
    open('#/ramjet/perf/M0');
    st().goTab('fly');
    expect([tabOf(st()), flyOf(st())]).toEqual(['design', null]);
    open('#/turbojet');
  });

  it('lens tabs open an item the flight shows, and flight items stay out of the design', () => {
    open('#/turbojet/cycle/turbine?ab=0&fly');
    st().goItem(2, 0);
    expect(J.lenses[2]!.items[st().item]!.flight).toBe(true);
    open('#/turbojet/perf/line');
    expect(J.lenses[2]!.items[st().item]!.flight).toBeUndefined();
  });

  it('the flight curves pass through the engine\'s point, and share one operating line while the nozzle is choked', () => {
    const i: Inputs = { ...J.defaults, ab: 1 }, f = { M0: 1.5, h: 10, Tt4: 1670, Tt7: 0 };
    const now = flightPoint(J, i, 'real', f), env = envelope(J, i, 'real', f, [0, 3]);
    expect(env.map((c) => c.h)).toEqual([10, 0, 5, 15, 20]);
    expect(env[0]!.pts[30]!.F).toBeCloseTo(now.F!, 6);
    for (let k = 1; k < 5; k++) if (env[k]!.h > 10) expect(env[k]!.pts[30]!.F!).toBeLessThan(now.F!);
    const hook = throttle(J, i, 'real', f);
    expect(hook.dry.at(-1)!.F).toBeCloseTo(now.F!, 6);
    expect(hook.wet.at(-1)!.F!).toBeGreaterThan(now.F!);
    expect(hook.wet.at(-1)!.S!).toBeGreaterThan(now.S!);
    // one line: πc at equal corrected flow agrees between the throttle sweep and the Mach sweep
    const { throttle: a, mach: b } = operating(J, i, 'real', f, [0, 3]);
    const line = a.filter((p) => p.mc2 !== null).sort((p, q) => p.mc2! - q.mc2!);
    for (const p of b.filter((q) => q.M0 > 1.6 && q.mc2 !== null)) {
      const n = line.findIndex((q) => q.mc2! >= p.mc2!);
      if (n <= 0) continue;
      const u = (p.mc2! - line[n - 1]!.mc2!) / (line[n]!.mc2! - line[n - 1]!.mc2!);
      expect(line[n - 1]!.pic + u * (line[n]!.pic - line[n - 1]!.pic)).toBeCloseTo(p.pic, 1);
    }
  });
});
