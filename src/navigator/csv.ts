import { shown, type CycleMode, type Engine, type Inputs } from '../content';
import type { CycleResult, Figures } from '../physics';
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

export function toCsv(e: Engine, i: Inputs, r: CycleResult, m: CycleMode = 'ideal', fig: Figures = e.figures): string {
  const rows: (string | number)[][] = [['quantity', 'value', 'unit']];
  rows.push(['engine', e.name, ''], ['model', m === 'real' ? 'real cycle, component losses (ISA atmosphere)' : 'ideal cycle (ISA atmosphere)', '']);
  if (m === 'real') {
    // the component figures, then the gas on each side of the burner
    for (const [k, v] of Object.entries(fig)) if (typeof v === 'number') rows.push([k, v, '']);
    rows.push(['gamma_c', fig.gc.gamma, ''], ['cp_c', csvNum('s', fig.gc.cp, 0), unitOf('s')], ['gamma_t', fig.gt.gamma, ''], ['cp_t', csvNum('s', fig.gt.cp, 0), unitOf('s')]);
  }
  for (const c of e.controls) {
    if (!shown(c, i)) continue;
    const q = quantityOfUnit(c.unit), x = i[c.k];
    rows.push(q && x !== undefined ? [c.k, units.sys === 'si' ? x : csvNum(q, x, 0), unitOf(q)] : [c.k, x ?? '', c.unit ?? '']);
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

export function csvFileName(e: Engine, i: Inputs, m: CycleMode = 'ideal'): string {
  return csvFile(`${e.id}-${m === 'real' ? 'real-' : ''}${e.controls.filter((c) => shown(c, i)).map((c) => `${c.k}${i[c.k]}`).join('_')}`);
}
