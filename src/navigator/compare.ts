import { ENGINES, ENGINE_ORDER, shown, type Control, type CycleMode, type EngineId, type InputKey, type Inputs } from '../content';
import type { CycleResult } from '../physics';
import { compute, defaultsOf } from './cycle';
import { unitOf, units, type Quantity } from '../lib/units';
import { csvFile, csvNum } from './csv';

/**
 * Compare: every engine on one chart, flown at one flight condition. Each engine keeps its own design
 * (the inputs of its tab); the flight condition (M0, h, Tt4) belongs to the comparison.
 */
export type CmpLens = 'map' | 'mach' | 'eta';
export const CMP_LENSES: CmpLens[] = ['map', 'mach', 'eta'];
export const isCmpLens = (x: string | undefined): x is CmpLens => x !== undefined && (CMP_LENSES as string[]).includes(x);

export type FlightKey = 'M0' | 'h' | 'Tt4';
export type Flight = Record<FlightKey, number>;
export const FLIGHT_KEYS: FlightKey[] = ['M0', 'h', 'Tt4'];
export const FLIGHT_DEFAULT: Flight = { M0: 0.8, h: 11, Tt4: 1670 };
/** the flight sliders: wide enough for every engine (each one shows where it flies) */
export const FLIGHT_RANGE: Record<FlightKey, Pick<Control, 'min' | 'max' | 'step' | 'digits' | 'unit'>> = {
  M0: { min: 0.1, max: 5, step: 0.05, digits: 2 },
  h: { min: 0, max: 20, step: 0.5, digits: 1, unit: 'km' },
  Tt4: { min: 1200, max: 2200, step: 10, digits: 0, unit: 'K' },
};

export interface CompareState {
  lens: CmpLens;
  flight: Flight;
  hidden: EngineId[];
  /** the engine whose row is open in the table */
  open: EngineId | null;
}
export const COMPARE_DEFAULT: CompareState = { lens: 'map', flight: FLIGHT_DEFAULT, hidden: [], open: null };

/** The parameter each engine's curve sweeps on the Map and η lenses (the ramjet has none: it is a point). */
export const SWEEP: Record<EngineId, InputKey | null> = { ramjet: null, turbojet: 'pic', turbofan: 'alpha', turboprop: 'pic' };
/** The turboprop's ṁ0 counts only its core air, not the air its propeller moves: its F/ṁ0 does not compare. */
export const hasF = (id: EngineId): boolean => id !== 'turboprop';

const ctl = (id: EngineId, k: InputKey) => ENGINES[id].controls.find((c) => c.k === k)!;
export const machRange = (id: EngineId): [number, number] => [ctl(id, 'M0').min, ctl(id, 'M0').max];
export const flies = (id: EngineId, M0: number): boolean => M0 >= machRange(id)[0] && M0 <= machRange(id)[1];

/** The design controls of an engine that the comparison lets you change: not the flight condition, not the size (Compare is per kg of air). */
export const designControls = (id: EngineId, i: Inputs): Control[] =>
  ENGINES[id].controls.filter((c) => !(FLIGHT_KEYS as InputKey[]).includes(c.k) && c.k !== 'mdot' && !c.fig && (c.toggle || shown(c, i)));

export const merged = (i: Inputs, f: Flight, over: Partial<Inputs> = {}): Inputs => ({ ...i, ...f, ...over });
export const run = (id: EngineId, i: Inputs, f: Flight, over: Partial<Inputs> = {}, m: CycleMode = 'ideal'): CycleResult =>
  compute(ENGINES[id], merged(i, f, over), m);

export interface Pt { v: number; r: CycleResult }
const N = 80;
/** A sweep of one input over [a, b]; points with no cycle drop out. */
export function sweep(id: EngineId, i: Inputs, f: Flight, k: InputKey, a: number, b: number, m: CycleMode = 'ideal'): Pt[] {
  const out: Pt[] = [];
  for (let n = 0; n <= N; n++) {
    const v = a + ((b - a) * n) / N;
    const r = run(id, i, f, { [k]: v }, m);
    if (r.ok) out.push({ v, r });
  }
  return out;
}

/** The design inputs worth writing to a link: those shown that differ from the engine's defaults in that mode. */
export function designDiff(id: EngineId, i: Inputs, m: CycleMode = 'ideal'): Partial<Inputs> {
  const d = defaultsOf(ENGINES[id], m), out: Partial<Inputs> = {};
  for (const c of designControls(id, i)) if (i[c.k] !== undefined && i[c.k] !== d[c.k]) out[c.k] = i[c.k];
  // the component figures, in the real cycle, where they differ from the engine's typical ones
  if (m === 'real') for (const c of ENGINES[id].controls) if (c.fig && shown(c, i) && i[c.k] !== undefined && i[c.k] !== d[c.k]) out[c.k] = i[c.k];
  return out;
}

const DESIGN_COLS: InputKey[] = ['pic', 'pif', 'alpha', 'mix', 'ab', 'Tt7', 'tt', 'etaProp'];

/**
 * CSV of the comparison: one row per engine shown, its design, the flight condition and the results, in the shown units.
 * '.' as the decimal mark and ',' as the separator, as the engine CSV.
 */
export function compareCsv(inputs: Record<EngineId, Inputs>, c: CompareState, cyc: CycleMode = 'ideal'): string {
  const u = (q: Quantity) => unitOf(q).replace(/·/g, '.');
  const head = ['engine', 'cycle', 'M0', `h_${u('h')}`, `Tt4_${u('T')}`, ...DESIGN_COLS, `F/m0_${u('Fs')}`, `S_${u('S')}`, 'etaT_%', 'etaP_%', 'eta0_%', 'status'];
  const rows: (string | number)[][] = [head], si = units.sys === 'si';
  for (const id of ENGINE_ORDER) {
    if (c.hidden.includes(id)) continue;
    const i = inputs[id], m = merged(i, c.flight), on = flies(id, c.flight.M0), r = run(id, i, c.flight, {}, cyc);
    const keys = new Set(ENGINES[id].controls.filter((x) => shown(x, m)).map((x) => x.k));
    const v = (x: number, d: number) => (on && r.ok ? x.toFixed(d) : '');
    rows.push([
      ENGINES[id].name, cyc, c.flight.M0, si ? c.flight.h : csvNum('h', c.flight.h, 0), si ? c.flight.Tt4 : csvNum('T', c.flight.Tt4, 0),
      ...DESIGN_COLS.map((k) => (keys.has(k) ? (i[k] ?? '') : '')),
      hasF(id) && on && r.ok ? csvNum('Fs', r.F, 1) : '', on && r.ok ? csvNum('S', r.S, 2) : '', v(r.etaT * 100, 2), v(r.etaP * 100, 2), v(r.eta0 * 100, 2),
      on ? (r.why ?? 'ok') : 'out-of-range',
    ]);
  }
  return rows.map((x) => x.join(',')).join('\n') + '\n';
}

export const compareCsvName = (f: Flight, m: CycleMode = 'ideal'): string => csvFile(`compare-${m === 'real' ? 'real-' : ''}M0${f.M0}_h${f.h}_Tt4${f.Tt4}`);
