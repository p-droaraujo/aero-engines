import { fmt, NB } from './format';

/**
 * SI or imperial, for what the reader sees. The physics, the store, the URL and the CSV stay SI;
 * only the display converts. Every quantity here converts by a factor (K → °R too: both scales
 * start at absolute zero), so a value goes there and back exactly.
 */
export type UnitSystem = 'si' | 'imp';

/** The quantities the app shows, each in the SI unit the app computes it in. */
export type Quantity =
  | 'T' //    K
  | 'h' //    km
  | 'V' //    m/s
  | 'Fs' //   N·s/kg, specific thrust
  | 'S' //    mg/(N·s)
  | 'F' //    N, thrust
  | 'mdot' // kg/s
  | 'mf' //   kg/h
  | 's' //    J/(kg·K), entropy
  | 'P' //    kW/(kg/s), shaft power per air flow
  | 'q' //    kJ/kg, heat per mass
  | 'H' //    MJ/kg, fuel heating value
  | 'L'; //   K/km, temperature lapse rate

const LBM = 0.45359237; // kg
const LBF = 4.4482216152605; // N
const FT = 0.3048; // m
const BTU = 1055.05585262; // J (International Table)
const HP = 0.745699872; // kW

interface Unit { u: string; k: number; d: number }
/** [SI as shown, imperial]: unit, factor from the app's SI value, default digits */
const UNITS: Record<Quantity, [Unit, Unit]> = {
  T: [{ u: 'K', k: 1, d: 0 }, { u: '°R', k: 1.8, d: 0 }],
  h: [{ u: 'km', k: 1, d: 1 }, { u: 'kft', k: 1 / FT, d: 1 }],
  V: [{ u: 'm/s', k: 1, d: 0 }, { u: 'ft/s', k: 1 / FT, d: 0 }],
  Fs: [{ u: 'N·s/kg', k: 1, d: 0 }, { u: 'lbf·s/lbm', k: LBM / LBF, d: 1 }],
  S: [{ u: 'mg/(N·s)', k: 1, d: 1 }, { u: 'lbm/(lbf·h)', k: (1e-6 * 3600 * LBF) / LBM, d: 3 }],
  F: [{ u: 'kN', k: 1e-3, d: 1 }, { u: 'lbf', k: 1 / LBF, d: 0 }],
  mdot: [{ u: 'kg/s', k: 1, d: 1 }, { u: 'lbm/s', k: 1 / LBM, d: 1 }],
  mf: [{ u: 'kg/h', k: 1, d: 0 }, { u: 'lbm/h', k: 1 / LBM, d: 0 }],
  s: [{ u: 'J/(kg·K)', k: 1, d: 0 }, { u: 'BTU/(lbm·°R)', k: LBM / (BTU * 1.8), d: 3 }],
  P: [{ u: 'kW/(kg/s)', k: 1, d: 0 }, { u: 'hp/(lbm/s)', k: LBM / HP, d: 0 }],
  q: [{ u: 'kJ/kg', k: 1, d: 0 }, { u: 'BTU/lbm', k: (1000 * LBM) / BTU, d: 0 }],
  H: [{ u: 'MJ/kg', k: 1, d: 1 }, { u: 'BTU/lbm', k: (1e6 * LBM) / BTU, d: 0 }],
  L: [{ u: 'K/km', k: 1, d: 1 }, { u: '°R/kft', k: 1.8 * FT, d: 2 }],
};

/** The live system, read by every formatter; set by the shell (like the UI strings). */
export const units: { sys: UnitSystem } = { sys: 'si' };

const def = (q: Quantity): Unit => UNITS[q][units.sys === 'si' ? 0 : 1];

/** A value in the app's SI unit, in the shown system. */
export const cv = (q: Quantity, x: number): number => x * def(q).k;
/** A shown value back to the app's SI unit. */
export const back = (q: Quantity, y: number): number => y / def(q).k;
/** The shown unit's symbol. */
export const unitOf = (q: Quantity): string => def(q).u;
/** Digits for a shown value: the caller's (SI) choice, or the imperial default. */
export const digitsOf = (q: Quantity, si?: number): number => (units.sys === 'si' && si !== undefined ? si : def(q).d);
/** The number alone, converted and formatted. */
export const fv = (q: Quantity, x: number, si?: number): string => fmt(cv(q, x), digitsOf(q, si));
/** The number and its unit, e.g. "1,670 K" or "3,006 °R". */
export const fq = (q: Quantity, x: number, si?: number): string => `${fv(q, x, si)}${NB}${unitOf(q)}`;

/** The quantity behind a control's SI unit, if it has one that converts. */
export function quantityOfUnit(u: string | undefined): Quantity | null {
  return u === 'K' ? 'T' : u === 'km' ? 'h' : u === 'kg/s' ? 'mdot' : null;
}

/**
 * Values in prose, written in the content as {{Q:x}} or {{Q:x:d}}: Q a quantity, x its SI value
 * with '.' as the decimal mark, d the digits in SI. Shown as fq() shows them, in the live system.
 */
export const QTEXT = /\{\{(\w+):(-?[\d.]+)(?::(\d))?\}\}/g;
export const qtext = (s: string): string =>
  s.replace(QTEXT, (m, q: string, x: string, d?: string) => (q in UNITS ? fq(q as Quantity, Number(x), d === undefined ? undefined : Number(d)) : m));

/** The factors, for tests. */
export const factorOf = (q: Quantity, sys: UnitSystem): number => UNITS[q][sys === 'si' ? 0 : 1].k;
export const QUANTITIES = Object.keys(UNITS) as Quantity[];
