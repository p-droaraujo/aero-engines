/**
 * Physics tests, grouped by kind of reference:
 * A = ISA table, B = closed forms (Mattingly 1996), C = consistency (properties over many inputs),
 * D = graph points read from Mattingly Example 5-2 (±5 %), E = the afterburner (closed forms and consistency).
 */
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  CP, GAMMA, HPR, PI_EXP, R, compressorStages, drawnStages, isa, optimumPic, optimumPicAB, optimumRamjetMach, ramjet, turbojet,
} from './index';

const rel = (a: number, b: number) => Math.abs(a - b) / Math.max(1e-12, Math.abs(b));
/** relative tolerance with an absolute floor, for quantities that go to zero */
const near = (a: number, b: number, r = 1e-9, abs = 1e-9) => Math.abs(a - b) <= Math.max(abs, r * Math.abs(b));

// the slider domains of the app
const M0 = fc.double({ min: 0, max: 3, noNaN: true });
const M0r = fc.double({ min: 0, max: 5, noNaN: true }); // the ramjet slider goes to Mach 5
const pic = fc.double({ min: 1, max: 40, noNaN: true });
const Tt4 = fc.double({ min: 1200, max: 2200, noNaN: true });
const T0 = fc.double({ min: 216.65, max: 288.15, noNaN: true });
const RUNS = { numRuns: 5000 };

describe('A. ISA standard atmosphere', () => {
  it.each([
    [0, 288.15, 101_325, 1.225],
    [11_000, 216.65, 22_632.1, 0.3639],
    [20_000, 216.65, 5_474.89, 0.088],
  ])('h = %i m', (h, T, p, rho) => {
    const a = isa(h);
    expect(rel(a.T, T)).toBeLessThan(1e-6);
    expect(rel(a.p, p)).toBeLessThan(1e-3);
    expect(rel(a.rho, rho)).toBeLessThan(1e-3);
  });
  it('R is derived from γ and cp', () => expect(R).toBeCloseTo(((GAMMA - 1) / GAMMA) * CP, 12));
});

describe('B. closed forms', () => {
  it('B1 thermal efficiency equals the Brayton form with PR = πr·πc', () =>
    fc.assert(fc.property(M0, pic, Tt4, (m, p, t) => {
      const r = turbojet({ M0: m, pic: p, Tt4: t, T0: 216.65 });
      const PR = r.tr ** PI_EXP * p;
      return near(r.etaT, 1 - (1 / PR) ** (1 / PI_EXP));
    }), RUNS));
  it('B5 S = f / (F/ṁ0), in mg/(N·s)', () => {
    const r = turbojet({ M0: 2, pic: 10, Tt4: 1670, T0: 216.65 });
    expect(near(r.S, (r.f / r.F) * 1e6)).toBe(true);
  });
  it('B6 burner energy balance: cp·Tt3 + f·hPR = cp·Tt4', () =>
    fc.assert(fc.property(M0, pic, Tt4, (m, p, t) => {
      const r = turbojet({ M0: m, pic: p, Tt4: t, T0: 216.65 });
      return !r.ok || near(CP * r.T[3]! + r.f * HPR, CP * r.T[4]!, 1e-9);
    }), RUNS));
});

describe('C. consistency (properties)', () => {
  it('valid designs have F > 0, S > 0, f > 0, 0 < ηT < 1, and 0 ≤ ηP ≤ 1 (ηP = 0 only at M0 = 0)', () =>
    fc.assert(fc.property(M0, pic, Tt4, T0, (m, p, t, t0) => {
      for (const r of [turbojet({ M0: m, pic: p, Tt4: t, T0: t0 }), ramjet({ M0: m, Tt4: t, T0: t0 })]) {
        if (!r.ok) continue;
        if (!(r.F > 0 && r.S > 0 && r.f > 0)) return false;
        if (!(r.etaT > 0 && r.etaT < 1 && r.etaP >= 0 && r.etaP <= 1)) return false;
        if (m > 1e-12 && !(r.etaP > 0)) return false; // static thrust does no propulsive work (below 1e-12, 2·M0 underflows)
      }
      return true;
    }), RUNS));
  it('C1 turbojet with πc = 1 is the ramjet', () =>
    fc.assert(fc.property(M0, Tt4, T0, (m, t, t0) => {
      const a = turbojet({ M0: m, pic: 1, Tt4: t, T0: t0 }), b = ramjet({ M0: m, Tt4: t, T0: t0 });
      return a.ok === b.ok && a.why === b.why && (!a.ok || near(a.F, b.F) && near(a.S, b.S));
    }), RUNS));
  it('C2 specific thrust peaks at τc = √τλ/τr', () =>
    fc.assert(fc.property(fc.double({ min: 0, max: 2.5, noNaN: true }), fc.double({ min: 1300, max: 2000, noNaN: true }), (m, t) => {
      const base = turbojet({ M0: m, pic: 2, Tt4: t, T0: 216.65 });
      const opt = optimumPic(base.tr, base.tl);
      if (opt < 1.01 || opt > 40) return true;
      const Fo = turbojet({ M0: m, pic: opt, Tt4: t, T0: 216.65 }).F;
      return [0.9, 0.97, 1.03, 1.1].every((k) => turbojet({ M0: m, pic: Math.max(1, opt * k), Tt4: t, T0: 216.65 }).F <= Fo * (1 + 1e-12));
    }), { numRuns: 1000 }));
  it('C4 overall efficiency: F·V0/(f·hPR) = ηT·ηP (Eq. 1-17)', () =>
    fc.assert(fc.property(M0, pic, Tt4, (m, p, t) => {
      const r = turbojet({ M0: m, pic: p, Tt4: t, T0: 216.65 });
      // absolute floor: near M0 → 0 the subtraction V9 − V0 loses digits
      return !r.ok || near((r.F * r.V0) / (r.f * HPR), r.eta0, 1e-7, 1e-7);
    }), RUNS));
  it('C5 ramjet with τr = τλ adds no heat and makes no thrust', () => {
    const t0 = 216.65, t = 1600, m = Math.sqrt((2 / (GAMMA - 1)) * (t / t0 - 1));
    const r = ramjet({ M0: m * (1 - 1e-9), Tt4: t, T0: t0 });
    expect(Math.abs(r.f)).toBeLessThan(1e-9);
    expect(Math.abs(r.F)).toBeLessThan(1e-3);
  });
  it('C6 turbine work = compressor work', () =>
    fc.assert(fc.property(M0, pic, Tt4, (m, p, t) => {
      const r = turbojet({ M0: m, pic: p, Tt4: t, T0: 216.65 });
      return !r.ok || near(r.T[4]! - r.T[5]!, r.T[3]! - r.T[2]!, 1e-9, 1e-6);
    }), RUNS));
  it('C7 T–s area (heat in − heat out) = net work = (V9² − V0²)/2', () =>
    fc.assert(fc.property(M0, pic, Tt4, (m, p, t) => {
      const r = turbojet({ M0: m, pic: p, Tt4: t, T0: 216.65 });
      if (!r.ok) return true;
      const T9 = r.ts.find((s) => s[0] === 9)![2];
      const area = CP * (r.T[4]! - r.T[3]!) - CP * (T9 - r.T0);
      return near(area, (r.V9 ** 2 - r.V0 ** 2) / 2, 1e-9, 1e-3);
    }), RUNS));
  it('C8 between 11 and 20 km every specific output is constant', () =>
    fc.assert(fc.property(fc.double({ min: 11_000, max: 20_000, noNaN: true }), (h) => {
      const a = turbojet({ M0: 2, pic: 10, Tt4: 1670, T0: isa(h).T }), b = turbojet({ M0: 2, pic: 10, Tt4: 1670, T0: isa(11_000).T });
      return a.F === b.F && a.S === b.S;
    }), { numRuns: 500 }));
  it('C9 status codes fire at their boundaries', () => {
    expect(turbojet({ M0: 0, pic: 40, Tt4: 600, T0: 216.65 }).why).toBe('compressor-too-hot');
    expect(ramjet({ M0: 5, Tt4: 1200, T0: 216.65 }).why).toBe('ram-too-hot');
    expect(ramjet({ M0: 0, Tt4: 1600, T0: 216.65 }).why).toBe('at-rest');
    expect(turbojet({ M0: 0, pic: 1, Tt4: 1600, T0: 216.65 }).why).toBe('at-rest');
    expect(turbojet({ M0: 0, pic: 1, Tt4: 1600, T0: 216.65 }).status).toBe('no-thrust');
    expect(turbojet({ M0: 3, pic: 40, Tt4: 1700, T0: 216.65 }).status).toBe('no-cycle');
  });
  it('ramjet: valid designs have F > 0 over its whole slider range', () =>
    fc.assert(fc.property(M0r, Tt4, T0, (m, t, t0) => { const r = ramjet({ M0: m, Tt4: t, T0: t0 }); return !r.ok || (r.F > 0 && r.S > 0); }), RUNS));
  it('C10 ramjet specific thrust peaks at τr = τλ^(1/3)', () =>
    fc.assert(fc.property(fc.double({ min: 1300, max: 2200, noNaN: true }), (t) => {
      const mo = optimumRamjetMach(t / 216.65);
      const Fo = ramjet({ M0: mo, Tt4: t, T0: 216.65 }).F;
      return [0.9, 0.98, 1.02, 1.1].every((k) => ramjet({ M0: mo * k, Tt4: t, T0: 216.65 }).F <= Fo * (1 + 1e-12));
    }), { numRuns: 1000 }));
  it('C11 at the optimum πc, F/ṁ0 matches the closed form (Eq. 5-33c/d)', () =>
    fc.assert(fc.property(fc.double({ min: 0, max: 2.5, noNaN: true }), fc.double({ min: 1300, max: 2000, noNaN: true }), (m, t) => {
      const b = turbojet({ M0: m, pic: 2, Tt4: t, T0: 216.65 });
      const opt = optimumPic(b.tr, b.tl);
      if (opt < 1 || opt > 1e6) return true;
      const r = turbojet({ M0: m, pic: opt, Tt4: t, T0: 216.65 });
      const closed = r.a0 * (Math.sqrt((2 / (GAMMA - 1)) * ((Math.sqrt(r.tl) - 1) ** 2 + r.tr - 1)) - m);
      return near(r.F, closed, 1e-9, 1e-6);
    }), { numRuns: 1000 }));
  it('C12 at the optimum, Tt3 = T9 and V9² − V0² does not depend on M0 (Eq. 5-34)', () => {
    const d = [0, 0.8, 1.6, 2.4].map((m) => {
      const b = turbojet({ M0: m, pic: 2, Tt4: 1670, T0: 216.65 });
      const r = turbojet({ M0: m, pic: optimumPic(b.tr, b.tl), Tt4: 1670, T0: 216.65 });
      expect(near(r.T[3]!, r.ts.find((s) => s[0] === 9)![2], 1e-9)).toBe(true);
      return r.V9 ** 2 - r.V0 ** 2;
    });
    for (const x of d) expect(near(x, d[0]!, 1e-9)).toBe(true);
  });
  it('stage count never falls as πc rises, and πc = 1 asks for no stage', () => {
    fc.assert(fc.property(pic, pic, (a, b) => (a <= b ? compressorStages(a) <= compressorStages(b) : true)), RUNS);
    expect(compressorStages(1)).toBe(0);
    expect(drawnStages(1)).toBe(1);
    expect(compressorStages(10)).toBe(9);
  });
});

describe('D. graph points (T0 = 216.7 K, Tt4 = 1660 K, ±5 %)', () => {
  const k = { Tt4: 1660, T0: 216.7 };
  it.each([
    [0, 40, 1165, 21],
    [0, 10, 1100, 27],
    [2, 2, 700, 40],
    [3, 30, 50, 25],
  ])('M0 = %d, πc = %d → F ≈ %d, S ≈ %d', (m, p, F, S) => {
    const r = turbojet({ M0: m, pic: p, ...k });
    expect(rel(r.F, F)).toBeLessThan(m === 3 ? 0.1 : 0.05); // the M0 = 3 point is read near the axis
    expect(rel(r.S, S)).toBeLessThan(0.05);
  });
  it('ramjet peak ≈ 630 N·s/kg near M0 ≈ 2.2', () => {
    const mo = optimumRamjetMach(1660 / 216.7);
    expect(Math.abs(mo - 2.25)).toBeLessThan(0.1);
    expect(rel(ramjet({ M0: mo, ...k }).F, 630)).toBeLessThan(0.05);
  });
});

describe('E. afterburner', () => {
  const Tt7 = fc.double({ min: 1400, max: 2600, noNaN: true });
  const wet = (m: number, p: number, t: number, t7: number) => turbojet({ M0: m, pic: p, Tt4: t, T0: 216.65, Tt7: t7 });

  it('E1 lit at Tt7 = Tt5 (plus a hair) it is the dry turbojet', () =>
    fc.assert(fc.property(M0, pic, Tt4, (m, p, t) => {
      const dry = turbojet({ M0: m, pic: p, Tt4: t, T0: 216.65 });
      if (!dry.ok) return true;
      const r = wet(m, p, t, dry.T[5]! * (1 + 1e-12));
      return r.ok && near(r.F, dry.F, 1e-9, 1e-6) && near(r.f, dry.f, 1e-9, 1e-12) && near(r.etaT, dry.etaT, 1e-6, 1e-6);
    }), RUNS));
  it('E2 total fuel: f = cp·T0·(τλAB − τr)/hPR', () =>
    fc.assert(fc.property(M0, pic, Tt4, Tt7, (m, p, t, t7) => {
      const r = wet(m, p, t, t7);
      return !r.ok || near(r.f, (CP * r.T0 * (r.tlAB! - r.tr)) / HPR, 1e-9, 1e-12);
    }), RUNS));
  it('E3 the jet leaves at T9 = Tt7/(τr·τc·τt) and V9² = 2·cp·(Tt7 − T9)', () =>
    fc.assert(fc.property(M0, pic, Tt4, Tt7, (m, p, t, t7) => {
      const r = wet(m, p, t, t7);
      if (!r.ok) return true;
      const T9 = r.ts.at(-1)![2];
      return near(T9, t7 / (r.tr * r.tc * r.tt), 1e-9) && near(r.V9 ** 2, 2 * CP * (t7 - T9), 1e-9, 1e-3);
    }), RUNS));
  it('E4 lighting it raises thrust and fuel consumption, and lowers thermal efficiency', () =>
    fc.assert(fc.property(M0, pic, Tt4, Tt7, (m, p, t, t7) => {
      const dry = turbojet({ M0: m, pic: p, Tt4: t, T0: 216.65 });
      const r = wet(m, p, t, t7);
      return !r.ok || !dry.ok || (r.F > dry.F && r.S > dry.S && r.etaT < dry.etaT + 1e-12);
    }), RUNS));
  it('E5 overall efficiency still factors: F·V0/(f·hPR) = ηT·ηP', () =>
    fc.assert(fc.property(M0, pic, Tt4, Tt7, (m, p, t, t7) => {
      const r = wet(m, p, t, t7);
      return !r.ok || near((r.F * r.V0) / (r.f * HPR), r.eta0, 1e-7, 1e-7);
    }), RUNS));
  it('E6 T–s area = net work, with two heatings', () =>
    fc.assert(fc.property(M0, pic, Tt4, Tt7, (m, p, t, t7) => {
      const r = wet(m, p, t, t7);
      if (!r.ok) return true;
      const T9 = r.ts.at(-1)![2];
      const area = CP * (r.T[4]! - r.T[3]! + t7 - r.T[5]!) - CP * (T9 - r.T0);
      return near(area, (r.V9 ** 2 - r.V0 ** 2) / 2, 1e-9, 1e-3);
    }), RUNS));
  it('E7 specific thrust peaks at τc = (τλ/τr + 1)/2', () => {
    for (const [m, t, t7] of [[0.5, 1600, 2200], [2, 1670, 2200], [1, 1400, 1900]] as const) {
      const T0 = 216.65, tr = 1 + 0.2 * m * m, best = optimumPicAB(tr, t / T0);
      const F = (p: number) => turbojet({ M0: m, pic: p, Tt4: t, T0, Tt7: t7 }).F;
      for (const k of [0.97, 1.03]) expect(F(best)).toBeGreaterThan(F(best * k));
    }
  });
  it('E8 Tt7 at or below Tt5 is "afterburner-cold"', () => {
    const dry = turbojet({ M0: 2, pic: 10, Tt4: 1670, T0: 216.65 });
    expect(wet(2, 10, 1670, dry.T[5]!).why).toBe('afterburner-cold');
    expect(wet(2, 10, 1670, dry.T[5]! - 100).status).toBe('no-cycle');
  });
});
