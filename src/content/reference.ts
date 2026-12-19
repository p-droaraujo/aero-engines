import { onLanguage } from './localize';
import { SOURCES } from './sources';
import { THEORY } from './theory';

/**
 * The text only the Theory page shows. It loads with that page, so an engine screen never downloads it,
 * and takes the current language as it arrives.
 */
onLanguage(
  () => ({
    theory: Object.fromEntries(THEORY.map((s) => [s.id, { title: s.title, body: s.body, see: s.see?.map(([, l]) => l) }])),
    sources: SOURCES.map((s) => ({ what: s.what.map(([w]) => w) })),
  }),
  (x, base) => {
    for (const s of THEORY) {
      const o = x.theory[s.id] ?? base.theory[s.id]!;
      s.title = o.title;
      s.body = o.body;
      s.see?.forEach((pair, i) => { pair[1] = o.see?.[i] ?? base.theory[s.id]!.see![i]!; });
    }
    SOURCES.forEach((s, i) => s.what.forEach((pair, j) => { pair[0] = x.sources[i]?.what[j] ?? base.sources[i]!.what[j]!; }));
  },
);

export { SOURCES, THEORY };
