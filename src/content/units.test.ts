/** Prose follows the unit selector: no hand-written SI value outside the quoted sources. */
import { describe, expect, it } from 'vitest';
import { englishText } from './localize';
import './reference';
import { PT } from './pt';
import { QTEXT } from '../lib/units';

/** Every string in the content, with where it is; the sources are quoted as written and stay out. */
function strings(x: unknown, at: string, out: [string, string][] = []): [string, string][] {
  if (typeof x === 'string') out.push([at, x]);
  else if (typeof x === 'function') return out;
  else if (Array.isArray(x)) x.forEach((y, i) => strings(y, `${at}[${i}]`, out));
  else if (x && typeof x === 'object') for (const [k, y] of Object.entries(x)) if (k !== 'sources') strings(y, `${at}.${k}`, out);
  return out;
}

// a number, maybe closing a formula ($ or {,}), then an SI unit the selector converts
const SI = /\d\}?\$?[\s ]*(K|km|m\/s|kN|N·s\/kg|kg\/s|kg\/h|J\/\(kg·K\)|kJ\/kg|MJ\/kg|mg\/\(N·s\))(?![\w/])/;
const values = (s: string) => [...s.matchAll(QTEXT)].map((m) => m[0]).sort();

describe('values in prose', () => {
  for (const [lang, text] of [['en', englishText()], ['pt', PT]] as const) {
    it(`${lang}: every value with a unit is written as {{Q:x}}`, () => {
      for (const [at, s] of strings(text, lang)) expect(s, at).not.toMatch(SI);
    });
  }

  it('pt quotes the same values as en', () => {
    const pt = new Map(strings(PT, '').map(([at, s]) => [at, s]));
    let n = 0;
    for (const [at, s] of strings(englishText(), '')) if (pt.has(at)) { expect(values(pt.get(at)!), at).toEqual(values(s)); n += values(s).length; }
    expect(n).toBeGreaterThan(10);
  });
});
