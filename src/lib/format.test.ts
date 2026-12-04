/** Typed numbers: what the app writes in either language reads back as the same number. */
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { readNumber } from './format';

describe('readNumber', () => {
  it('reads back any number the locale formats, with grouping', () => {
    for (const [locale, dec] of [['en-US', '.'], ['pt-BR', ',']] as const) {
      fc.assert(fc.property(fc.double({ min: -1e6, max: 1e6, noNaN: true }), fc.integer({ min: 0, max: 4 }), (v, d) => {
        const text = new Intl.NumberFormat(locale, { minimumFractionDigits: d, maximumFractionDigits: d }).format(v);
        expect(readNumber(text, dec)).toBeCloseTo(+v.toFixed(d), 6);
      }), { numRuns: 500 });
    }
  });

  it('takes a lone dot as the decimal in Portuguese, and junk as nothing', () => {
    expect(readNumber('12.5', ',')).toBe(12.5);
    expect(readNumber('1.670', ',')).toBe(1670);
    expect(readNumber('0,83', ',')).toBe(0.83);
    expect(readNumber(' 1 670 ', '.')).toBe(1670);
    for (const junk of ['', 'abc', '1..2', '--3', '.']) expect(readNumber(junk, '.')).toBeNull();
  });
});
