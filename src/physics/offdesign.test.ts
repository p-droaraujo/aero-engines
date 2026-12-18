/**
 * Off-design: a fixed engine away from its design point (Mattingly 1996, ch. 8):
 * O1 = Example 8-3, the book's step-by-step turbojet (numbers only);
 * O2 = flown at its design point, an engine is its design;
 * O3 = matching: flow continuity, the shaft balance, and how the throttle and the altitude act;
 * O4 = limits;
 * O5 = the afterburner: Example 8-7's reference point, and a core that does not notice it.
 */
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { flyTurbojet, IDEAL_FIGURES, isa, realTurbojet, TYPICAL_FIGURES, type Figures } from './index';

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
