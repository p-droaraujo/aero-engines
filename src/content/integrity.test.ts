/** Content integrity: the compiler checks shapes, these tests check meaning. */
import { describe, expect, it } from 'vitest';
import { drawnStages, isa, type Reason } from '../physics';
import { t } from '../i18n';
import { ENGINES, ENGINE_ORDER, GLOSSARY, MESSAGES, shown, type Block, type Ctx, type Engine, type Inputs } from './index';
import { THEORY } from './reference';

const TERM = /\[\[(\w+)(?::[^\]]+)?\]\]/g;
const blockText = (b: Block): string[] => (typeof b === 'string' ? [b] : 'table' in b ? [...(b.head ?? []), ...b.table.flat()] : b.list);

/** The defaults with every option switched on, so items that only some options show are checked too. */
const allOn = (e: Engine): Inputs => ({ ...e.defaults, ...Object.fromEntries(e.controls.filter((c) => c.toggle).map((c) => [c.k, c.max])) });
const run = (e: Engine, i: Inputs, real = false) => (real ? e.real({ ...i, T0: isa(i.h * 1000).T }, e.figures) : e.cycle({ ...i, T0: isa(i.h * 1000).T }));
const ctx = (e: Engine, i: Inputs, real = false): Ctx => ({ real, again: (o) => run(e, { ...i, ...o }, real) });

function engineTexts(e: Engine): string[] {
  const out: string[] = [];
  for (const c of e.controls) out.push(c.label);
  for (const p of Object.values(e.parts)) out.push(p.text);
  for (const real of [false, true]) for (const i0 of [e.defaults, allOn(e)]) {
    const i = real ? { ...i0, ...e.realDefaults } : i0, r = run(e, i, real);
    for (const l of e.lenses) for (const it of l.items) {
      if (it.body) out.push(it.body);
      for (const [k, v] of it.kv?.(r, i, ctx(e, i, real)) ?? []) out.push(k, v);
    }
  }
  return out;
}

describe('content integrity', () => {
  const all = [...ENGINE_ORDER.flatMap((id) => engineTexts(ENGINES[id])), ...THEORY.flatMap((s) => s.body.flatMap(blockText))];

  it('every [[term]] exists in the glossary', () => {
    const missing = all.flatMap((t) => [...t.matchAll(TERM)].map((m) => m[1]!)).filter((k) => !GLOSSARY[k]);
    expect(missing).toEqual([]);
  });

  it('no text holds a control character (a LaTeX "\\frac" written with one backslash becomes a form feed)', () => {
    // eslint-disable-next-line no-control-regex
    for (const t of all) expect(/[\u0000-\u001f]/.test(t), JSON.stringify(t.slice(0, 60))).toBe(false);
  });

  it('every $…$ is balanced', () => {
    for (const t of all) expect(t.replace(/\$\$/g, '').split('$').length % 2, t).toBe(1);
  });

  it.each(ENGINE_ORDER)('%s: defaults sit inside their slider ranges and on a step', (id) => {
    const e = ENGINES[id];
    for (const c of e.controls) {
      const v = e.defaults[c.k];
      expect(v, c.k).toBeDefined();
      expect(v! >= c.min && v! <= c.max, c.k).toBe(true);
      expect(Math.abs(Math.round((v! - c.min) / c.step) * c.step + c.min - v!) < 1e-9, c.k).toBe(true);
    }
    expect(run(e, e.defaults).ok).toBe(true);
    expect(run(e, allOn(e)).ok).toBe(true);
  });

  it.each(ENGINE_ORDER)('%s: every lens opens on an item shown with options off and on', (id) => {
    const e = ENGINES[id];
    for (const i of [e.defaults, allOn(e)]) for (const l of e.lenses) expect(l.items.some((it) => shown(it, i)), l.id).toBe(true);
  });

  it.each(ENGINE_ORDER)('%s: items point at real parts, stations and controls', (id) => {
    const e = ENGINES[id];
    const r = e.cycle({ ...allOn(e), T0: 216.65 });
    for (const l of e.lenses) {
      expect(new Set(l.items.map((i) => i.id)).size).toBe(l.items.length);
      for (const it of l.items) {
        if (it.part) expect(e.parts[it.part], it.id).toBeDefined();
        else expect(it.title, it.id).toBeTruthy();
        if (it.scene.focus) expect(e.parts[it.scene.focus], it.id).toBeDefined();
        for (const h of it.scene.hide ?? []) expect(e.parts[h]).toBeDefined();
        // lit stations live on the core cycle or, for a turbofan, on the bypass stream
        for (const s of it.scene.lit ?? []) expect([...r.stations, ...(r.fan?.ts.map((p) => p[0]) ?? [])]).toContain(s);
        if (it.scene.inset === 'sweep') expect(e.controls.map((c) => c.k)).toContain(it.scene.sweep);
      }
    }
    for (const p of Object.values(e.parts)) for (const s of p.stations ?? []) expect(r.T[s], `station ${s}`).toBeDefined();
  });

  it('every physics reason has a message', () => {
    const reasons: Reason[] = ['ram-too-hot', 'compressor-too-hot', 'turbine-work', 'at-rest', 'no-thrust', 'afterburner-cold', 'mixer-pressure', 'no-shaft-power', 'exhaust-pressure', 'nozzle-pressure', 'mixer-sonic', 'below-idle', 'no-bypass', 'low-compression'];
    for (const k of reasons) expect(MESSAGES[k]).toBeTruthy();
  });

  it('every Theory "see" link opens a real item, shown with the options its query sets', () => {
    for (const s of THEORY) for (const [route] of s.see ?? []) {
      const [path = '', query = ''] = route.split('?');
      const [eng, lens, item] = path.split('/');
      const e = ENGINES[eng as keyof typeof ENGINES];
      expect(e, route).toBeDefined();
      const it = e.lenses.find((l) => l.id === lens)?.items.find((i) => i.id === item);
      expect(it, route).toBeDefined();
      const inputs = { ...e.defaults, ...Object.fromEntries([...new URLSearchParams(query)].map(([k, v]) => [k, Number(v)])) } as Inputs;
      expect(shown(it!, inputs, new URLSearchParams(query).has('fly')), route).toBe(true);
    }
  });

  it('the compressor item counts the stages the 3D model draws, also with no compression', () => {
    for (const id of ['turbojet', 'turbofan'] as const) {
      const e = ENGINES[id], comp = e.lenses.flatMap((l) => l.items).find((it) => it.id === 'comp')!;
      for (const pic of [1, 1.5, 10, 40]) {
        const i = { ...e.defaults, pic, ...(id === 'turbofan' ? { pif: 1.5 } : {}) };
        const corePR = id === 'turbofan' ? Math.max(1, pic / 1.5) : pic;
        const row = comp.kv!(run(e, i), i, ctx(e, i)).find(([k]) => k === t.rows.stages)![1];
        expect(parseInt(row, 10), `${id} πc ${pic}: "${row}"`).toBe(drawnStages(corePR));
      }
    }
  });

  it('Theory section ids are unique', () => expect(new Set(THEORY.map((s) => s.id)).size).toBe(THEORY.length));
});
