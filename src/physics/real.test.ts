/**
 * Real cycles (Mattingly 1996, ch. 7):
 * R1 = Example 7-1, the book's step-by-step real turbojet (numbers only);
 * R2 = the ideal limit: perfect components give the ideal cycle exactly;
 * R3 = losses only cost: a worse component never helps.
 */
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { HPR } from './gas';
import { IDEAL_FIGURES, TYPICAL_FIGURES, ramjet, ramRecovery, realRamjet, realTurbojet, turbojet, type CycleResult, type Figures } from './index';

const near = (a: number, b: number, r = 1e-9, abs = 1e-9) => Math.abs(a - b) <= Math.max(abs, r * Math.abs(b));

const M0 = fc.double({ min: 0, max: 3, noNaN: true });
const M0r = fc.double({ min: 0, max: 5, noNaN: true });
const pic = fc.double({ min: 1, max: 40, noNaN: true });
const Tt4 = fc.double({ min: 1200, max: 2200, noNaN: true });
const Tt7 = fc.double({ min: 1500, max: 2600, noNaN: true });
const T0 = fc.double({ min: 216.65, max: 288.15, noNaN: true });
const RUNS = { numRuns: 3000 };

describe('R1. Example 7-1, real turbojet', () => {
  const fig: Figures = {
    ...TYPICAL_FIGURES,
    pid: 0.95, pib: 0.94, pin: 0.96, ec: 0.9, et: 0.9, etab: 0.98, etam: 0.99, p0p9: 0.5,
    gc: { gamma: 1.4, cp: 1004 }, gt: { gamma: 1.3, cp: 1239 },
  };
  const r = realTurbojet({ M0: 2, T0: 216.7, Tt4: 1800, pic: 10 }, fig);
  // the book rounds each step; 0.1 % covers it
  it.each([
    ['F/ṁ0, N·s/kg', r.F, 806.9],
    ['S, mg/(N·s)', r.S, 44.21],
    ['f', r.f, 0.03567],
    ['ηT', r.etaT, 0.4192],
    ['ηP', r.etaP, 0.7439],
    ['η0', r.eta0, 0.3118],
    ['V0, m/s', r.V0, 590],
    ['τt', r.tt, 0.8155],
    ['τc', r.tc, 2.0771],
    ['πd', r.real!.pid, 0.87875],
    ['ηc', r.real!.etaC!, 0.8641],
    ['ηt', r.real!.etaTurb!, 0.9099],
    ['Pt9/P9', r.real!.pt9p9, 11.621],
    ['M9', r.real!.M9, 2.253],
    ['V9/a0', r.V9 / r.a0, 4.25],
  ])('%s', (_k, got, want) => expect(Math.abs(got - want) / want).toBeLessThan(1e-3));
  it('ram recovery at Mach 2 is 0.925', () => expect(ramRecovery(2)).toBeCloseTo(0.925, 3));
  // at Mach 2 the exponent drops out, (M0 − 1)^n = 1; Mach 3 checks it
  it('ram recovery at Mach 3 is 0.8088', () => expect(ramRecovery(3)).toBeCloseTo(0.8088, 4));
});

describe('R1. Example 7-5, afterburning turbojet (read from the book\'s graph)', () => {
  // the book's inputs in SI: T0 390 °R, Tt4 3000 °R, Tt7 3500 °R; cp in Btu/(lbm·°R) × 4186.8
  const fig: Figures = {
    ...TYPICAL_FIGURES,
    pid: 0.98, pib: 0.98, piAB: 0.98, pin: 0.98, ec: 0.89, et: 0.91, etab: 0.99, etaAB: 0.96, etam: 0.98, p0p9: 1,
    gc: { gamma: 1.4, cp: 0.24 * 4186.8 }, gt: { gamma: 1.33, cp: 0.276 * 4186.8 }, gAB: { gamma: 1.3, cp: 0.295 * 4186.8 },
  };
  const R = 5 / 9, lbf = (F: number) => F / 9.80665; // N·s/kg to lbf/(lbm/s)
  const run = (pic: number, lit: boolean) => realTurbojet({ M0: 2, T0: 390 * R, Tt4: 3000 * R, pic, Tt7: lit ? 3500 * R : undefined }, fig);
  // a graph reads to about 2 %; 4 % still catches a missing factor such as πAB or (1 + f)
  it.each([
    ['dry, πc 4', run(4, false), 78],
    ['dry, πc 14', run(14, false), 71],
    ['lit, πc 14', run(14, true), 110],
  ])('%s', (_k, r, want) => expect(Math.abs(lbf(r.F) - want) / want).toBeLessThan(0.04));
});

describe('R1. the afterburner balances', () => {
  const design = fc.record({ M0, T0, Tt4, pic: fc.double({ min: 2, max: 40, noNaN: true }), Tt7 });
  it('energy: (1 + f + fAB)·cpAB·Tt7 = (1 + f)·cpt·Tt5 + ηAB·fAB·hPR (Sec. 7-3)', () => fc.assert(fc.property(design, (i) => {
    const lit = realTurbojet(i, TYPICAL_FIGURES), dry = realTurbojet({ ...i, Tt7: undefined }, TYPICAL_FIGURES);
    if (!lit.ok) return;
    const f = dry.f, fAB = lit.f - f, { gt, gAB, etaAB } = TYPICAL_FIGURES;
    expect(near((1 + f + fAB) * gAB.cp * i.Tt7, (1 + f) * gt.cp * lit.T[5]! + etaAB * fAB * HPR, 1e-9)).toBe(true);
  }), RUNS));
  it('pressure: Pt9/P9 lit = πAB × Pt9/P9 dry, at the same Tt4', () => fc.assert(fc.property(design, (i) => {
    const lit = realTurbojet(i, TYPICAL_FIGURES), dry = realTurbojet({ ...i, Tt7: undefined }, TYPICAL_FIGURES);
    if (lit.ok && dry.ok) expect(near(lit.real!.pt9p9, TYPICAL_FIGURES.piAB * dry.real!.pt9p9, 1e-12)).toBe(true);
  }), RUNS));
});

describe('R1. the gas left below ambient pressure', () => {
  // the turbine still drives the compressor (τt > 0), but the turbine and the losses take more pressure than the inlet and compressor give
  it('Tt4 just above Tt3 at πc 20', () => {
    const tr = 1 + 0.2 * 0.8 ** 2, Tt3 = 220 * tr * 20 ** (1 / (3.5 * TYPICAL_FIGURES.ec));
    const r = realTurbojet({ M0: 0.8, T0: 220, Tt4: Tt3 + 1, pic: 20 }, TYPICAL_FIGURES);
    expect(r.tt).toBeGreaterThan(0);
    expect(r.why).toBe('nozzle-pressure');
  });
  it('pressure losses at πc near 1', () => expect(realTurbojet({ M0: 0.28, T0: 288.15, Tt4: 1600, pic: 1.04 }, TYPICAL_FIGURES).why).toBe('nozzle-pressure'));
});

/** every number a view reads, equal between two results */
function same(a: CycleResult, b: CycleResult) {
  expect(a.ok).toBe(b.ok);
  expect(a.why).toBe(b.why);
  expect(a.stations).toEqual(b.stations);
  // near πc = 1 at rest both cycles are 0/0 (F → 0): the results are rounding noise
  if (!b.ok || b.F < 1) return;
  for (const k of ['F', 'S', 'f', 'etaT', 'etaP', 'eta0', 'V9', 'tc', 'tt', 'tr', 'tl'] as const) expect(near(a[k], b[k], 1e-7, 1e-7), k).toBe(true);
  for (const st of b.stations) expect(near(a.T[st]!, b.T[st]!, 1e-9), `T${st}`).toBe(true);
  a.ts.forEach(([st, s, T], i) => {
    const [st2, s2, T2] = b.ts[i]!;
    expect(st).toBe(st2);
    expect(near(s, s2, 1e-7, 1e-6), `s${st}`).toBe(true);
    expect(near(T, T2, 1e-7), `T–s T${st}`).toBe(true);
  });
}

describe('R2. perfect components give the ideal cycle', () => {
  it('turbojet', () => fc.assert(fc.property(M0, T0, Tt4, pic, (M, T, t4, p) => {
    same(realTurbojet({ M0: M, T0: T, Tt4: t4, pic: p }, IDEAL_FIGURES), turbojet({ M0: M, T0: T, Tt4: t4, pic: p }));
  }), RUNS));
  it('turbojet with the afterburner lit', () => fc.assert(fc.property(M0, T0, Tt4, pic, Tt7, (M, T, t4, p, t7) => {
    same(realTurbojet({ M0: M, T0: T, Tt4: t4, pic: p, Tt7: t7 }, IDEAL_FIGURES), turbojet({ M0: M, T0: T, Tt4: t4, pic: p, Tt7: t7 }));
  }), RUNS));
  it('ramjet', () => fc.assert(fc.property(M0r, T0, Tt4, (M, T, t4) => {
    same(realRamjet({ M0: M, T0: T, Tt4: t4 }, IDEAL_FIGURES), ramjet({ M0: M, T0: T, Tt4: t4 }));
  }), RUNS));
});

describe('R3. a worse component never helps', () => {
  const worse = fc.double({ min: 0.6, max: 0.999, noNaN: true });
  const design = fc.record({ M0, T0, Tt4, pic: fc.double({ min: 2, max: 40, noNaN: true }) });
  // F/ṁ0 can come out near the ideal one: the hotter gas (cpt > cpc) and the fuel mass carry more energy
  // through the nozzle, which the fuel pays for; S always shows the cost
  it('typical losses cost fuel against the ideal cycle', () => fc.assert(fc.property(design, (i) => {
    const r = realTurbojet(i, TYPICAL_FIGURES), id = turbojet(i);
    if (r.ok && id.ok) expect(r.S).toBeGreaterThan(id.S);
  }), RUNS));
  for (const k of ['ec', 'et', 'pib', 'pin', 'pid', 'etam'] as const) {
    it(`a lower ${k} never raises F/ṁ0`, () => fc.assert(fc.property(design, worse, (i, x) => {
      const base = realTurbojet(i, TYPICAL_FIGURES), low = realTurbojet(i, { ...TYPICAL_FIGURES, [k]: TYPICAL_FIGURES[k] * x });
      if (base.ok && low.ok) expect(low.F).toBeLessThanOrEqual(base.F * (1 + 1e-12));
      if (!base.ok) expect(low.ok).toBe(false);
    }), RUNS));
  }
  it('a lower ηb burns more fuel for the same Tt4', () => fc.assert(fc.property(design, worse, (i, x) => {
    const base = realTurbojet(i, TYPICAL_FIGURES), low = realTurbojet(i, { ...TYPICAL_FIGURES, etab: TYPICAL_FIGURES.etab * x });
    if (base.ok && low.ok) { expect(low.f).toBeGreaterThan(base.f); expect(low.S).toBeGreaterThan(base.S); }
  }), RUNS));
});
