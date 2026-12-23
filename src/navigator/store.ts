import { create } from 'zustand';
import { ENGINES, ENGINE_ORDER, isFig, shown, type CycleMode, type EngineId, type Engine, type FlyInputs, type InputKey, type Inputs, type Item, type Lens } from '../content';
import type { CycleResult, FlyResult, Station } from '../physics';
import { canFly, carry, compute, defaultsOf, flyFrom, inEffect, solve, type Run } from './cycle';
import { format, parse, type Route } from './route';
import { writeLast } from './last';
import { COMPARE_DEFAULT, designDiff, type CompareState } from './compare';

/**
 * The app state. One Zustand store: components read slices with selectors,
 * and the 3D scene reads it outside React (getState / subscribe), so a slider drag never
 * re-renders the page.
 */
export interface ViewOptions {
  /** explode target, 0 … 1 */
  explode: number;
  casing: boolean;
  flow: boolean;
  grid: boolean;
  spin: boolean;
  /** the parts' labels; off, only the active part keeps its own */
  labels: boolean;
}

export interface AppState {
  mode: 'engine' | 'theory' | 'compare';
  /** ideal or real cycle, for every engine and page */
  cycle: CycleMode;
  engine: EngineId;
  lens: number;
  item: number;
  section: string | null;
  inputs: Record<EngineId, Inputs>;
  /** the flight of each engine that is flying: its inputs are then a built design. Absent: it is being designed */
  fly: Partial<Record<EngineId, FlyInputs>>;
  /** always the cycle of the current engine, its inputs and its flight */
  results: CycleResult;
  /** how the built engine runs while it flies; null while designing */
  op: FlyResult | null;
  view: ViewOptions;
  /** a part clicked in 3D that has no item in the current lens */
  picked: string | null;
  /** the sub-part clicked or hovered (a glossary term tag) */
  pickedTag: string | null;
  hoverTag: string | null;
  /** bumped to ask the camera to return to its framed view */
  recenter: number;
  compare: CompareState;
  /** the reference design pinned on each engine (its full inputs), if any */
  pinned: Partial<Record<EngineId, Inputs>>;
  /** the mode each pin was taken in */
  pinnedCycle: Partial<Record<EngineId, CycleMode>>;
  /** the flight each pin was taken in, when it was flying */
  pinnedFly: Partial<Record<EngineId, FlyInputs>>;

  applyRoute: (r: Route) => void;
  goItem: (lens: number, item: number, tag?: string | null) => void;
  step: (d: 1 | -1) => void;
  setInput: (k: InputKey, v: number) => void;
  pickPart: (part: string | null, tag: string | null) => void;
  pickStation: (s: Station) => void;
  clearPick: () => void;
  setView: (v: Partial<ViewOptions>) => void;
  doRecenter: () => void;
  setHoverTag: (t: string | null) => void;
  /** a change to the comparison; push for a new screen (a lens), else the URL is replaced */
  setCompare: (c: Partial<CompareState>, push?: boolean) => void;
  /** an input of any engine (the comparison edits engines other than the current one) */
  setInputOf: (id: EngineId, k: InputKey, v: number) => void;
  /** pin the current engine's design as its reference, or unpin it */
  setPinned: (on: boolean) => void;
  /** build the current design and fly it from its own design point (also back to that point), or return to designing it */
  setFlying: (on: boolean) => void;
  /** open a tab of the engine's panel: Learn (anatomy and cycle), Design (performance) or Fly */
  goTab: (tab: Tab) => void;
  setFlight: (f: Partial<FlyInputs>) => void;
  /** switch every engine to the ideal or the real cycle */
  setCycle: (m: CycleMode) => void;
  /** the current engine's parameters, or its component figures, back to their defaults (options stay as they are) */
  restore: (group: 'params' | 'figs') => void;
}

/** The three tabs of an engine's panel. Learn holds the anatomy and the cycle, Design the performance, Fly the built engine. */
export type Tab = 'learn' | 'design' | 'fly';
const perfLens = (e: Engine): number => e.lenses.findIndex((l) => l.id === 'perf');
/** where each tab of each engine was left, to return there: [lens, item] */
const leftAt = new Map<string, [number, number]>();

const reduceMotion = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

const initialInputs = (): Record<EngineId, Inputs> => Object.fromEntries(ENGINE_ORDER.map((id) => [id, { ...ENGINES[id].defaults }])) as Record<EngineId, Inputs>;

/** The item to open: the asked one when the inputs show it, else the first shown item of the lens. */
const visibleItem = (e: Engine, lens: number, item: number, i: Inputs, flying = false): number => {
  const items = e.lenses[lens]!.items;
  return items[item] && shown(items[item], i, flying) ? item : Math.max(0, items.findIndex((it) => shown(it, i, flying)));
};

/**
 * A link's inputs over the session's. A real link writes only the figures that differ from the typical ones,
 * so the figures it leaves out go back to typical: the link then gives the same cycle as when opened fresh.
 */
function linked(e: Engine, cur: Inputs, link: Partial<Inputs>, cycle: CycleMode): Inputs {
  const out: Inputs = { ...cur, ...link };
  if (cycle === 'real') for (const k of Object.keys(e.defaults) as InputKey[]) if (isFig(k) && link[k] === undefined) out[k] = e.defaults[k];
  return out;
}

/** Every engine's inputs carried from one mode to the other. */
const carried = (all: Record<EngineId, Inputs>, from: CycleMode, to: CycleMode): Record<EngineId, Inputs> =>
  from === to ? { ...all } : (Object.fromEntries(ENGINE_ORDER.map((id) => [id, carry(ENGINES[id], all[id], to)])) as Record<EngineId, Inputs>);

/* ---------- URL writing: items push history, sliders replace it at most once per frame ---------- */
let urlFrame = 0;
function writeUrl(hash: string, push: boolean): void {
  if (typeof window === 'undefined') return;
  if (push) {
    cancelAnimationFrame(urlFrame);
    if (location.hash !== hash) history.pushState(null, '', hash);
    writeLast(hash);
    return;
  }
  cancelAnimationFrame(urlFrame);
  urlFrame = requestAnimationFrame(() => {
    history.replaceState(null, '', hash);
    writeLast(hash);
  });
}

export const routeOf = (s: Pick<AppState, 'mode' | 'engine' | 'lens' | 'item' | 'section' | 'inputs' | 'compare'> & { cycle?: CycleMode; pinned?: AppState['pinned']; pinnedCycle?: AppState['pinnedCycle']; fly?: AppState['fly']; pinnedFly?: AppState['pinnedFly'] }): Route => {
  const cycle = s.cycle ?? 'ideal';
  if (s.mode === 'theory') return { mode: 'theory', section: s.section };
  if (s.mode === 'compare') {
    const inputs: Partial<Record<EngineId, Partial<Inputs>>> = {};
    for (const id of ENGINE_ORDER) {
      const d = designDiff(id, s.inputs[id], cycle);
      if (Object.keys(d).length) inputs[id] = d;
    }
    return { mode: 'compare', cycle, lens: s.compare.lens, flight: s.compare.flight, hidden: s.compare.hidden, inputs };
  }
  const pinned = s.pinned?.[s.engine], pinnedFly = s.pinnedFly?.[s.engine];
  const fly = canFly(ENGINES[s.engine], s.inputs[s.engine]) ? s.fly?.[s.engine] : undefined;
  return { mode: 'engine', cycle, engine: s.engine, lens: s.lens, item: s.item, inputs: s.inputs[s.engine], ...(fly ? { fly } : {}), ...(pinned ? { pinned, pinnedCycle: s.pinnedCycle?.[s.engine] ?? cycle, ...(pinnedFly ? { pinnedFly } : {}) } : {}) };
};

export const useApp = create<AppState>()((set, get) => {
  /** state for a new item: its scene sets explode; picks and pan reset */
  const enterItem = (engine: EngineId, lens: number, item: number, tag: string | null = null) => {
    const it = ENGINES[engine].lenses[lens]!.items[item]!;
    return { mode: 'engine' as const, engine, lens, item, picked: null, pickedTag: tag, view: { ...get().view, explode: it.scene.explode ?? 0 }, recenter: get().recenter + 1 };
  };

  return {
    mode: 'engine',
    cycle: 'ideal',
    engine: 'ramjet',
    lens: 0,
    item: 0,
    section: null,
    inputs: initialInputs(),
    fly: {},
    results: compute(ENGINES.ramjet, ENGINES.ramjet.defaults),
    op: null,
    view: { explode: 0, casing: true, flow: true, grid: true, spin: !reduceMotion, labels: true },
    picked: null,
    pickedTag: null,
    hoverTag: null,
    recenter: 0,
    compare: COMPARE_DEFAULT,
    pinned: {},
    pinnedCycle: {},
    pinnedFly: {},

    applyRoute: (r) => {
      if (r.mode === 'theory') {
        set({ mode: 'theory', section: r.section, hoverTag: null });
        writeLast(format(r));
        return;
      }
      if (r.mode === 'compare') {
        const s = get(), cycle = r.cycle ?? 'ideal';
        const inputs = carried(s.inputs, s.cycle, cycle);
        for (const id of ENGINE_ORDER) if (r.inputs[id]) inputs[id] = linked(ENGINES[id], inputs[id], r.inputs[id], cycle);
        set({
          mode: 'compare', cycle, hoverTag: null, inputs, ...solve(ENGINES[s.engine], inputs[s.engine], cycle, s.fly[s.engine]),
          compare: { ...s.compare, lens: r.lens, flight: { ...s.compare.flight, ...r.flight }, hidden: r.hidden },
        });
        writeLast(format(routeOf(get())));
        return;
      }
      const s = get(), cycle = r.cycle ?? 'ideal';
      const base = carried(s.inputs, s.cycle, cycle);
      const inputs = { ...base, [r.engine]: linked(ENGINES[r.engine], base[r.engine], r.inputs, cycle) };
      const i = inputs[r.engine], fly = { ...s.fly };
      if (r.fly && canFly(ENGINES[r.engine], i)) fly[r.engine] = flyFrom(i, r.fly);
      else delete fly[r.engine];
      // an engine in flight is seen in the Fly tab
      const lens = fly[r.engine] ? perfLens(ENGINES[r.engine]) : r.lens;
      const item = visibleItem(ENGINES[r.engine], lens, lens === r.lens ? r.item : 0, i, !!fly[r.engine]);
      // the link holds the engine's pin: no ref.* means no pin
      const pinned = { ...s.pinned }, pinnedCycle = { ...s.pinnedCycle }, pinnedFly = { ...s.pinnedFly };
      delete pinnedFly[r.engine];
      if (r.pinned) {
        pinnedCycle[r.engine] = r.pinnedCycle ?? cycle;
        pinned[r.engine] = { ...defaultsOf(ENGINES[r.engine], pinnedCycle[r.engine]!), ...r.pinned };
        if (r.pinnedFly) pinnedFly[r.engine] = flyFrom(pinned[r.engine]!, r.pinnedFly);
      } else { delete pinned[r.engine]; delete pinnedCycle[r.engine]; }
      set({ ...enterItem(r.engine, lens, item), cycle, section: null, inputs, fly, pinned, pinnedCycle, pinnedFly, ...solve(ENGINES[r.engine], i, cycle, fly[r.engine]) });
      writeLast(format(routeOf(get())));
    },

    goItem: (lens, item, tag = null) => {
      const s = get();
      set(enterItem(s.engine, lens, visibleItem(ENGINES[s.engine], lens, item, inputsOf(s), isFlying(s)), tag));
      writeUrl(format(routeOf(get())), true);
    },

    step: (d) => {
      const s = get();
      const items = ENGINES[s.engine].lenses[s.lens]!.items, i = inputsOf(s);
      let next = s.item + d;
      while (next >= 0 && next < items.length && !shown(items[next]!, i, isFlying(s))) next += d;
      if (next >= 0 && next < items.length) s.goItem(s.lens, next);
    },

    setInput: (k, v) => {
      const s = get();
      const inputs = { ...s.inputs, [s.engine]: { ...s.inputs[s.engine], [k]: v } };
      set({ inputs, ...solve(ENGINES[s.engine], inputs[s.engine], s.cycle, s.fly[s.engine]) });
      // an option switched off can hide the open item: fall back to the first item still shown
      const item = visibleItem(ENGINES[s.engine], s.lens, s.item, inputs[s.engine], isFlying(get()));
      if (item !== s.item) set(enterItem(s.engine, s.lens, item));
      writeUrl(format(routeOf(get())), false);
    },

    pickPart: (part, tag) => {
      const s = get();
      const items = ENGINES[s.engine].lenses[s.lens]!.items, i = inputsOf(s);
      const k = part ? items.findIndex((it) => shown(it, i, isFlying(s)) && (it.part === part || it.scene.focus === part)) : -1;
      if (k >= 0 && k !== s.item) return s.goItem(s.lens, k, tag);
      set({ picked: k >= 0 ? null : part, pickedTag: tag });
    },

    pickStation: (st) => {
      const s = get();
      const items = ENGINES[s.engine].lenses[s.lens]!.items, i = inputsOf(s);
      let k = items.findIndex((it) => shown(it, i, isFlying(s)) && it.scene.lit?.[1] === st);
      if (k < 0) k = items.findIndex((it) => shown(it, i, isFlying(s)) && it.scene.lit?.[0] === st);
      if (k >= 0) s.goItem(s.lens, k);
    },

    clearPick: () => set({ picked: null, pickedTag: null }),
    setView: (v) => set({ view: { ...get().view, ...v } }),
    doRecenter: () => set({ recenter: get().recenter + 1 }),
    setHoverTag: (t) => set({ hoverTag: t }),

    setCompare: (c, push = false) => {
      set({ compare: { ...get().compare, ...c } });
      writeUrl(format(routeOf(get())), push);
    },

    setInputOf: (id, k, v) => {
      const s = get();
      if (s.mode === 'engine' && id === s.engine) return s.setInput(k, v);
      const inputs = { ...s.inputs, [id]: { ...s.inputs[id], [k]: v } };
      set({ inputs, ...(id === s.engine ? solve(ENGINES[id], inputs[id], s.cycle, s.fly[id]) : {}) });
      writeUrl(format(routeOf(get())), false);
    },

    setPinned: (on) => {
      const s = get();
      const pinned = { ...s.pinned }, pinnedCycle = { ...s.pinnedCycle }, pinnedFly = { ...s.pinnedFly }, fly = flyOf(s);
      delete pinnedFly[s.engine];
      if (on) { pinned[s.engine] = { ...s.inputs[s.engine] }; pinnedCycle[s.engine] = s.cycle; if (fly) pinnedFly[s.engine] = fly; }
      else { delete pinned[s.engine]; delete pinnedCycle[s.engine]; }
      set({ pinned, pinnedCycle, pinnedFly });
      writeUrl(format(routeOf(get())), false);
    },

    setFlying: (on) => {
      const s = get(), e = ENGINES[s.engine], i = inputsOf(s), was = isFlying(s);
      if (on ? !canFly(e, i) : !was) return;
      const fly = { ...s.fly };
      if (on) fly[s.engine] = flyFrom(i); else delete fly[s.engine];
      set({ fly, ...solve(e, i, s.cycle, fly[s.engine]) });
      // the open item may be about designing only
      const item = visibleItem(e, s.lens, s.item, i, on);
      if (item !== s.item) set(enterItem(s.engine, s.lens, item));
      writeUrl(format(routeOf(get())), on !== was);
    },

    goTab: (tab) => {
      const s = get(), e = ENGINES[s.engine], i = inputsOf(s), was = tabOf(s);
      if (tab === was) return;
      if (tab === 'fly' && (!canFly(e, i) || !s.results.ok)) return;
      leftAt.set(`${s.engine}/${was}`, [s.lens, s.item]);
      const fly = { ...s.fly };
      if (tab === 'fly') fly[s.engine] = flyFrom(i); else delete fly[s.engine];
      const [lens, item] = leftAt.get(`${s.engine}/${tab}`) ?? [tab === 'learn' ? 0 : perfLens(e), 0];
      set({ fly, ...solve(e, i, s.cycle, fly[s.engine]), ...enterItem(s.engine, lens, visibleItem(e, lens, item, i, tab === 'fly')) });
      writeUrl(format(routeOf(get())), true);
    },

    setFlight: (x) => {
      const s = get(), f = flyOf(s), i = inputsOf(s);
      if (!f) return;
      const next = flyFrom(i, { ...f, ...x });
      set({ fly: { ...s.fly, [s.engine]: next }, ...solve(ENGINES[s.engine], i, s.cycle, next) });
      writeUrl(format(routeOf(get())), false);
    },

    restore: (group) => {
      const s = get(), e = ENGINES[s.engine], d = defaultsOf(e, s.cycle);
      const i = { ...s.inputs[s.engine] };
      for (const c of e.controls) if (!c.toggle && !!c.fig === (group === 'figs') && d[c.k] !== undefined) i[c.k] = d[c.k]!;
      const inputs = { ...s.inputs, [s.engine]: i };
      set({ inputs, ...solve(e, i, s.cycle, s.fly[s.engine]) });
      writeUrl(format(routeOf(get())), false);
    },

    setCycle: (m) => {
      const s = get();
      if (m === s.cycle) return;
      const inputs = carried(s.inputs, s.cycle, m);
      set({ cycle: m, inputs, ...solve(ENGINES[s.engine], inputs[s.engine], m, s.fly[s.engine]) });
      // the open item may show only in one mode
      if (s.mode === 'engine') {
        const item = visibleItem(ENGINES[s.engine], s.lens, s.item, inputs[s.engine], isFlying(get()));
        if (item !== s.item) set(enterItem(s.engine, s.lens, item));
      }
      if (s.mode !== 'theory') writeUrl(format(routeOf(get())), true);
    },
  };
});

/* ---------- derived reads ---------- */
export const engineOf = (s: AppState): Engine => ENGINES[s.engine];
export const lensOf = (s: AppState): Lens => ENGINES[s.engine].lenses[s.lens]!;
export const itemOf = (s: AppState): Item => lensOf(s).items[s.item]!;
export const inputsOf = (s: AppState): Inputs => s.inputs[s.engine];
/** the current engine's flight, while it flies */
export const flyOf = (s: AppState): FlyInputs | null => (canFly(ENGINES[s.engine], s.inputs[s.engine]) ? s.fly[s.engine] ?? null : null);
export const isFlying = (s: AppState): boolean => flyOf(s) !== null;
/** the panel tab open: Fly while the engine flies, else Design on the performance and Learn on the anatomy and the cycle */
export const tabOf = (s: AppState): Tab => (isFlying(s) ? 'fly' : s.lens === perfLens(ENGINES[s.engine]) ? 'design' : 'learn');
export const pinnedOf = (s: AppState): Inputs | null => s.pinned[s.engine] ?? null;
export const pinnedCycleOf = (s: AppState): CycleMode => s.pinnedCycle[s.engine] ?? s.cycle;

/** The pinned design's cycle, in the mode it was pinned in, memoized (it changes only on pin and unpin). */
let pinMemo: { i: Inputs; m: CycleMode; f: FlyInputs | null; r: Run } | null = null;
export function pinnedRun(e: Engine, i: Inputs, m: CycleMode, f: FlyInputs | null): Run {
  if (pinMemo?.i !== i || pinMemo.m !== m || pinMemo.f !== f) pinMemo = { i, m, f, r: solve(e, i, m, f) };
  return pinMemo.r;
}
export const pinnedResult = (e: Engine, i: Inputs, m: CycleMode = 'ideal'): CycleResult => pinnedRun(e, i, m, null).results;

/** What the current cycle is shown against: the pin or, with no pin, the design of an engine in flight. */
export interface Reference extends Run { kind: 'pin' | 'design'; inputs: Inputs; cycle: CycleMode; fly: FlyInputs | null }
export function useReference(): Reference | null {
  const e = useApp(engineOf), pin = useApp(pinnedOf), pinCycle = useApp(pinnedCycleOf), pinFly = useApp((s) => s.pinnedFly[s.engine] ?? null);
  const flying = useApp(isFlying), inputs = useApp(inputsOf), cycle = useApp((s) => s.cycle);
  if (pin) return { kind: 'pin', inputs: pin, cycle: pinCycle, fly: pinFly, ...pinnedRun(e, pin, pinCycle, pinFly) };
  return flying ? { kind: 'design', inputs, cycle, fly: null, ...pinnedRun(e, inputs, cycle, null) } : null;
}
/** The inputs in effect: the design's, or the flight's with what the built engine settles at. */
export const effectiveOf = (s: AppState): Inputs => inEffect(inputsOf(s), flyOf(s), s.op);

/** The change from the pinned value to the current one, in percent; null when it does not mean anything. */
export function change(cur: number, ref: number): number | null {
  if (!Number.isFinite(cur) || !Number.isFinite(ref) || Math.abs(ref) < 1e-12) return null;
  return ((cur - ref) / Math.abs(ref)) * 100;
}

/** Start: the URL wins, then the last place, then home. Back/forward and links re-apply the route. */
export function startNavigator(readLast: () => string | null, home: string): void {
  const hash = location.hash || readLast() || home;
  if (hash !== location.hash) history.replaceState(null, '', hash);
  useApp.getState().applyRoute(parse(hash));
  const onNav = () => {
    const h = location.hash || home;
    // back/forward fires both popstate and hashchange: apply only when the URL differs from the state
    if (h === format(routeOf(useApp.getState()))) return;
    useApp.getState().applyRoute(parse(h));
  };
  addEventListener('hashchange', onNav);
  addEventListener('popstate', onNav);
}

export { ENGINE_ORDER, compute, defaultsOf };
