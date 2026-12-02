import { ENGINES, isEngineId, shown, type EngineId, type InputKey, type Inputs } from '../content';

/**
 * The URL holds the screen. Two patterns:
 *   #/engine/lens/item?M0=…&pic=…&Tt4=…&h=…  (a control hidden by an option is left out)
 *   #/theory/section
 */
export type Route =
  | { mode: 'theory'; section: string | null }
  | { mode: 'engine'; engine: EngineId; lens: number; item: number; inputs: Partial<Inputs> };

export const HOME = '#/ramjet/anatomy/overview';

/** Clamp a value into its slider range; null when the text is not a number. */
function readInput(engine: EngineId, k: string, v: string): [InputKey, number] | null {
  const c = ENGINES[engine].controls.find((x) => x.k === k);
  if (!c || v.trim() === '') return null;
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  const v2 = Math.min(c.max, Math.max(c.min, n));
  return [c.k, c.toggle ? Math.round(v2) : v2];
}

export function parse(hash: string): Route {
  const [path = '', query = ''] = hash.replace(/^#/, '').split('?');
  const [, a, b, c] = path.split('/');
  if (a === 'theory') return { mode: 'theory', section: b || null };
  const engine: EngineId = isEngineId(a) ? a : 'ramjet';
  const lenses = ENGINES[engine].lenses;
  const lens = Math.max(0, lenses.findIndex((l) => l.id === b));
  const item = Math.max(0, lenses[lens]!.items.findIndex((i) => i.id === c));
  const inputs: Partial<Inputs> = {};
  for (const [k, v] of new URLSearchParams(query)) {
    const kv = readInput(engine, k, v);
    if (kv) inputs[kv[0]] = kv[1];
  }
  return { mode: 'engine', engine, lens, item, inputs };
}

export function format(r: Route): string {
  if (r.mode === 'theory') return r.section ? `#/theory/${r.section}` : '#/theory';
  const e = ENGINES[r.engine];
  const l = e.lenses[r.lens]!;
  const q = e.controls
    .filter((c) => r.inputs[c.k] !== undefined && (!c.when || shown(c, r.inputs as Inputs)))
    .map((c) => `${c.k}=${r.inputs[c.k]}`)
    .join('&');
  return `#/${e.id}/${l.id}/${l.items[r.item]!.id}${q ? `?${q}` : ''}`;
}
