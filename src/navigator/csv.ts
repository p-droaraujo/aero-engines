import { shown, type Control, type CycleMode, type Engine, type FlyInputs, type Inputs } from '../content';
import type { CycleResult, Figures, FlyResult } from '../physics';
import { inEffect, picLimit } from './cycle';
import { cv, quantityOfUnit, unitOf, units, type Quantity } from '../lib/units';

/**
 * A value for the CSV, in the shown unit system: SI with the given decimals, imperial to 6 significant
 * digits (converted values have no round decimals to keep).
 */
export const csvNum = (q: Quantity, x: number, d: number): string =>
  units.sys === 'si' ? cv(q, x).toFixed(d) : String(+cv(q, x).toPrecision(6));
/** A file name for the shown unit system: imperial files say so. */
export const csvFile = (base: string): string => `${base}${units.sys === 'imp' ? '-imp' : ''}.csv`;

/**
 * CSV of the current design: inputs, total temperature per station, results, in the shown units.
 * Always '.' as the decimal mark and ',' as the separator, whatever the UI language,
 * so spreadsheets and scripts read it the same way.
 */
/** Thrust [N] and fuel flow [kg/h] of an engine of air flow ṁ0 [kg/s]: F = ṁ0·F/ṁ0, ṁf = S·F. */
export function absolute(r: CycleResult, mdot: number): { F: number; mf: number } {
  const F = mdot * r.F;
  return { F, mf: r.S * 1e-6 * F * 3600 };
}

/** An engine in flight: where it flies and how it runs there. */
export interface InFlight { f: FlyInputs; op: FlyResult }
/** What the built engine settles at has no round value: kept to 5 significant digits. */
const settled = (i: Inputs, x: InFlight | null): Inputs => {
  if (!x) return i;
  const now = inEffect(i, x.f, x.op);
  for (const k of ['Tt4', 'pic', 'mdot', ...(x.op.fan ? ['pif', 'alpha'] as const : []), ...(x.op.prop ? ['tt', 'etaProp'] as const : [])] as const) now[k] = +now[k]!.toPrecision(5);
  return now;
};

/** In flight the inputs are the values in effect, and the design follows them as design_*. */
export function toCsv(e: Engine, design: Inputs, r: CycleResult, m: CycleMode = 'ideal', fig: Figures = e.figures, x: InFlight | null = null): string {
  const i = settled(design, x);
  const rows: (string | number)[][] = [['quantity', 'value', 'unit']];
  rows.push(['engine', e.name, ''], ['model', m === 'real' ? 'real cycle, component losses (ISA atmosphere)' : 'ideal cycle (ISA atmosphere)', '']);
  if (m === 'real') {
    // the gas on each side of the burner; the figures follow as inputs
    rows.push(['gamma_c', fig.gc.gamma, ''], ['cp_c', csvNum('s', fig.gc.cp, 0), unitOf('s')], ['gamma_t', fig.gt.gamma, ''], ['cp_t', csvNum('s', fig.gt.cp, 0), unitOf('s')]);
  }
  if (x) rows.push(['mode', 'off-design: a fixed engine in flight', '']);
  const input = (c: Control, v: number | undefined, name: string = c.k) => {
    const q = quantityOfUnit(c.unit);
    rows.push(q && v !== undefined ? [name, units.sys === 'si' ? v : csvNum(q, v, 0), unitOf(q)] : [name, v ?? '', c.unit ?? '']);
  };
  for (const c of e.controls) if (shown(c, i) && (!c.fig || m === 'real')) input(c, i[c.k]);
  if (x) {
    for (const c of e.controls) if (shown(c, design) && !c.fig) input(c, design[c.k], `design_${c.k}`);
    rows.push(['pic_limit', picLimit(design, x.f), '']);
  }
  rows.push(['T0', csvNum('T', r.T0, 2), unitOf('T')]);
  for (const s of r.stations) rows.push([`Tt${s}`, csvNum('T', s === 0 ? r.T0 * r.tr : (r.T[s] ?? 0), 1), unitOf('T')]);
  const v = (x: number, d: number) => (r.ok ? x.toFixed(d) : '');
  const q = (k: Quantity, x: number, d: number): [string, string] => [r.ok ? csvNum(k, x, d) : '', unitOf(k)];
  const a = absolute(r, i.mdot ?? 0);
  rows.push(
    ['F/m0', ...q('Fs', r.F, 1)], ['S', ...q('S', r.S, 2)], ['f', v(r.f, 5), ''],
    ['etaT', v(r.etaT * 100, 2), '%'], ['etaP', v(r.etaP * 100, 2), '%'],
    ['V0', ...q('V', r.V0, 1)], ['V9', ...q('V', r.V9, 1)],
    ['F', ...q('F', a.F, 3)], ['mf', ...q('mf', a.mf, 1)], ['status', r.why ?? 'ok', ''],
  );
  // quote any cell that holds the separator, a quote or a line break (RFC 4180)
  const cell = (x: string | number) => (/[",\n]/.test(String(x)) ? `"${String(x).replace(/"/g, '""')}"` : String(x));
  return rows.map((x) => x.map(cell).join(',')).join('\n') + '\n';
}

export function csvFileName(e: Engine, i: Inputs, m: CycleMode = 'ideal', x: InFlight | null = null): string {
  if (x) return csvFile(`${e.id}-${m === 'real' ? 'real-' : ''}fly_M0${x.f.M0}_h${x.f.h}_Tt4${x.f.Tt4}`);
  return csvFile(`${e.id}-${m === 'real' ? 'real-' : ''}${e.controls.filter((c) => shown(c, i)).map((c) => `${c.k}${i[c.k]}`).join('_')}`);
}
