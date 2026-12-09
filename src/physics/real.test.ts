/**
 * Real cycles (Mattingly 1996, ch. 7):
 * R1 = Example 7-1, the book's step-by-step real turbojet (numbers only);
 * R2 = the ideal limit: perfect components give the ideal cycle exactly;
 * R3 = losses only cost: a worse component never helps;
 * R4 = Example 7-6, the book's step-by-step real turbofan with separate exhausts (numbers only);
 * R5 = turbofan losses and the mixed-exhaust work balance.
 */
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  IDEAL_FIGURES, TYPICAL_FIGURES, optimumTt, ramjet, ramRecovery, realOptimumTt, realRamjet, realTurbofan, realTurbojet, realTurboprop, turbofan, turbojet, turboprop,
  type CycleResult, type Figures,
} from './index';

const near = (a: number, b: number, r = 1e-9, abs = 1e-9) => Math.abs(a - b) <= Math.max(abs, r * Math.abs(b));

const M0 = fc.double({ min: 0, max: 3, noNaN: true });
const M0r = fc.double({ min: 0, max: 5, noNaN: true });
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
  if (b.fan) {
    expect(near(a.fan!.alpha, b.fan.alpha, 1e-7, 1e-9), 'α').toBe(true);
    // V19 is a square root: near πf = 1 it is the root of rounding noise, so millimetres per second of slack
    expect(near(a.fan!.V19, b.fan.V19, 1e-7, 1e-3), 'V19').toBe(true);
    if (b.fan.share !== null) expect(near(a.fan!.share!, b.fan.share, 1e-7, 1e-7), 'share').toBe(true);
  }
  if (b.prop) for (const k of ['Cprop', 'Ccore', 'share', 'power', 'ttH', 'ttL'] as const) expect(near(a.prop![k], b.prop[k], 1e-7, 1e-7), k).toBe(true);
  a.ts.forEach(([st, s, T], i) => {
    const [st2, s2, T2] = b.ts[i]!;
    expect(st).toBe(st2);
    expect(near(s, s2, 1e-7, 1e-6), `s${st}`).toBe(true);
    expect(near(T, T2, 1e-7), `T–s T${st}`).toBe(true);
  });
}

describe('R2. perfect components give the ideal cycle', () => {
  // πc, πf ≥ 1.05: at 1 and at rest both cycles sit exactly on the no-cycle boundary, and which side they
  // land on is rounding noise (the exact πc = 1 is checked on its own)
  const pic5 = fc.double({ min: 1.05, max: 40, noNaN: true }), pif5 = fc.double({ min: 1.05, max: 4, noNaN: true });
  it('πc = 1 at rest: no compression in either cycle', () => {
    for (const r of [realTurbojet({ M0: 0, T0: 216.65, Tt4: 1600, pic: 1 }, IDEAL_FIGURES), turbojet({ M0: 0, T0: 216.65, Tt4: 1600, pic: 1 })]) expect(r.why).toBe('at-rest');
  });
  it('turbojet', () => fc.assert(fc.property(M0, T0, Tt4, pic5, (M, T, t4, p) => {
    same(realTurbojet({ M0: M, T0: T, Tt4: t4, pic: p }, IDEAL_FIGURES), turbojet({ M0: M, T0: T, Tt4: t4, pic: p }));
  }), RUNS));
  it('turbojet with the afterburner lit', () => fc.assert(fc.property(M0, T0, Tt4, pic5, Tt7, (M, T, t4, p, t7) => {
    same(realTurbojet({ M0: M, T0: T, Tt4: t4, pic: p, Tt7: t7 }, IDEAL_FIGURES), turbojet({ M0: M, T0: T, Tt4: t4, pic: p, Tt7: t7 }));
  }), RUNS));
  it('ramjet', () => fc.assert(fc.property(M0r, T0, Tt4, (M, T, t4) => {
    same(realRamjet({ M0: M, T0: T, Tt4: t4 }, IDEAL_FIGURES), ramjet({ M0: M, T0: T, Tt4: t4 }));
  }), RUNS));
  const pif = fc.double({ min: 1, max: 4, noNaN: true }), alpha = fc.double({ min: 0, max: 12, noNaN: true });
  it('turbofan, separate exhausts', () => fc.assert(fc.property(M0, T0, Tt4, pic5, pif, alpha, (M, T, t4, c, p, a) => {
    const i = { M0: M, T0: T, Tt4: t4, pic: c, pif: p, alpha: a };
    same(realTurbofan(i, IDEAL_FIGURES), turbofan(i));
  }), RUNS));
  it('turbofan, mixed exhausts, afterburner off and on', () => fc.assert(fc.property(M0, T0, Tt4, pic5, pif5, fc.option(Tt7), (M, T, t4, c, p, t7) => {
    const i = { M0: M, T0: T, Tt4: t4, pic: c, pif: p, mixed: true, Tt7: t7 ?? undefined };
    same(realTurbofan(i, IDEAL_FIGURES), turbofan(i));
  }), RUNS));
  const tt = fc.double({ min: 0.2, max: 0.99, noNaN: true }), eta = fc.double({ min: 0.6, max: 0.95, noNaN: true });
  const M0p = fc.double({ min: 0.05, max: 0.9, noNaN: true });
  it('turboprop', () => fc.assert(fc.property(M0p, T0, Tt4, pic5, tt, eta, (M, T, t4, c, x, e) => {
    const i = { M0: M, T0: T, Tt4: t4, pic: c, tt: x, etaProp: e };
    same(realTurboprop(i, IDEAL_FIGURES), turboprop(i));
  }), RUNS));
  it('turboprop: the optimum turbine expansion is the ideal τt*', () => fc.assert(fc.property(M0p, T0, Tt4, pic5, eta, (M, T, t4, c, e) => {
    const r = turboprop({ M0: M, T0: T, Tt4: t4, pic: c, etaProp: e });
    expect(near(realOptimumTt({ M0: M, T0: T, Tt4: t4, pic: c, etaProp: e }, IDEAL_FIGURES), optimumTt(M, r.tr, r.tl, r.tc, e), 1e-9)).toBe(true);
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

describe('R4. Example 7-6, real turbofan with separate exhausts', () => {
  // the book works in English units: convert its inputs, and compare dimensionless results or converted ones
  const BTU_LBM_R = 4186.8, R = 1 / 1.8;
  const fig: Figures = {
    ...TYPICAL_FIGURES,
    pid: 0.99, pib: 0.96, pin: 0.99, pifn: 0.99, ec: 0.9, ef: 0.89, et: 0.89, etab: 0.99, etam: 0.99, p0p9: 0.9,
    gc: { gamma: 1.4, cp: 0.24 * BTU_LBM_R }, gt: { gamma: 1.33, cp: 0.276 * BTU_LBM_R },
  };
  const r = realTurbofan({ M0: 0.8, T0: 390 * R, Tt4: 3000 * R, pic: 36, pif: 1.7, alpha: 8 }, fig);
  const LBF_PER_LBM_S = 9.80665; // lbf/(lbm/s) → N·s/kg
  const S_IMP = (1e6 * 0.45359237) / (3600 * 4.4482216152605); // (lbm/h)/lbf → mg/(N·s)
  // the book rounds each step (and its hPR differs from ours by 0.004 %); 0.3 % covers it
  it.each([
    ['F/ṁ0', r.F / LBF_PER_LBM_S, 18.02],
    ['S', r.S / S_IMP, 0.6366],
    ['f', r.f, 0.02868],
    ['τt', r.tt, 0.54866],
    ['ηt', r.real!.etaTurb!, 0.92],
    ['ηc', r.real!.etaC!, 0.842],
    ['ηf', r.real!.etaF!, 0.882],
    ['Pt9/P9', r.real!.pt9p9, 3.066],
    ['V9/a0', r.V9 / r.a0, 2.427],
    ['Pt19/P19', r.real!.pt19p19!, 2.286],
    ['V19/a0', r.fan!.V19 / r.a0, 1.186],
    ['fan share of thrust', r.fan!.share!, 3.59684 / (1.79324 + 3.59684)],
    ['ηP', r.etaP, 0.7465],
    ['ηT', r.etaT, 0.4098],
    ['η0', r.eta0, 0.306],
  ])('%s', (_k, got, want) => expect(Math.abs(got - want) / want).toBeLessThan(3e-3));
});

describe('R5. turbofan losses', () => {
  const design = fc.record({ M0: fc.double({ min: 0, max: 1.5, noNaN: true }), T0, Tt4, pic: fc.double({ min: 5, max: 40, noNaN: true }),
    pif: fc.double({ min: 1.2, max: 3, noNaN: true }), alpha: fc.double({ min: 0, max: 10, noNaN: true }) });
  const worse = fc.double({ min: 0.6, max: 0.999, noNaN: true });
  it('typical losses cost fuel against the ideal cycle, both exhausts', () => fc.assert(fc.property(design, fc.boolean(), (i, mixed) => {
    const r = realTurbofan({ ...i, mixed }, TYPICAL_FIGURES), id = turbofan({ ...i, mixed });
    if (r.ok && id.ok) expect(r.S).toBeGreaterThan(id.S);
  }), RUNS));
  for (const k of ['ef', 'pifn'] as const) {
    it(`a lower ${k} never raises F/ṁ0 (separate exhausts)`, () => fc.assert(fc.property(design, worse, (i, x) => {
      const base = realTurbofan(i, TYPICAL_FIGURES), low = realTurbofan(i, { ...TYPICAL_FIGURES, [k]: TYPICAL_FIGURES[k] * x });
      if (base.ok && low.ok) expect(low.F).toBeLessThanOrEqual(base.F * (1 + 1e-12));
    }), RUNS));
  }
  it('a lower πM never raises F/ṁ0 (mixed exhausts)', () => fc.assert(fc.property(design, worse, (i, x) => {
    const base = realTurbofan({ ...i, mixed: true }, TYPICAL_FIGURES), low = realTurbofan({ ...i, mixed: true }, { ...TYPICAL_FIGURES, piM: TYPICAL_FIGURES.piM * x });
    if (base.ok && low.ok) expect(low.F).toBeLessThanOrEqual(base.F * (1 + 1e-12));
  }), RUNS));
  it('mixed exhausts: the bypass ratio from the mixer pressures closes the turbine work balance (Eq. 7-44)', () => fc.assert(fc.property(design, (i) => {
    const r = realTurbofan({ ...i, mixed: true }, TYPICAL_FIGURES);
    if (!r.ok) return;
    const { gc, gt, etam } = TYPICAL_FIGURES, T = r.T;
    // r.f is per kilogram of core air; without the afterburner it is the main burner's f
    const lhs = gc.cp * (T[3]! - T[2]!) + r.fan!.alpha * gc.cp * (T[13]! - T[2]!);
    const rhs = etam * (1 + r.f) * gt.cp * (T[4]! - T[5]!);
    expect(near(lhs, rhs, 1e-9)).toBe(true);
  }), RUNS));
});

// Example 7-12 (Mattingly 1996, p. 441–443) gives its results as graphs; the text reads two of them off:
// minimum fuel consumption near πc = 30, where the optimum turbine temperature ratio is τt* = 0.45
describe('R6. Example 7-12, real turboprop', () => {
  const g = { gamma: 1.35, cp: 1108 };
  const fig: Figures = {
    ...TYPICAL_FIGURES, pid: 0.98, ramRecovery: true, ec: 0.9, et: 0.89, etL: 0.91, pib: 0.96, pin: 0.99, etab: 0.99, etam: 0.99, etg: 0.99,
    gc: { gamma: 1.4, cp: 1004 }, gt: g, gAB: g, fuelMass: true, p0p9: 1,
  };
  const at = (pic: number) => {
    const i = { M0: 0.8, T0: 240, Tt4: 1370, pic, etaProp: 0.83 };
    const tt = realOptimumTt(i, fig);
    return { tt, r: realTurboprop({ ...i, tt }, fig) };
  };
  it('τt* = 0.45 at πc = 30', () => expect(at(30).tt).toBeCloseTo(0.45, 3));
  it('fuel consumption at the optimum τt* is lowest near πc = 30', () => {
    const S = Array.from({ length: 36 }, (_, k) => at(5 + k).r.S);
    const best = 5 + S.indexOf(Math.min(...S));
    expect(best).toBeGreaterThanOrEqual(28);
    expect(best).toBeLessThanOrEqual(35);
    expect(at(30).r.S / Math.min(...S) - 1).toBeLessThan(1e-3); // the curve is flat there
  });
});

describe('R7. turboprop losses', () => {
  const design = fc.record({
    M0: fc.double({ min: 0.2, max: 0.9, noNaN: true }), T0, Tt4, pic: fc.double({ min: 5, max: 40, noNaN: true }),
    tt: fc.double({ min: 0.3, max: 0.9, noNaN: true }), etaProp: fc.double({ min: 0.7, max: 0.9, noNaN: true }),
  });
  const worse = fc.double({ min: 0.6, max: 0.999, noNaN: true });
  it('the optimum τt from Eq. 7-114t gives the most thrust', () => fc.assert(fc.property(design, (i) => {
    const best = realOptimumTt(i, TYPICAL_FIGURES), r = realTurboprop({ ...i, tt: best }, TYPICAL_FIGURES);
    if (!r.ok) return;
    for (const k of [0.99, 1.01]) {
      const o = realTurboprop({ ...i, tt: best * k }, TYPICAL_FIGURES);
      if (o.ok) expect(r.F).toBeGreaterThan(o.F);
    }
  }), RUNS));
  // at one τt the two cycles are not the same design: the hot gas expands differently, and at a high τt and low M0
  // the real S can come out a hair under the ideal one. Each at its own best τt, the losses always cost fuel.
  it('typical losses cost fuel against the ideal cycle, each at its best τt', () => fc.assert(fc.property(design, (i) => {
    const ri = turboprop({ ...i, tt: 0.5 });
    const id = turboprop({ ...i, tt: optimumTt(i.M0, ri.tr, ri.tl, ri.tc, i.etaProp) });
    const r = realTurboprop({ ...i, tt: realOptimumTt(i, TYPICAL_FIGURES) }, TYPICAL_FIGURES);
    if (r.ok && id.ok) expect(r.S).toBeGreaterThan(id.S);
  }), RUNS));
  for (const k of ['etL', 'etg', 'etam', 'ec', 'et'] as const) {
    it(`a lower ${k} never raises F/ṁ0`, () => fc.assert(fc.property(design, worse, (i, x) => {
      const base = realTurboprop(i, TYPICAL_FIGURES), low = realTurboprop(i, { ...TYPICAL_FIGURES, [k]: TYPICAL_FIGURES[k] * x });
      if (base.ok && low.ok) expect(low.F).toBeLessThanOrEqual(base.F * (1 + 1e-12));
    }), RUNS));
  }
  it('the turbines balance: the gas generator pays the compressor, the propeller gets the power turbine work through the gearbox', () =>
    fc.assert(fc.property(design, (i) => {
      const r = realTurboprop(i, TYPICAL_FIGURES);
      if (!r.ok) return;
      const { gc, gt, etam, etg } = TYPICAL_FIGURES, T = r.T, Tt45 = T[4]! * r.prop!.ttH;
      expect(near(gc.cp * (T[3]! - T[2]!), etam * (1 + r.f) * gt.cp * (T[4]! - Tt45), 1e-9)).toBe(true);
      expect(near(r.prop!.power * 1000, etg * etam * (1 + r.f) * gt.cp * (Tt45 - T[5]!), 1e-9)).toBe(true);
    }), RUNS));
  it('η0 = F·V0/(f·hPR) = ηT·ηP', () => fc.assert(fc.property(design, (i) => {
    const r = realTurboprop(i, TYPICAL_FIGURES);
    if (r.ok) expect(near(r.eta0, (r.F * r.V0) / (r.f * 42.8e6), 1e-9)).toBe(true);
  }), RUNS));
});
