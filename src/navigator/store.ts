import { create } from 'zustand';
import { ENGINES, ENGINE_ORDER, isFig, shown, type CycleMode, type EngineId, type Engine, type InputKey, type Inputs, type Item, type Lens } from '../content';
import type { CycleResult, Station } from '../physics';
import { carry, compute, defaultsOf } from './cycle';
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
  /** always the cycle of the current engine and inputs */
  results: CycleResult;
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
  /** switch every engine to the ideal or the real cycle */
  setCycle: (m: CycleMode) => void;
  /** the current engine's parameters, or its component figures, back to their defaults (options stay as they are) */
  restore: (group: 'params' | 'figs') => void;
}

const reduceMotion = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

const initialInputs = (): Record<EngineId, Inputs> => Object.fromEntries(ENGINE_ORDER.map((id) => [id, { ...ENGINES[id].defaults }])) as Record<EngineId, Inputs>;

/** The item to open: the asked one when the inputs show it, else the first shown item of the lens. */
const visibleItem = (e: Engine, lens: number, item: number, i: Inputs): number => {
  const items = e.lenses[lens]!.items;
  return items[item] && shown(items[item], i) ? item : Math.max(0, items.findIndex((it) => shown(it, i)));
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

export const routeOf = (s: Pick<AppState, 'mode' | 'engine' | 'lens' | 'item' | 'section' | 'inputs' | 'compare'> & { cycle?: CycleMode; pinned?: AppState['pinned']; pinnedCycle?: AppState['pinnedCycle'] }): Route => {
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
  const pinned = s.pinned?.[s.engine];
  return { mode: 'engine', cycle, engine: s.engine, lens: s.lens, item: s.item, inputs: s.inputs[s.engine], ...(pinned ? { pinned, pinnedCycle: s.pinnedCycle?.[s.engine] ?? cycle } : {}) };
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
    results: compute(ENGINES.ramjet, ENGINES.ramjet.defaults),
    view: { explode: 0, casing: true, flow: true, grid: true, spin: !reduceMotion, labels: true },
    picked: null,
    pickedTag: null,
    hoverTag: null,
    recenter: 0,
    compare: COMPARE_DEFAULT,
    pinned: {},
    pinnedCycle: {},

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
          mode: 'compare', cycle, hoverTag: null, inputs, results: compute(ENGINES[s.engine], inputs[s.engine], cycle),
          compare: { ...s.compare, lens: r.lens, flight: { ...s.compare.flight, ...r.flight }, hidden: r.hidden },
        });
        writeLast(format(routeOf(get())));
        return;
      }
      const s = get(), cycle = r.cycle ?? 'ideal';
      const base = carried(s.inputs, s.cycle, cycle);
      const inputs = { ...base, [r.engine]: linked(ENGINES[r.engine], base[r.engine], r.inputs, cycle) };
      const item = visibleItem(ENGINES[r.engine], r.lens, r.item, inputs[r.engine]);
      // the link holds the engine's pin: no ref.* means no pin
      const pinned = { ...s.pinned }, pinnedCycle = { ...s.pinnedCycle };
      if (r.pinned) {
        pinnedCycle[r.engine] = r.pinnedCycle ?? cycle;
        pinned[r.engine] = { ...defaultsOf(ENGINES[r.engine], pinnedCycle[r.engine]!), ...r.pinned };
      } else { delete pinned[r.engine]; delete pinnedCycle[r.engine]; }
      set({ ...enterItem(r.engine, r.lens, item), cycle, section: null, inputs, pinned, pinnedCycle, results: compute(ENGINES[r.engine], inputs[r.engine], cycle) });
      writeLast(format(routeOf(get())));
    },

    goItem: (lens, item, tag = null) => {
      const s = get();
      set(enterItem(s.engine, lens, item, tag));
      writeUrl(format(routeOf(get())), true);
    },

    step: (d) => {
      const s = get();
      const items = ENGINES[s.engine].lenses[s.lens]!.items, i = inputsOf(s);
      let next = s.item + d;
      while (next >= 0 && next < items.length && !shown(items[next]!, i)) next += d;
      if (next >= 0 && next < items.length) s.goItem(s.lens, next);
    },

    setInput: (k, v) => {
      const s = get();
      const inputs = { ...s.inputs, [s.engine]: { ...s.inputs[s.engine], [k]: v } };
      set({ inputs, results: compute(ENGINES[s.engine], inputs[s.engine], s.cycle) });
      // an option switched off can hide the open item: fall back to the first item still shown
      const item = visibleItem(ENGINES[s.engine], s.lens, s.item, inputs[s.engine]);
      if (item !== s.item) set(enterItem(s.engine, s.lens, item));
      writeUrl(format(routeOf(get())), false);
    },

    pickPart: (part, tag) => {
      const s = get();
      const items = ENGINES[s.engine].lenses[s.lens]!.items, i = inputsOf(s);
      const k = part ? items.findIndex((it) => shown(it, i) && (it.part === part || it.scene.focus === part)) : -1;
      if (k >= 0 && k !== s.item) return s.goItem(s.lens, k, tag);
      set({ picked: k >= 0 ? null : part, pickedTag: tag });
    },

    pickStation: (st) => {
      const s = get();
      const items = ENGINES[s.engine].lenses[s.lens]!.items, i = inputsOf(s);
      let k = items.findIndex((it) => shown(it, i) && it.scene.lit?.[1] === st);
      if (k < 0) k = items.findIndex((it) => shown(it, i) && it.scene.lit?.[0] === st);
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
      set({ inputs, ...(id === s.engine ? { results: compute(ENGINES[id], inputs[id], s.cycle) } : {}) });
      writeUrl(format(routeOf(get())), false);
    },

    setPinned: (on) => {
      const s = get();
      const pinned = { ...s.pinned }, pinnedCycle = { ...s.pinnedCycle };
      if (on) { pinned[s.engine] = { ...s.inputs[s.engine] }; pinnedCycle[s.engine] = s.cycle; }
      else { delete pinned[s.engine]; delete pinnedCycle[s.engine]; }
      set({ pinned, pinnedCycle });
      writeUrl(format(routeOf(get())), false);
    },

    restore: (group) => {
      const s = get(), e = ENGINES[s.engine], d = defaultsOf(e, s.cycle);
      const i = { ...s.inputs[s.engine] };
      for (const c of e.controls) if (!c.toggle && !!c.fig === (group === 'figs') && d[c.k] !== undefined) i[c.k] = d[c.k]!;
      const inputs = { ...s.inputs, [s.engine]: i };
      set({ inputs, results: compute(e, i, s.cycle) });
      writeUrl(format(routeOf(get())), false);
    },

    setCycle: (m) => {
      const s = get();
      if (m === s.cycle) return;
      const inputs = carried(s.inputs, s.cycle, m);
      set({ cycle: m, inputs, results: compute(ENGINES[s.engine], inputs[s.engine], m) });
      // the open item may show only in one mode
      if (s.mode === 'engine') {
        const item = visibleItem(ENGINES[s.engine], s.lens, s.item, inputs[s.engine]);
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
export const pinnedOf = (s: AppState): Inputs | null => s.pinned[s.engine] ?? null;
export const pinnedCycleOf = (s: AppState): CycleMode => s.pinnedCycle[s.engine] ?? s.cycle;

/** The pinned design's cycle, in the mode it was pinned in, memoized (it changes only on pin and unpin). */
let pinMemo: { i: Inputs; m: CycleMode; r: CycleResult } | null = null;
export function pinnedResult(e: Engine, i: Inputs, m: CycleMode = 'ideal'): CycleResult {
  if (pinMemo?.i !== i || pinMemo.m !== m) pinMemo = { i, m, r: compute(e, i, m) };
  return pinMemo.r;
}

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
