/**
 * Off-design: a fixed engine away from its design point (Mattingly 1996, ch. 8):
 * O1 = Example 8-3, the book's step-by-step turbojet (numbers only);
 * O2 = flown at its design point, an engine is its design;
 * O3 = matching: flow continuity, the shaft balance, and how the throttle and the altitude act;
 * O4 = limits;
 * O5 = the afterburner: Example 8-7's reference point, and a core that does not notice it;
 * O6 = the two-spool turbofan: Example 8-8, its design point, and how πf and α move.
 */
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { fitMixer, flyTurbofan, flyTurbojet, flyTurboprop, IDEAL_FIGURES, isa, matchedTurbofan, realTurbofan, realTurbojet, realTurboprop, settleFan, settleMixed, SUBSONIC_FIGURES, TYPICAL_FIGURES, type FanCore, type Figures } from './index';
import { inletOf } from './offdesign/common';

const RUNS = { numRuns: 2000 };
const near = (a: number, b: number, r: number) => Math.abs(a - b) <= r * Math.max(1e-9, Math.abs(b));
const num = (min: number, max: number) => fc.double({ min, max, noNaN: true });
const at = (h: number) => { const a = isa(h); return { T0: a.T, P0: a.p }; };
const design = fc.record({ M0: num(0, 2.2), h: num(0, 18_000), Tt4: num(1300, 2000), pic: num(1.05, 30) })
  .map(({ h, ...d }) => ({ ...d, ...at(h) }));
const flight = fc.record({ M0: num(0, 2.2), h: num(0, 18_000) }).map(({ M0, h }) => ({ M0, ...at(h) }));
const figs = fc.constantFrom(IDEAL_FIGURES, TYPICAL_FIGURES);
const FREE = { Tt4: 1e5, pic: 1e5 };

describe('O1. Example 8-3, the turbojet of Example 7-1 at 9 km, Mach 1.5, throttled to 1670 K', () => {
  const fig: Figures = {
    ...TYPICAL_FIGURES,
    pid: 0.95, pib: 0.94, pin: 0.96, ec: 0.9, et: 0.9, etab: 0.98, etam: 0.99, p0p9: 0.5,
    gc: { gamma: 1.4, cp: 1004 }, gt: { gamma: 1.3, cp: 1239 },
  };
  const r = flyTurbojet({ M0: 2, T0: 216.7, P0: 19_400, Tt4: 1800, pic: 10 }, { M0: 1.5, T0: 229.8, P0: 30_800, Tt4: 1670 }, fig, undefined, 0.955);
  it.each([
    ['πc', r.pic, 11.53],
    ['τc', r.cycle.tc, 2.17],
    ['f', r.cycle.f, 0.03368],
    ['Pt9/P9', r.cycle.real!.pt9p9, 12.6],
    ['M9', r.cycle.real!.M9, 2.301],
    ['F/ṁ0, N·s/kg', r.cycle.F, 815.9],
    ['S, mg/(N·s)', r.cycle.S, 41.28],
    ['ṁ0, kg/s', 50 * r.mdot, 46.78],
    ['F, N', 50 * r.mdot * r.cycle.F, 38_170],
    ['ṁc2, over design', r.mc2, 1.106],
    ['ηT', r.cycle.etaT, 0.4636],
    ['ηP', r.cycle.etaP, 0.5564],
  ])('%s', (_k, got, want) => expect(Math.abs(got - want) / want).toBeLessThan(2e-3));
  it('the nozzle stays choked and no limit acts', () => { expect(r.choked).toBe(true); expect(r.limit).toBeNull(); });
});

describe('O2. at its design point the engine is its design', () => {
  it('ideal and real, choked or not', () => fc.assert(fc.property(design, figs, (d, fig) => {
    const on = realTurbojet(d, fig);
    if (!on.ok || on.F < 1) return;
    const r = flyTurbojet(d, d, fig);
    // little compression: the design is not a balance the engine holds, and it says so
    if (r.cycle.why === 'low-compression') { expect(d.pic).toBeLessThan(2.5); return; }
    expect(r.limit).toBeNull();
    for (const [a, b] of [[r.pic, d.pic], [r.mdot, 1], [r.mc2, 1], [r.cycle.F, on.F], [r.cycle.S, on.S], [r.cycle.etaT, on.etaT], [r.cycle.tt, on.tt]] as const) {
      expect(near(a, b, 1e-6), `${a} vs ${b}`).toBe(true);
    }
  }), RUNS));
});

describe('O3. matching', () => {
  it('while the nozzle is choked at design and in flight, the turbine keeps its design ratio', () => fc.assert(fc.property(design, flight, num(0.6, 1), figs, (d, x, k, fig) => {
    const D = flyTurbojet(d, d, fig), r = flyTurbojet(d, { ...x, Tt4: k * d.Tt4 }, fig, FREE);
    if (D.cycle.ok && r.cycle.ok && D.choked && r.choked) expect(near(r.cycle.tt, D.cycle.tt, 1e-9)).toBe(true);
  }), RUNS));
  it('an unchoked nozzle makes the turbine expand the gas less', () => fc.assert(fc.property(design, flight, num(0.5, 1), figs, (d, x, k, fig) => {
    const D = flyTurbojet(d, d, fig), r = flyTurbojet(d, { ...x, Tt4: k * d.Tt4 }, fig, FREE);
    if (D.cycle.ok && r.cycle.ok && D.choked && !r.choked) expect(r.cycle.tt).toBeGreaterThan(D.cycle.tt);
  }), RUNS));
  it('more throttle, more πc, air and thrust', () => fc.assert(fc.property(design, flight, num(0.6, 0.97), figs, (d, x, k, fig) => {
    const a = flyTurbojet(d, { ...x, Tt4: k * d.Tt4 }, fig, FREE), b = flyTurbojet(d, { ...x, Tt4: (k + 0.03) * d.Tt4 }, fig, FREE);
    if (!a.cycle.ok || !b.cycle.ok) return;
    expect(b.pic).toBeGreaterThan(a.pic);
    expect(b.mdot * b.cycle.F).toBeGreaterThan(a.mdot * a.cycle.F);
  }), RUNS));
  it('in the isothermal stratosphere, air flow and thrust scale with pressure alone', () => fc.assert(fc.property(design, num(0.3, 2.2), num(11_000, 20_000), (d, M0, h) => {
    const lo = isa(11_000), hi = isa(h);
    const a = flyTurbojet(d, { M0, T0: lo.T, P0: lo.p, Tt4: d.Tt4 }, TYPICAL_FIGURES), b = flyTurbojet(d, { M0, T0: hi.T, P0: hi.p, Tt4: d.Tt4 }, TYPICAL_FIGURES);
    if (!a.cycle.ok) return;
    expect(near(b.mdot / a.mdot, hi.p / lo.p, 1e-9)).toBe(true);
    expect(near(b.cycle.F, a.cycle.F, 1e-9)).toBe(true);
  }), RUNS));
});

describe('O5. the afterburner', () => {
  // Example 8-7 has two spools; one spool of the same πc, at the same losses, gives nearly the same reference point
  const fig: Figures = {
    ...TYPICAL_FIGURES, pid: 0.98, pib: 0.96, pin: 0.98, piAB: 0.94, ec: 0.9, et: 0.9, etab: 0.995, etaAB: 0.95, etam: 0.995, p0p9: 1,
    gc: { gamma: 1.4, cp: 1004.8 }, gt: { gamma: 1.3, cp: 1235.1 }, gAB: { gamma: 1.3, cp: 1235.1 },
  };
  const d = { M0: 0, T0: 288.2, P0: 101_325, Tt4: 1777.8, pic: 20, Tt7: 2000 };
  const wet = flyTurbojet(d, d, fig), off = flyTurbojet(d, { ...d, Tt7: undefined }, fig);
  it.each([
    ['f0', wet.cycle.f, 0.0554],
    ['F/ṁ0, N·s/kg', wet.cycle.F, 1350],
    ['S, mg/(N·s)', wet.cycle.S, 41.0],
    ['wet over dry thrust', wet.cycle.F / off.cycle.F, 1.2],
  ])('Example 8-7, %s', (_k, got, want) => expect(Math.abs(got - want) / want).toBeLessThan(0.02));

  const wetDesign = fc.tuple(design, num(1500, 2400)).map(([x, Tt7]) => ({ ...x, Tt7 }));
  it('flown at its design point, lit, the engine is its design', () => fc.assert(fc.property(wetDesign, figs, (x, g) => {
    const on = realTurbojet(x, g);
    if (!on.ok || on.F < 1) return;
    const r = flyTurbojet(x, x, g);
    if (r.cycle.why === 'low-compression') return;
    expect(near(r.cycle.F, on.F, 1e-6) && near(r.cycle.S, on.S, 1e-6) && near(r.mdot, 1, 1e-6)).toBe(true);
  }), RUNS));
  it('the core does not notice it: same πc, air and turbine, lit or not', () => fc.assert(fc.property(wetDesign, flight, num(0.6, 1), figs, (x, y, k, g) => {
    const at7 = { ...y, Tt4: k * x.Tt4 };
    const a = flyTurbojet(x, { ...at7, Tt7: x.Tt7 }, g), b = flyTurbojet(x, at7, g);
    expect([a.pic, a.mdot, a.Tt4, a.limit]).toEqual([b.pic, b.mdot, b.Tt4, b.limit]);
    if (a.cycle.ok && b.cycle.ok) { expect(a.cycle.tt).toBe(b.cycle.tt); expect(a.cycle.f).toBeGreaterThan(b.cycle.f); }
  }), RUNS));
});

describe('O4. limits', () => {
  it('πc and Tt4 never pass their limits, and the one named is reached', () => fc.assert(fc.property(design, flight, num(0.6, 1.4), figs, (d, x, k, fig) => {
    const r = flyTurbojet(d, { ...x, Tt4: k * d.Tt4 }, fig);
    if (!r.cycle.ok) return;
    expect(r.Tt4).toBeLessThanOrEqual(d.Tt4 * (1 + 1e-9));
    expect(r.pic).toBeLessThanOrEqual(1.2 * d.pic * (1 + 1e-9));
    if (r.limit === 'Tt4') expect(near(r.Tt4, d.Tt4, 1e-9)).toBe(true);
    if (r.limit === 'pic') expect(near(r.pic, 1.2 * d.pic, 1e-6)).toBe(true);
  }), RUNS));
  it('built for Mach 2 and flown slowly in cold air, the compressor limit holds the throttle back', () => {
    const r = flyTurbojet({ M0: 2, ...at(11_000), Tt4: 1670, pic: 10 }, { M0: 0.8, ...at(11_000), Tt4: 1670 }, TYPICAL_FIGURES);
    expect(r.limit).toBe('pic');
    expect(r.Tt4).toBeLessThan(1400);
  });
  it('with no compression, or too little to hold its speed, the engine does not fly', () => {
    for (const pic of [1, 1.3]) {
      const d = { M0: 0.3, ...at(0), Tt4: 1670, pic };
      expect(flyTurbojet(d, d, IDEAL_FIGURES).cycle.why).toBe('low-compression');
    }
  });
  it('with the throttle nearly closed at rest the engine cannot keep turning', () => {
    const r = flyTurbojet({ M0: 0, ...at(0), Tt4: 1670, pic: 10 }, { M0: 0, ...at(0), Tt4: 400 }, TYPICAL_FIGURES);
    expect(r.cycle.ok).toBe(false);
    expect(r.cycle.why).toBe('below-idle');
  });
});

describe('O6. the turbofan with separate exhausts', () => {
  describe('Example 8-8, built for 40 000 ft and Mach 0.8, run at sea level and at rest', () => {
    const K = 1 / 1.8, BTU = 4186.8;
    const fig: Figures = { ...SUBSONIC_FIGURES, pid: 0.99, pib: 0.96, pin: 0.99, pifn: 0.99, etab: 0.99, p0p9: 1, gc: { gamma: 1.4, cp: 0.24 * BTU }, gt: { gamma: 1.33, cp: 0.276 * BTU } };
    const T4 = 3000 * K, picH = 36 / 1.7;
    const R: FanCore = {
      Tt2: 390 * K * 1.128, Tt4: T4, Pt2P0: 1.524 * 0.99, pif: 1.7, tf: 1 + (1.7 ** (1 / 3.5) - 1) / 0.8815, picH, tcH: 1 + (picH ** (1 / 3.5) - 1) / 0.8512,
      ttH: 0.758, ptH: 0.2851, ttL: 0.7262, ptL: 0.2349, alpha: 8, etaF: 0.8815, etaCH: 0.8512, etaTL: 0.9068,
    };
    const m = settleFan(R, { Tt2: 518.7 * K, Tt4: T4, Pt2P0: 0.99 }, fig)!, c = matchedTurbofan({ M0: 0, T0: 518.7 * K, Tt4: T4 }, fig, m);
    const air = 600 * ((1 + m.alpha) / 9) * ((14.696 * 0.99 * m.pc) / (2.73 * 1.524 * 0.99 * 36));
    it.each([
      ['α', m.alpha, 9.103],
      ['πf', m.pf, 1.4973],
      ['πcH', m.pc / m.pf, 16.555],
      ['τcH', m.tc / m.tf, 2.4448],
      ['τtL', m.tt / R.ttH, 0.7293],
      ['f', c.f, 0.02769],
      ['M9', c.real!.M9, 0.8617],
      ['F/ṁ0, lbf·s/lbm', c.F / 9.80665, 29.04],
      ['S, (lbm/h)/lbf', c.S / 28.325, 0.3398],
      ['ṁ0, lbm/s', air, 1638],
      ['F, lbf', (air * c.F) / 9.80665, 47_570],
    ])('%s', (_k, got, want) => expect(Math.abs(got - want) / want).toBeLessThan(1e-3));
    it('both nozzles are unchoked there', () => { expect(m.choked).toBe(false); expect(c.real!.pt19p19!).toBeLessThan(1.893); });
  });

  const fan = fc.record({ M0: num(0, 1.5), h: num(0, 18_000), Tt4: num(1300, 2000), pif: num(1.1, 4), picH: num(2, 12), alpha: num(0, 12) })
    .map(({ h, pif, picH, ...d }) => ({ ...d, pif, pic: pif * picH, ...at(h) }));
  const gas = fc.constantFrom(IDEAL_FIGURES, SUBSONIC_FIGURES);
  it('flown at its design point it is its design', () => fc.assert(fc.property(fan, gas, (d, fig) => {
    const on = realTurbofan(d, fig);
    if (!on.ok || on.F < 1) return;
    const r = flyTurbofan(d, d, fig);
    expect(r.cycle.why).toBeNull();
    for (const [a, b] of [[r.pic, d.pic], [r.fan!.pif, d.pif], [r.fan!.alpha, d.alpha], [r.mdot, 1], [r.mc2, 1], [r.cycle.F, on.F], [r.cycle.S, on.S], [r.cycle.fan!.V19, on.fan!.V19], [r.cycle.etaT, on.etaT]] as const) {
      expect(Math.abs(a - b), `${a} vs ${b}`).toBeLessThanOrEqual(1e-6 * Math.max(1, Math.abs(b)));
    }
  }), RUNS));
  it('the two shafts and the two nozzles balance wherever it flies', () => fc.assert(fc.property(fan, flight, num(0.5, 1), gas, (d, x, k, fig) => {
    const on = realTurbofan(d, fig);
    if (!on.ok) return;
    const r = flyTurbofan(d, { ...x, Tt4: k * d.Tt4 }, fig);
    if (!r.cycle.ok) return;
    // works per kilogram of core air, over Tt4: the whole turbine pays for the compressor and the fan, at the design's ratio of 1 + f
    const work = (c: typeof on, alpha: number, Tt4: number) => ((c.T[2]! / Tt4) * (c.tc - 1 + alpha * (c.fan!.tf - 1))) / (1 - c.tt);
    expect(near(work(r.cycle, r.fan!.alpha, r.Tt4), work(on, d.alpha, d.Tt4), 1e-6)).toBe(true);
    expect(r.pic).toBeLessThanOrEqual(1.2 * d.pic * (1 + 1e-6));
  }), RUNS));
  it('less throttle: πc, πf and thrust fall and, at flight speed, α rises', () => fc.assert(fc.property(fan, flight, num(0.6, 0.97), gas, (d, x, k, fig) => {
    if (d.pif < 1.3 || d.pic < 3 * d.pif) return;
    const a = flyTurbofan(d, { ...x, Tt4: k * d.Tt4 }, fig, FREE), b = flyTurbofan(d, { ...x, Tt4: (k + 0.03) * d.Tt4 }, fig, FREE);
    if (!a.cycle.ok || !b.cycle.ok) return;
    expect(a.pic).toBeLessThan(b.pic);
    expect(a.fan!.pif).toBeLessThan(b.fan!.pif);
    expect(a.mdot * a.cycle.F).toBeLessThan(b.mdot * b.cycle.F);
    // at rest only the fan drives air through its nozzle, and near idle that flow falls faster than the core's at any speed
    if (x.M0 > 0.6 && d.alpha > 0.1 && a.pic > 0.6 * d.pic) expect(a.fan!.alpha).toBeGreaterThan(b.fan!.alpha);
  }), RUNS));
  it('a fan that does all the compression leaves no core compressor to fly', () => {
    const d = { M0: 0.8, ...at(11_000), Tt4: 1670, pic: 2, pif: 2, alpha: 1 };
    expect(flyTurbofan(d, d, SUBSONIC_FIGURES).cycle.why).toBe('low-compression');
  });
});

describe('O7. the mixed turbofan, with its afterburner', () => {
  describe('Example 8-10, an engine of 25 000 lbf built at sea level and at rest', () => {
    const K = 1 / 1.8, BTU = 4186.8, FT = 0.3048, hot = { gamma: 1.3, cp: 0.295 * BTU };
    const fig: Figures = {
      ...SUBSONIC_FIGURES, pid: 0.97, pib: 0.94, piM: 0.96, pin: 0.98, piAB: 0.94, etab: 0.99, etaAB: 0.95, etam: 0.99, M6: 0.4, p0p9: 1,
      gc: { gamma: 1.4, cp: 0.24 * BTU }, gt: hot, gAB: hot,
    };
    const Tt2 = 518.7 * K, Tt4 = 2909 * K, picH = 20 / 4.16;
    const spools: FanCore = {
      Tt2, Tt4, Pt2P0: 0.97, pif: 4.16, tf: 1 + (4.16 ** (1 / 3.5) - 1) / 0.8663, picH, tcH: 1 + (picH ** (1 / 3.5) - 1) / 0.8761,
      ttH: 0.8548, ptH: 0.46591, ttL: 0.8552, ptL: 0.4749, alpha: 0.5, etaF: 0.8663, etaCH: 0.8761, etaTL: 0.9169,
    };
    const R = fitMixer(spools, 1.0308, fig)!;
    /** the engine at a flight, its throttle held by the two limits, Tt4 3200 °R and πc 20 */
    const fly = (M0: number, kft: number, Tt7?: number) => {
      const A = isa(kft * 1000 * FT), x = inletOf(fig, M0, A.T, A.p);
      const point = (T: number) => { const m = settleMixed(R, { ...x, Tt4: T }, fig); return typeof m === 'string' ? null : m; };
      let lo = 1000, hi = 3200 * K;
      for (let n = 0; n < 50 && point(hi)!.pc > 20; n++) { const T = (lo + hi) / 2; if ((point(T)?.pc ?? 0) > 20) hi = T; else lo = T; if (hi - lo < 1e-6) break; }
      const m = point(hi)!, c = matchedTurbofan({ M0, T0: A.T, Tt4: hi, Tt7 }, fig, m);
      const air = 207.65 * ((x.P0 * x.Pt2P0 * m.pc) / (101_325 * 0.97 * 20)) * Math.sqrt(Tt4 / hi) * ((1 + m.alpha) / 1.5);
      return { F: (air * c.F) / 9.80665, S: c.S / 28.325 };
    };
    const off = (got: number, want: number) => Math.abs(got - want) / want;
    it('the design point: M16, thrust and fuel, lit at 3600 °R', () => {
      const m = settleMixed(R, R, fig);
      if (typeof m === 'string') throw new Error(m);
      expect(off(m.M16, 0.386)).toBeLessThan(1e-3);
      const x = fly(0, 0, 3600 * K);
      expect(off(x.F, 25_000)).toBeLessThan(2e-3);
      expect(off(x.S, 1.683)).toBeLessThan(2e-3);
    });
    // read off the curves of Fig. 8-65
    it.each([[0.7, 0, 30_000], [1.4, 0, 37_200], [1.6, 10, 33_600], [1.8, 20, 30_000], [2, 36, 22_600], [2, 50, 11_500]])('Fig. 8-65, thrust with the afterburner at Mach %s and %s kft', (M0, kft, F) => {
      expect(off(fly(M0, kft, 3600 * K).F, F)).toBeLessThan(0.02);
    });
    it('Figs. 8-63 and 8-64: with less throttle α, πtL and M16 rise, and πf and M6 fall', () => {
      const m = settleMixed(R, { Tt2, Tt4: 4.5 * Tt2, Pt2P0: 0.97 }, fig);
      if (typeof m === 'string') throw new Error(m);
      for (const [got, want] of [[m.alpha, 0.63], [m.pt / R.ptH, 0.505], [m.M16, 0.47], [m.M6, 0.377], [m.pf / 4.16, 0.67]] as const) expect(off(got, want)).toBeLessThan(0.03);
    });
  });

  const mixed = fc.record({ M0: num(0, 1.6), h: num(0, 18_000), Tt4: num(1300, 2000), Tt7: num(2050, 2400), pif: num(1.2, 4), pic: num(6, 40) })
    .map(({ h, ...d }) => ({ ...d, mixed: true, ...at(h) }));
  const gas = fc.oneof(fc.constant(IDEAL_FIGURES), fc.oneof(fc.constant(0), num(0.01, 0.6)).map((M6): Figures => ({ ...SUBSONIC_FIGURES, M6 })));
  it('flown at its design point, lit or not, it is its design', () => fc.assert(fc.property(mixed, gas, fc.boolean(), (x, fig, lit) => {
    const d = lit ? x : { ...x, Tt7: undefined }, on = realTurbofan(d, fig);
    if (!on.ok || on.F < 1) return;
    const r = flyTurbofan(d, d, fig);
    expect(r.cycle.why).toBeNull();
    for (const [a, b] of [[r.pic, d.pic], [r.fan!.pif, d.pif], [r.fan!.alpha, on.fan!.alpha], [r.mdot, 1], [r.cycle.F, on.F], [r.cycle.S, on.S], [r.cycle.T[6], on.T[6]], [r.cycle.etaT, on.etaT]] as const) {
      expect(Math.abs(a! - b!), `${a} vs ${b}`).toBeLessThanOrEqual(1e-6 * Math.max(1, Math.abs(b!)));
    }
  }), RUNS));
  it('both shafts balance, the limits hold, and the core does not notice the afterburner', () => fc.assert(fc.property(mixed, flight, num(0.5, 1), gas, (d, x, k, fig) => {
    const on = realTurbofan({ ...d, Tt7: undefined }, fig);
    if (!on.ok) return;
    const dry = flyTurbofan(d, { ...x, Tt4: k * d.Tt4 }, fig), wet = flyTurbofan(d, { ...x, Tt4: k * d.Tt4, Tt7: d.Tt7 }, fig);
    expect([wet.pic, wet.mdot, wet.Tt4, wet.limit, wet.fan]).toEqual([dry.pic, dry.mdot, dry.Tt4, dry.limit, dry.fan]);
    if (!dry.cycle.ok) return;
    const work = (c: typeof on, alpha: number, Tt4: number) => ((c.T[2]! / Tt4) * (c.tc - 1 + alpha * (c.fan!.tf - 1))) / (1 - c.tt);
    expect(near(work(dry.cycle, dry.fan!.alpha, dry.Tt4), work(on, on.fan!.alpha, d.Tt4), 1e-6)).toBe(true);
    expect(dry.pic).toBeLessThanOrEqual(1.2 * d.pic * (1 + 1e-6));
    // with the nozzle near closing, the flame's pressure loss outweighs its heat
    if (wet.cycle.ok && dry.cycle.real!.pt9p9 > 1.3) expect(wet.cycle.F).toBeGreaterThan(dry.cycle.F);
  }), RUNS));
  it('more throttle, more πc, πf and thrust', () => fc.assert(fc.property(mixed, flight, num(0.6, 0.97), gas, (x, y, k, fig) => {
    const d = { ...x, Tt7: undefined }, a = flyTurbofan(d, { ...y, Tt4: k * d.Tt4 }, fig, FREE), b = flyTurbofan(d, { ...y, Tt4: (k + 0.03) * d.Tt4 }, fig, FREE);
    if (!a.cycle.ok || !b.cycle.ok) return;
    expect(b.pic).toBeGreaterThan(a.pic);
    expect(b.fan!.pif).toBeGreaterThan(a.fan!.pif);
    expect(b.mdot * b.cycle.F).toBeGreaterThan(a.mdot * a.cycle.F);
  }), RUNS));
  it('built fast with almost no bypass and flown slowly, the core shuts the bypass out', () => {
    const d = { M0: 1.6, ...at(11_000), Tt4: 1350, pic: 19.7, pif: 3, mixed: true };
    expect(realTurbofan(d, SUBSONIC_FIGURES).fan!.alpha).toBeLessThan(0.2);
    expect(flyTurbofan(d, { M0: 0.5, ...at(11_000), Tt4: 1350 }, SUBSONIC_FIGURES, FREE).cycle.why).toBe('no-bypass');
  });
  it('with the throttle nearly closed at rest it cannot keep turning', () => {
    const d = { M0: 0, ...at(0), Tt4: 1670, pic: 24, pif: 3, mixed: true };
    expect(flyTurbofan(d, { ...d, Tt4: 500 }, SUBSONIC_FIGURES).cycle.why).toBe('below-idle');
  });
});

describe('O8. the turboprop', () => {
  describe('Example 8-11, 140 000 N at sea level and Mach 0.1', () => {
    const tc = 1 + (30 ** (1 / 3.5) - 1) / 0.845, e = (tau: number, pi: number) => (Math.log(tau) * (1.3 / 0.3)) / Math.log(pi);
    const fig: Figures = {
      ...SUBSONIC_FIGURES, pid: 0.98, pib: 0.94, pin: 0.98, etab: 0.995, etam: 0.99, etg: 0.99, p0p9: 1,
      gc: { gamma: 1.4, cp: 1004 }, gt: { gamma: 1.3, cp: 1235 }, ec: Math.log(30) / 3.5 / Math.log(tc), et: e(0.7336, 0.2212), etL: e(0.7497, 0.2537),
    };
    const d = { M0: 0.1, T0: 288.2, P0: 101_300, Tt4: 1670, pic: 30, tt: 0.55, etaProp: 0.812 };
    const fly = (M0: number, km: number, Tt4 = 1670) => { const r = flyTurboprop(d, { M0, ...at(km * 1000), Tt4 }, fig, { Tt4: 1670, pic: 30 }); return { F: 14.55 * r.mdot * r.cycle.F, S: r.cycle.S, air: 14.45 * r.mc2 }; };
    const off = (got: number, want: number) => Math.abs(got - want) / want;
    it('the design point', () => {
      expect(off(fly(0.1, 0).F, 140_000)).toBeLessThan(0.02);
      expect(off(fly(0.1, 0).S, 3.105)).toBeLessThan(0.02);
    });
    // read off the ends of the curves of Fig. 8-75a, and Fig. 8-72 at altitude
    it.each([[0.2, 0, 72_500], [0.3, 0, 50_500], [0.4, 0, 40_000], [0.5, 0, 33_500], [0.6, 0, 29_500], [0.1, 3, 97_000], [0.1, 6, 64_000], [0.1, 9, 41_500]])('full thrust at Mach %s and %s km', (M0, km, F) => {
      expect(off(fly(M0, km).F, F)).toBeLessThan(0.03);
    });
    it.each([[0.4, 13.85], [0.6, 12.95], [0.8, 11.9]])('Fig. 8-74b, corrected air flow at sea level and Mach %s', (M0, air) => { expect(off(fly(M0, 0).air, air)).toBeLessThan(0.01); });
    it('S is lowest at full throttle', () => { for (const T of [1000, 1200, 1400]) expect(fly(0.2, 0, T).S).toBeGreaterThan(fly(0.2, 0, T + 200).S); });
  });

  const prop = fc.record({ M0: num(0.1, 0.9), h: num(0, 14_000), Tt4: num(1200, 1800), pic: num(2, 30), tt: num(0.3, 0.95), etaProp: num(0.6, 0.93) })
    .map(({ h, ...d }) => ({ ...d, ...at(h) }));
  const slow = fc.record({ M0: num(0.1, 0.9), h: num(0, 14_000) }).map(({ M0, h }) => ({ M0, ...at(h) }));
  const gas = fc.constantFrom(IDEAL_FIGURES, SUBSONIC_FIGURES);
  it('flown at its design point it is its design', () => fc.assert(fc.property(prop, gas, (d, fig) => {
    const on = realTurboprop(d, fig);
    if (!on.ok || on.F < 1) return;
    const r = flyTurboprop(d, d, fig);
    expect(r.cycle.why).toBeNull();
    for (const [a, b] of [[r.pic, d.pic], [r.prop!.tt, d.tt], [r.prop!.etaProp, d.etaProp], [r.mdot, 1], [r.cycle.F, on.F], [r.cycle.S, on.S], [r.cycle.prop!.power, on.prop!.power]] as const) {
      expect(Math.abs(a - b), `${a} vs ${b}`).toBeLessThanOrEqual(1e-6 * Math.max(1, Math.abs(b)));
    }
  }), RUNS));
  it('the gas generator balances, the power turbine sits between two throats, and πc keeps its limit', () => fc.assert(fc.property(prop, slow, num(0.5, 1), gas, (d, x, k, fig) => {
    const on = realTurboprop(d, fig);
    if (!on.ok) return;
    const r = flyTurboprop(d, { ...x, Tt4: k * d.Tt4 }, fig);
    if (!r.cycle.ok) return;
    expect(near(((r.cycle.tc - 1) * r.cycle.T[2]!) / r.Tt4, ((on.tc - 1) * on.T[2]!) / d.Tt4, 1e-9)).toBe(true);
    expect(near(r.cycle.prop!.ttH, on.prop!.ttH, 1e-12)).toBe(true);
    const D = flyTurboprop(d, d, fig);
    if (D.choked && r.choked) expect(near(r.prop!.tt, d.tt, 1e-6)).toBe(true);
    expect(r.pic).toBeLessThanOrEqual(1.2 * d.pic * (1 + 1e-9));
  }), RUNS));
  it('more throttle, more πc, power and thrust', () => fc.assert(fc.property(prop, slow, num(0.6, 0.97), gas, (d, x, k, fig) => {
    const a = flyTurboprop(d, { ...x, Tt4: k * d.Tt4 }, fig, FREE), b = flyTurboprop(d, { ...x, Tt4: (k + 0.03) * d.Tt4 }, fig, FREE);
    if (!a.cycle.ok || !b.cycle.ok) return;
    expect(b.pic).toBeGreaterThan(a.pic);
    expect(b.mdot * b.cycle.prop!.power).toBeGreaterThan(a.mdot * a.cycle.prop!.power);
    expect(b.mdot * b.cycle.F).toBeGreaterThan(a.mdot * a.cycle.F);
  }), RUNS));
  it('the propeller loses efficiency past Mach 0.7, from the value chosen at the design speed', () => {
    const d = { M0: 0.6, ...at(6000), Tt4: 1500, pic: 15, tt: 0.6, etaProp: 0.83 };
    expect(flyTurboprop(d, { ...d, M0: 0.7 }, SUBSONIC_FIGURES).prop!.etaProp).toBeCloseTo(0.83, 9);
    expect(flyTurboprop(d, { ...d, M0: 0.85 }, SUBSONIC_FIGURES).prop!.etaProp).toBeCloseTo(0.83 * 0.95, 9);
  });
});
