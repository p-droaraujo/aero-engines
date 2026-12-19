/** PT covers every English text, with the same glossary terms and the same number of formulas. */
import { describe, expect, it } from 'vitest';
import { englishText } from './localize';
import './reference';
import { PT } from './pt';
import type { Block } from './types';
import { en } from '../i18n/en';
import { pt } from '../i18n/pt';

const EN = englishText();
const terms = (s = '') => [...s.matchAll(/\[\[(\w+)(?::[^\]]+)?\]\]/g)].map((m) => m[1]).sort();
const display = (s = '') => (s.match(/\$\$/g) ?? []).length;
const flat = (b: Block[]) => b.flatMap((x) => (typeof x === 'string' ? [x] : 'table' in x ? [...(x.head ?? []), ...x.table.flat()] : x.list));
const same = (where: string, a = '', b = '') => {
  expect(terms(b), `${where}: terms`).toEqual(terms(a));
  expect(display(b), `${where}: display formulas`).toBe(display(a));
};

describe('Portuguese content', () => {
  it('engines: every part, control, item title and body is translated, same terms and formulas', () => {
    for (const [id, e] of Object.entries(EN.engines)) {
      const p = PT.engines[id as keyof typeof PT.engines];
      for (const [k, part] of Object.entries(e.parts)) { expect(p.parts[k], `${id}.${k}`).toBeDefined(); same(`${id}.${k}`, part.text, p.parts[k]!.text); }
      for (const [k, label] of Object.entries(e.controls)) { expect(p.controls[k as keyof typeof p.controls], `${id}.${k}`).toBeDefined(); same(`${id}.${k}`, label, p.controls[k as keyof typeof p.controls]); }
      for (const [lens, items] of Object.entries(e.items)) for (const [k, it] of Object.entries(items)) {
        const o = p.items[lens as keyof typeof p.items]?.[k];
        if (it.title || it.body || it.chip) expect(o, `${id}.${lens}.${k}`).toBeDefined();
        if (it.title) expect(o?.title, `${id}.${lens}.${k} title`).toBeTruthy();
        if (it.chip) expect(o?.chip, `${id}.${lens}.${k} chip`).toBeTruthy();
        if (it.body) same(`${id}.${lens}.${k}`, it.body, o?.body);
        if (it.real) { expect(o?.real, `${id}.${lens}.${k} real`).toBeTruthy(); same(`${id}.${lens}.${k} real`, it.real, o?.real); }
      }
    }
  });
  it('glossary, messages and sources are complete', () => {
    expect(Object.keys(PT.glossary).sort()).toEqual(Object.keys(EN.glossary).sort());
    expect(Object.keys(PT.messages).sort()).toEqual(Object.keys(EN.messages).sort());
    EN.sources.forEach((s, i) => expect(PT.sources[i]?.what.length).toBe(s.what.length));
  });
  it('Theory: same sections, same "see" links, same terms and formulas', () => {
    for (const [id, s] of Object.entries(EN.theory)) {
      const p = PT.theory[id];
      expect(p, id).toBeDefined();
      expect(p!.see?.length ?? 0, `${id} see`).toBe(s.see?.length ?? 0);
      same(id, flat(s.body).join(' '), flat(p!.body).join(' '));
    }
  });
  it('UI strings: Portuguese has every key English has', () => {
    const keys = (o: object, pre = ''): string[] => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? keys(v, `${pre}${k}.`) : [`${pre}${k}`]));
    expect(keys(pt).sort()).toEqual(keys(en).sort());
  });
});
