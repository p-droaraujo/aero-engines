import { create } from 'zustand';
import { ENGINES, ENGINE_ORDER, shown, type EngineId, type Engine, type InputKey, type Inputs, type Item, type Lens } from '../content';
import { isa, type CycleResult, type Station } from '../physics';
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
}

const reduceMotion = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export const compute = (e: Engine, i: Inputs): CycleResult => e.cycle({ ...i, T0: isa(i.h * 1000).T });

const initialInputs = (): Record<EngineId, Inputs> => Object.fromEntries(ENGINE_ORDER.map((id) => [id, { ...ENGINES[id].defaults }])) as Record<EngineId, Inputs>;

/** The item to open: the asked one when the inputs show it, else the first shown item of the lens. */
const visibleItem = (e: Engine, lens: number, item: number, i: Inputs): number => {
  const items = e.lenses[lens]!.items;
  return items[item] && shown(items[item], i) ? item : Math.max(0, items.findIndex((it) => shown(it, i)));
};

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

export const routeOf = (s: Pick<AppState, 'mode' | 'engine' | 'lens' | 'item' | 'section' | 'inputs' | 'compare'> & { pinned?: AppState['pinned'] }): Route => {
  if (s.mode === 'theory') return { mode: 'theory', section: s.section };
  if (s.mode === 'compare') {
    const inputs: Partial<Record<EngineId, Partial<Inputs>>> = {};
    for (const id of ENGINE_ORDER) {
      const d = designDiff(id, s.inputs[id]);
      if (Object.keys(d).length) inputs[id] = d;
    }
    return { mode: 'compare', lens: s.compare.lens, flight: s.compare.flight, hidden: s.compare.hidden, inputs };
  }
  const pinned = s.pinned?.[s.engine];
  return { mode: 'engine', engine: s.engine, lens: s.lens, item: s.item, inputs: s.inputs[s.engine], ...(pinned ? { pinned } : {}) };
};

export const useApp = create<AppState>()((set, get) => {
  /** state for a new item: its scene sets explode; picks and pan reset */
  const enterItem = (engine: EngineId, lens: number, item: number, tag: string | null = null) => {
    const it = ENGINES[engine].lenses[lens]!.items[item]!;
    return { mode: 'engine' as const, engine, lens, item, picked: null, pickedTag: tag, view: { ...get().view, explode: it.scene.explode ?? 0 }, recenter: get().recenter + 1 };
  };

  return {
    mode: 'engine',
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

    applyRoute: (r) => {
      if (r.mode === 'theory') {
        set({ mode: 'theory', section: r.section, hoverTag: null });
        writeLast(format(r));
        return;
      }
      if (r.mode === 'compare') {
        const s = get();
        const inputs = { ...s.inputs };
        for (const id of ENGINE_ORDER) if (r.inputs[id]) inputs[id] = { ...inputs[id], ...r.inputs[id] };
        set({
          mode: 'compare', hoverTag: null, inputs, results: compute(ENGINES[s.engine], inputs[s.engine]),
          compare: { ...s.compare, lens: r.lens, flight: { ...s.compare.flight, ...r.flight }, hidden: r.hidden },
        });
        writeLast(format(routeOf(get())));
        return;
      }
      const s = get();
      const inputs = { ...s.inputs, [r.engine]: { ...s.inputs[r.engine], ...r.inputs } };
      const item = visibleItem(ENGINES[r.engine], r.lens, r.item, inputs[r.engine]);
      // the link holds the engine's pin: no ref.* means no pin
      const pinned = { ...s.pinned };
      if (r.pinned) pinned[r.engine] = { ...ENGINES[r.engine].defaults, ...r.pinned };
      else delete pinned[r.engine];
      set({ ...enterItem(r.engine, r.lens, item), section: null, inputs, pinned, results: compute(ENGINES[r.engine], inputs[r.engine]) });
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
      set({ inputs, results: compute(ENGINES[s.engine], inputs[s.engine]) });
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
      set({ inputs, ...(id === s.engine ? { results: compute(ENGINES[id], inputs[id]) } : {}) });
      writeUrl(format(routeOf(get())), false);
    },

    setPinned: (on) => {
      const s = get();
      const pinned = { ...s.pinned };
      if (on) pinned[s.engine] = { ...s.inputs[s.engine] };
      else delete pinned[s.engine];
      set({ pinned });
      writeUrl(format(routeOf(get())), false);
    },
  };
});

/* ---------- derived reads ---------- */
export const engineOf = (s: AppState): Engine => ENGINES[s.engine];
export const lensOf = (s: AppState): Lens => ENGINES[s.engine].lenses[s.lens]!;
export const itemOf = (s: AppState): Item => lensOf(s).items[s.item]!;
export const inputsOf = (s: AppState): Inputs => s.inputs[s.engine];
export const pinnedOf = (s: AppState): Inputs | null => s.pinned[s.engine] ?? null;

/** The pinned design's cycle, memoized on its inputs (they change only on pin and unpin). */
let pinMemo: { i: Inputs; r: CycleResult } | null = null;
export function pinnedResult(e: Engine, i: Inputs): CycleResult {
  if (pinMemo?.i !== i) pinMemo = { i, r: compute(e, i) };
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

export { ENGINE_ORDER };
