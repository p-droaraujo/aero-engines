import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { fmt } from '../../lib/format';
import { stepDigits, ticks } from './axes';

describe('axis ticks', () => {
  it('stepDigits gives the decimals each round step needs', () => {
    expect([10, 2, 1, 0.5, 0.2, 0.1, 0.05, 0.01].map(stepDigits)).toEqual([0, 0, 0, 1, 1, 1, 2, 2]);
  });
  it('no two tick labels read the same', () => {
    fc.assert(fc.property(fc.double({ min: -1e4, max: 1e4, noNaN: true }), fc.double({ min: 1e-2, max: 1e4, noNaN: true }), fc.integer({ min: 3, max: 12 }), (lo, span, n) => {
      const t = ticks(lo, lo + span, n), d = stepDigits(t.length > 1 ? t[1]! - t[0]! : 1), lab = t.map((v) => fmt(v, d));
      expect(new Set(lab).size).toBe(lab.length);
    }));
  });
});
