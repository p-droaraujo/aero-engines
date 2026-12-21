import type { Cycle, CycleInputs, CycleResult, Figures, Flight, FlyResult, Limits, Reason, Station } from '../physics';
import type { FigKey } from './figures';

/**
 * Rich text: plain text with two marks only.
 * [[term]] or [[term:shown text]] links a glossary term; $…$ and $$…$$ are LaTeX math.
 */
export type Rich = string;

export type EngineId = 'ramjet' | 'turbojet' | 'turbofan' | 'turboprop';
export type InputKey = 'M0' | 'pic' | 'pif' | 'alpha' | 'Tt4' | 'h' | 'ab' | 'Tt7' | 'mix' | 'tt' | 'etaProp' | 'mdot' | FigKey;
/** Control values. h is the altitude in km; ab is an option switch, 0 off or 1 on; mdot (kg/s) sizes the engine. */
export type Inputs = Partial<Record<InputKey, number>> & { M0: number; Tt4: number; h: number };

/**
 * A built engine in flight: where it flies (h in km), its throttle, its afterburner if it has one (Tt7, or 0 when off)
 * and, when set, its compressor's limit on πc.
 */
export interface FlyInputs { M0: number; h: number; Tt4: number; Tt7?: number; picMax?: number }

export type LensId = 'anatomy' | 'cycle' | 'perf';
export type ChartKey = 'F' | 'S' | 'etaT' | 'etaP';
export type ViewId = 'iso' | 'below';

export interface Control {
  k: InputKey;
  label: Rich;
  min: number;
  max: number;
  step: number;
  /** decimals shown */
  digits: number;
  unit?: string;
  /** a short line under the slider, from the current inputs */
  note?: (i: Inputs) => string;
  /** an optional component (min 0, max 1): added and removed from the item chips, not a slider */
  toggle?: true;
  /** a component this one needs: adding it adds that one, removing that one removes it (afterburner → mixer) */
  requires?: InputKey;
  /** shown only when this holds */
  when?: (i: Inputs) => boolean;
  /** the option that adds this control, e.g. Tt7 comes with the afterburner */
  adds?: InputKey;
  /** a component figure of the real cycle: shown in Real mode only, in the Components group */
  fig?: true;
}

export interface Scene {
  /** part the view centers on; the others fade */
  focus?: string;
  /** 0 assembled … 1 fully exploded */
  explode?: number;
  hide?: string[];
  view?: ViewId;
  inset?: 'ts' | 'sweep' | 'flight';
  /** what the flight charts show: thrust and S against M0, the throttle hook, or the operating line */
  flight?: 'envelope' | 'throttle' | 'line';
  /** T–s stations to light: [from, to] */
  lit?: [Station, Station];
  sweep?: InputKey;
  charts?: ChartKey[];
}

/** A key–value row: [label (rich), value]. */
export type Row = [Rich, string];

/** Ideal: every component perfect. Real: the component losses of Mattingly ch. 7. */
export type CycleMode = 'ideal' | 'real';

/** What an item's rows may ask besides the result: the mode, and the cycle again with some inputs changed. */
export interface Ctx {
  real: boolean;
  again: (over: Partial<Inputs>) => CycleResult;
  /** in flight, where the engine settles: πc, the corrected air flow over the design one, and a turbofan's πf and α */
  op?: { pic: number; mc2: number; fan?: { pif: number; alpha: number }; prop?: { tt: number; etaProp: number } };
}

export interface Item {
  id: string;
  /** chip text when it differs from the title */
  chip?: string;
  /** an item names a part (title and text come from the part) or carries its own */
  part?: string;
  title?: string;
  body?: Rich;
  /** what the real cycle changes in this step, shown under the body in Real mode */
  real?: Rich;
  kv?: (r: CycleResult, i: Inputs, x: Ctx) => Row[];
  scene: Scene;
  /** shown only when this holds, e.g. the dry Brayton item only with the afterburner off */
  when?: (i: Inputs) => boolean;
  /** the option (a toggle control) that adds this item: hidden until that component is added */
  adds?: InputKey;
  /** about choosing the engine: hidden while a built one flies */
  design?: true;
  /** about flying a built engine: shown only then */
  flight?: true;
}

/** Whether a control or an item applies to the current inputs (and, for an item, to an engine in flight). */
export const shown = (x: { when?: (i: Inputs) => boolean; adds?: InputKey; design?: true; flight?: true }, i: Inputs, flying = false): boolean =>
  (!x.adds || i[x.adds] === 1) && (!x.when || x.when(i)) && !(flying ? x.design : x.flight);

export interface Lens {
  id: LensId;
  name: string;
  items: Item[];
}

export interface PartInfo {
  name: string;
  /** label in the 3D callouts */
  short: string;
  text: Rich;
  /** stations the part spans, for its temperature */
  stations?: [Station, Station];
}

export interface Engine {
  id: EngineId;
  name: string;
  /** the ideal cycle */
  cycle: Cycle;
  /** the real cycle, with the component figures given */
  real: (i: CycleInputs, fig: Figures) => CycleResult;
  /** off-design, where this engine has it: which designs can fly, and one in flight */
  fly?: { can: (i: Inputs) => boolean; run: (design: CycleInputs & { P0: number }, flight: Flight, fig: Figures, limits?: Limits) => FlyResult };
  /** typical figures of this engine's installation (Mattingly Table 6-2, level 4) */
  figures: Figures;
  controls: Control[];
  defaults: Inputs;
  /** defaults that differ in the real cycle (the hot gas expands differently) */
  realDefaults?: Partial<Inputs>;
  /** every part any configuration can show; the 3D model says which ones it built */
  parts: Record<string, PartInfo>;
  lenses: Lens[];
}

export interface Term {
  name: string;
  def: string;
  /** a sub-part tag in the 3D model; parts are not listed among the symbols */
  tag?: true;
}

export type Block = Rich | { head?: string[]; table: Rich[][] } | { list: Rich[] };

export interface TheorySection {
  id: string;
  title: string;
  body: Block[];
  /** links into the engines: [route without '#/', label] */
  see?: [string, string][];
}

export interface Source {
  /** citation; italics with _…_ */
  ref: string;
  url?: string;
  what: [string, string][];
}

export type Messages = Record<Reason, string>;
