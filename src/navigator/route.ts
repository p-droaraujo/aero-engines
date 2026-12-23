import { ENGINES, ENGINE_ORDER, isEngineId, shown, type CycleMode, type EngineId, type FlyInputs, type InputKey, type Inputs } from '../content';
import { FLIGHT_KEYS, FLIGHT_RANGE, isCmpLens, type CmpLens, type Flight, type FlightKey } from './compare';
import { PIC_LIMIT_MAX, TT4_IDLE, TT7_MIN } from './cycle';

/**
 * The URL holds the screen. Two patterns:
 *   #/engine/lens/item?cycle=real&M0=…&pic=…&Tt4=…&h=…&ref&ref.pic=…  (a control hidden by an option is left out;
 *     `ref` marks a pinned reference design, ref.* holds only where it differs from the current one, ref.cycle too)
 *     fly&fly.M0=…&fly.h=…&fly.Tt4=…[&fly.Tt7=…, 0: afterburner off]  the same design, built and flying there (fly.picMax: its πc limit, when set); ref.fly.* for a pin taken in flight
 *   #/theory/section
 *   #/compare/lens?cycle=real&M0=…&h=…&Tt4=…&hide=ramjet,…&turbojet.pic=…  (design inputs only where they differ from the defaults)
 * Without cycle=real a link opens the ideal cycle.
 */
export type Route =
  | { mode: 'theory'; section: string | null }
  | { mode: 'compare'; cycle?: CycleMode; lens: CmpLens; flight: Partial<Flight>; hidden: EngineId[]; inputs: Partial<Record<EngineId, Partial<Inputs>>> }
  | { mode: 'engine'; cycle?: CycleMode; engine: EngineId; lens: number; item: number; inputs: Partial<Inputs>; pinned?: Partial<Inputs>; pinnedCycle?: CycleMode; fly?: Partial<FlyInputs>; pinnedFly?: Partial<FlyInputs> };

const isCycle = (v: string | null): v is CycleMode => v === 'ideal' || v === 'real';

export const HOME = '#/ramjet/anatomy/overview';

/** Clamp a value into its slider range; null when the text is not a number. */
function readInput(engine: EngineId, k: string, v: string): [InputKey, number] | null {
  const c = ENGINES[engine].controls.find((x) => x.k === k);
  if (!c) return null;
  const n = clampTo(c, v);
  return n === null ? null : [c.k, c.toggle ? Math.round(n) : n];
}
function clampTo(c: { min: number; max: number }, v: string): number | null {
  if (v.trim() === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(c.max, Math.max(c.min, n)) : null;
}

const FLY_KEYS: (keyof FlyInputs)[] = ['M0', 'h', 'Tt4', 'Tt7', 'picMax'];
/** A flight value, clamped; null when the key or the text is not one. The store caps Tt4 at the design's. */
function readFly(engine: EngineId, k: string, v: string): [keyof FlyInputs, number] | null {
  if (!(FLY_KEYS as string[]).includes(k)) return null;
  const key = k as keyof FlyInputs;
  const c = key === 'picMax' ? { min: 1, max: PIC_LIMIT_MAX } : ENGINES[engine].controls.find((x) => x.k === key);
  if (!c) return null;
  if (key === 'Tt7' && Number(v) === 0 && v.trim() !== '') return [key, 0];
  const n = clampTo({ min: key === 'Tt4' ? TT4_IDLE : key === 'Tt7' ? TT7_MIN : c.min, max: c.max }, v);
  return n === null ? null : [key, n];
}
const flyQuery = (f: Partial<FlyInputs> | undefined, pre = ''): string[] =>
  f ? [`${pre}fly`, ...FLY_KEYS.filter((k) => f[k] !== undefined).map((k) => `${pre}fly.${k}=${f[k]}`)] : [];

function parseCompare(lens: string | undefined, query: string): Route {
  const r: Extract<Route, { mode: 'compare' }> = { mode: 'compare', lens: isCmpLens(lens) ? lens : 'map', flight: {}, hidden: [], inputs: {} };
  for (const [k, v] of new URLSearchParams(query)) {
    if (k === 'cycle') {
      if (v === 'real') r.cycle = 'real';
    } else if ((FLIGHT_KEYS as string[]).includes(k)) {
      const n = clampTo(FLIGHT_RANGE[k as FlightKey], v);
      if (n !== null) r.flight[k as FlightKey] = n;
    } else if (k === 'hide') {
      r.hidden = ENGINE_ORDER.filter((id) => v.split(',').includes(id));
    } else {
      const [id, key = ''] = k.split('.');
      if (!isEngineId(id) || (FLIGHT_KEYS as string[]).includes(key)) continue;
      const kv = readInput(id, key, v);
      if (kv) (r.inputs[id] ??= {})[kv[0]] = kv[1];
    }
  }
  return r;
}

export function parse(hash: string): Route {
  const [path = '', query = ''] = hash.replace(/^#/, '').split('?');
  const [, a, b, c] = path.split('/');
  if (a === 'theory') return { mode: 'theory', section: b || null };
  if (a === 'compare') return parseCompare(b, query);
  const engine: EngineId = isEngineId(a) ? a : 'ramjet';
  const lenses = ENGINES[engine].lenses;
  let lens = Math.max(0, lenses.findIndex((l) => l.id === b));
  // an item that has moved to another lens (Matching left Cycle for Fly) is found where it is now
  if (c && !lenses[lens]!.items.some((i) => i.id === c)) {
    const moved = lenses.findIndex((l) => l.items.some((i) => i.id === c));
    if (moved >= 0) lens = moved;
  }
  const item = Math.max(0, lenses[lens]!.items.findIndex((i) => i.id === c));
  const inputs: Partial<Inputs> = {}, ref: Partial<Inputs> = {};
  const fly: Partial<FlyInputs> = {}, refFly: Partial<FlyInputs> = {};
  let flying = false, refFlying = false;
  let pinned = false, cycle: CycleMode | undefined, pinnedCycle: CycleMode | undefined;
  for (const [k, v] of new URLSearchParams(query)) {
    if (k === 'ref') { pinned = true; continue; }
    if (k === 'cycle') { if (v === 'real') cycle = 'real'; continue; }
    if (k === 'ref.cycle') { if (isCycle(v)) pinnedCycle = v; continue; }
    const isRef = k.startsWith('ref.'), key = isRef ? k.slice(4) : k;
    if (key === 'fly') { if (isRef) refFlying = true; else flying = true; continue; }
    if (key.startsWith('fly.')) {
      const fv = readFly(engine, key.slice(4), v);
      if (fv) (isRef ? refFly : fly)[fv[0]] = fv[1];
      continue;
    }
    const kv = readInput(engine, key, v);
    if (kv) (isRef ? ref : inputs)[kv[0]] = kv[1];
  }
  const r: Extract<Route, { mode: 'engine' }> = { mode: 'engine', engine, lens, item, inputs, ...(cycle ? { cycle } : {}), ...(flying && ENGINES[engine].fly ? { fly } : {}) };
  if (pinned) {
    if (refFlying && ENGINES[engine].fly) r.pinnedFly = refFly;
    if (pinnedCycle && pinnedCycle !== (cycle ?? 'ideal')) r.pinnedCycle = pinnedCycle;
    // the pin is the current design with its differences
    const full = { ...ENGINES[engine].defaults, ...inputs, ...ref };
    r.pinned = Object.fromEntries(ENGINES[engine].controls.filter((c) => shown(c, full) && (inputs[c.k] ?? ref[c.k]) !== undefined).map((c) => [c.k, ref[c.k] ?? inputs[c.k]]));
  }
  return r;
}

export function format(r: Route): string {
  if (r.mode === 'theory') return r.section ? `#/theory/${r.section}` : '#/theory';
  if (r.mode === 'compare') {
    const q = [
      ...(r.cycle === 'real' ? ['cycle=real'] : []),
      ...FLIGHT_KEYS.filter((k) => r.flight[k] !== undefined).map((k) => `${k}=${r.flight[k]}`),
      ...(r.hidden.length ? [`hide=${r.hidden.join(',')}`] : []),
      ...ENGINE_ORDER.flatMap((id) => ENGINES[id].controls.filter((c) => r.inputs[id]?.[c.k] !== undefined).map((c) => `${id}.${c.k}=${r.inputs[id]![c.k]}`)),
    ].join('&');
    return `#/compare/${r.lens}${q ? `?${q}` : ''}`;
  }
  const e = ENGINES[r.engine];
  const l = e.lenses[r.lens]!;
  // the component figures only in the real cycle, and only where they differ from the engine's typical ones
  const keep = (c: (typeof e.controls)[number], v: number | undefined, m: CycleMode) => !c.fig || (m === 'real' && v !== e.defaults[c.k]);
  const now = e.controls.filter((c) => r.inputs[c.k] !== undefined && shown(c, r.inputs as Inputs) && keep(c, r.inputs[c.k], r.cycle ?? 'ideal'));
  const cyc = r.cycle ?? 'ideal';
  const q = [
    ...(cyc === 'real' ? ['cycle=real'] : []),
    ...now.map((c) => `${c.k}=${r.inputs[c.k]}`),
    ...flyQuery(r.fly),
    ...(r.pinned ? ['ref', ...(r.pinnedCycle && r.pinnedCycle !== cyc ? [`ref.cycle=${r.pinnedCycle}`] : []), ...e.controls
      .filter((c) => r.pinned![c.k] !== undefined && shown(c, r.pinned as Inputs) && !(now.includes(c) && r.inputs[c.k] === r.pinned![c.k])
        && (!c.fig || ((r.pinnedCycle ?? cyc) === 'real' && r.pinned![c.k] !== (now.includes(c) ? r.inputs[c.k] : e.defaults[c.k]))))
      .map((c) => `ref.${c.k}=${r.pinned![c.k]}`), ...flyQuery(r.pinnedFly, 'ref.')] : []),
  ].join('&');
  return `#/${e.id}/${l.id}/${l.items[r.item]!.id}${q ? `?${q}` : ''}`;
}
