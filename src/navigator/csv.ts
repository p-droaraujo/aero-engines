import { shown, type Engine, type Inputs } from '../content';
import type { CycleResult } from '../physics';

/**
 * CSV of the current design: inputs, total temperature per station, results.
 * Always '.' as the decimal mark and ',' as the separator, whatever the UI language,
 * so spreadsheets and scripts read it the same way.
 */
/** Thrust [N] and fuel flow [kg/h] of an engine of air flow ṁ0 [kg/s]: F = ṁ0·F/ṁ0, ṁf = S·F. */
export function absolute(r: CycleResult, mdot: number): { F: number; mf: number } {
  const F = mdot * r.F;
  return { F, mf: r.S * 1e-6 * F * 3600 };
}

export function toCsv(e: Engine, i: Inputs, r: CycleResult): string {
  const rows: (string | number)[][] = [['quantity', 'value', 'unit']];
  rows.push(['engine', e.name, ''], ['model', 'ideal cycle (ISA atmosphere)', '']);
  for (const c of e.controls) if (shown(c, i)) rows.push([c.k, i[c.k] ?? '', c.unit ?? '']);
  rows.push(['T0', r.T0.toFixed(2), 'K']);
  for (const s of r.stations) rows.push([`Tt${s}`, (s === 0 ? r.T0 * r.tr : (r.T[s] ?? 0)).toFixed(1), 'K']);
  const v = (x: number, d: number) => (r.ok ? x.toFixed(d) : '');
  rows.push(
    ['F/m0', v(r.F, 1), 'N·s/kg'], ['S', v(r.S, 2), 'mg/(N·s)'], ['f', v(r.f, 5), ''],
    ['etaT', v(r.etaT * 100, 2), '%'], ['etaP', v(r.etaP * 100, 2), '%'],
    ['V0', v(r.V0, 1), 'm/s'], ['V9', v(r.V9, 1), 'm/s'],
    ['F', v(absolute(r, i.mdot ?? 0).F / 1000, 3), 'kN'], ['mf', v(absolute(r, i.mdot ?? 0).mf, 1), 'kg/h'], ['status', r.why ?? 'ok', ''],
  );
  // quote any cell that holds the separator, a quote or a line break (RFC 4180)
  const cell = (x: string | number) => (/[",\n]/.test(String(x)) ? `"${String(x).replace(/"/g, '""')}"` : String(x));
  return rows.map((x) => x.map(cell).join(',')).join('\n') + '\n';
}

export function csvFileName(e: Engine, i: Inputs): string {
  return `${e.id}-${e.controls.filter((c) => shown(c, i)).map((c) => `${c.k}${i[c.k]}`).join('_')}.csv`;
}
