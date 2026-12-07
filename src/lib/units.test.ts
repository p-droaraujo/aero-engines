/** Units: the display converts, SI is untouched, and every value goes there and back exactly. */
import { afterEach, describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { back, cv, factorOf, fq, QUANTITIES, quantityOfUnit, unitOf, units, type Quantity } from './units';

afterEach(() => { units.sys = 'si'; });

describe('units', () => {
  it('SI shows the app values as they are', () => {
    units.sys = 'si';
    for (const q of QUANTITIES) if (q !== 'F') expect(cv(q, 123.4)).toBe(123.4);
    expect(cv('F', 34_900)).toBeCloseTo(34.9); // thrust shows in kN
  });

  it('imperial → SI → imperial round-trips every quantity', () =>
    fc.assert(fc.property(fc.constantFrom(...QUANTITIES), fc.double({ min: 1e-6, max: 1e7, noNaN: true }), (q: Quantity, x: number) => {
      units.sys = 'imp';
      expect(back(q, cv(q, x))).toBeCloseTo(x, 6);
    })));

  it('known values', () => {
    units.sys = 'imp';
    expect(cv('T', 300)).toBeCloseTo(540); // K → °R
    expect(cv('h', 11)).toBeCloseTo(36.089, 3); // km → kft
    expect(cv('V', 100)).toBeCloseTo(328.084, 3); // m/s → ft/s
    expect(cv('Fs', 1000)).toBeCloseTo(101.972, 3); // N·s/kg → lbf·s/lbm (÷ g0)
    expect(cv('S', 30)).toBeCloseTo(1.0591, 4); // mg/(N·s) → lbm/(lbf·h)
    expect(cv('F', 4448.2216152605)).toBeCloseTo(1000); // N → lbf
    expect(cv('mdot', 1)).toBeCloseTo(2.20462, 5); // kg/s → lbm/s
    expect(cv('s', 4186.8)).toBeCloseTo(1, 4); // J/(kg·K) → BTU/(lbm·°R)
    expect(cv('q', 2.326)).toBeCloseTo(1, 3); // kJ/kg → BTU/lbm
    expect(cv('P', 0.745699872 / 0.45359237)).toBeCloseTo(1); // kW/(kg/s) → hp/(lbm/s)
  });

  it('every factor is positive and the SI one is 1 (kN aside)', () => {
    for (const q of QUANTITIES) {
      expect(factorOf(q, 'imp')).toBeGreaterThan(0);
      expect(factorOf(q, 'si')).toBe(q === 'F' ? 1e-3 : 1);
    }
  });

  it('formats with the shown unit', () => {
    units.sys = 'si';
    expect(fq('T', 1670)).toMatch(/^1,670 K$/);
    units.sys = 'imp';
    expect(fq('T', 1670)).toMatch(/^3,006 °R$/);
    expect(unitOf('S')).toBe('lbm/(lbf·h)');
  });

  it('controls in K, km and kg/s convert; others do not', () => {
    expect(quantityOfUnit('K')).toBe('T');
    expect(quantityOfUnit('km')).toBe('h');
    expect(quantityOfUnit('kg/s')).toBe('mdot');
    expect(quantityOfUnit(undefined)).toBeNull();
    expect(quantityOfUnit('%')).toBeNull();
  });
});
