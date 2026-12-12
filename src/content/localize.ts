import type { Lang } from '../i18n';
import { ENGINES, ENGINE_ORDER } from './index';
import { GLOSSARY } from './glossary';
import { MESSAGES } from './messages';
import { SOURCES } from './sources';
import { THEORY } from './theory';
import type { ContentText } from './pt';

/**
 * Content language. The content objects keep one shape (ids, structure, scenes) for every language;
 * only their text fields change. On first use the English text is captured as a ContentText; a
 * language change writes that language's text onto the same objects, so every module that holds a
 * reference sees it, and the Shell re-renders. Missing translations fall back to English.
 */
let EN: ContentText | null = null;

function capture(): ContentText {
  const engines = {} as ContentText['engines'];
  for (const id of ENGINE_ORDER) {
    const e = ENGINES[id];
    engines[id] = {
      name: e.name,
      lenses: Object.fromEntries(e.lenses.map((l) => [l.id, l.name])) as ContentText['engines'][typeof id]['lenses'],
      controls: Object.fromEntries(e.controls.map((c) => [c.k, c.label])),
      parts: Object.fromEntries(Object.entries(e.parts).map(([k, p]) => [k, { name: p.name, short: p.short, text: p.text }])),
      items: Object.fromEntries(e.lenses.map((l) => [l.id, Object.fromEntries(l.items.map((i) => [i.id, { chip: i.chip, title: i.title, body: i.body, real: i.real }]))])) as ContentText['engines'][typeof id]['items'],
    };
  }
  return {
    engines,
    glossary: Object.fromEntries(Object.entries(GLOSSARY).map(([k, g]) => [k, { name: g.name, def: g.def }])),
    theory: Object.fromEntries(THEORY.map((s) => [s.id, { title: s.title, body: s.body, see: s.see?.map(([, l]) => l) }])),
    messages: { ...MESSAGES },
    sources: SOURCES.map((s) => ({ what: s.what.map(([w]) => w) })),
  };
}

function write(x: ContentText, base: ContentText): void {
  for (const id of ENGINE_ORDER) {
    const e = ENGINES[id], tx = x.engines[id], b = base.engines[id];
    e.name = tx.name;
    for (const l of e.lenses) {
      l.name = tx.lenses[l.id] ?? b.lenses[l.id];
      for (const it of l.items) {
        const o = tx.items[l.id]?.[it.id], bo = b.items[l.id]![it.id]!;
        it.chip = o?.chip ?? bo.chip;
        it.title = o?.title ?? bo.title;
        it.body = o?.body ?? bo.body;
        it.real = o?.real ?? bo.real;
      }
    }
    for (const c of e.controls) c.label = tx.controls[c.k] ?? b.controls[c.k] ?? c.label;
    for (const [k, p] of Object.entries(e.parts)) Object.assign(p, tx.parts[k] ?? b.parts[k]);
  }
  for (const [k, g] of Object.entries(GLOSSARY)) Object.assign(g, x.glossary[k] ?? base.glossary[k]);
  for (const s of THEORY) {
    const o = x.theory[s.id] ?? base.theory[s.id]!;
    s.title = o.title;
    s.body = o.body;
    s.see?.forEach((pair, i) => { pair[1] = o.see?.[i] ?? base.theory[s.id]!.see![i]!; });
  }
  Object.assign(MESSAGES, x.messages);
  SOURCES.forEach((s, i) => s.what.forEach((pair, j) => { pair[0] = x.sources[i]?.what[j] ?? base.sources[i]!.what[j]!; }));
}

/** Portuguese text is its own chunk: English readers never download it. */
export async function setContentLanguage(lang: Lang): Promise<void> {
  EN ??= capture();
  const text = lang === 'pt' ? (await import('./pt')).PT : EN;
  write(text, EN);
}

/** the English text, for the translation tests */
export const englishText = (): ContentText => (EN ??= capture());
