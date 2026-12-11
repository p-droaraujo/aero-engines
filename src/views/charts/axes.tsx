import { createContext, useContext } from 'react';
import { fmt } from '../../lib/format';

/**
 * Shared chart frame: one axis each, recessive grid, ticks in text ink.
 * Charts draw at the real pixel width of their panel, so a larger panel gives the plot more room
 * while text keeps its size.
 */
export const W0 = 336;
/** the chart panel's inner size: width, and the height to share between its charts (null: natural) */
export const ChartBox = createContext<{ w: number; h: number | null }>({ w: W0, h: null });
export const useChartBox = () => useContext(ChartBox);
/** text above a chart (title + units) and below it (x tick labels), in px */
export const HEAD = 34;
export const FOOT = 18;
/** Plot height: natural (base, growing gently with width), or its share of the panel's height. */
export function plotH(base: number, box: { w: number; h: number | null }, n = 1): number {
  if (box.h === null) return Math.round(base * Math.sqrt(box.w / W0));
  return Math.max(60, Math.floor(box.h / n - HEAD - FOOT));
}
export const PADL = 40;
export const PADR = 10;

/** A round tick step: 1, 2 or 5 × 10^n, giving about n ticks over the span. */
export function niceStep(span: number, n: number): number {
  const raw = span / n, m = 10 ** Math.floor(Math.log10(raw)), f = raw / m;
  return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * m;
}

/** Decimals that show every tick of a step apart: 0.5 needs one, 0.05 two, 2 none. */
export const stepDigits = (step: number): number => Math.max(0, -Math.floor(Math.log10(step) + 1e-9));

export function ticks(min: number, max: number, n: number): number[] {
  const s = niceStep(max - min, n), out: number[] = [];
  for (let v = Math.ceil(min / s) * s; v <= max + 1e-9; v += s) out.push(+v.toFixed(6));
  return out;
}

export function Axes({ w, h, xt, yt, sx, sy, xd = 0, yd = 0 }: { w: number; h: number; xt: number[]; yt: number[]; sx: (v: number) => number; sy: (v: number) => number; xd?: number; yd?: number }) {
  return (
    <g>
      <line className="ax" x1={PADL} y1={h} x2={w - PADR} y2={h} />
      <line className="ax" x1={PADL} y1={6} x2={PADL} y2={h} />
      {yt.map((v) => (
        <g key={`y${v}`}>
          <line className="gr" x1={PADL} x2={w - PADR} y1={sy(v)} y2={sy(v)} />
          <text className="tick" x={PADL - 5} y={sy(v) + 3} textAnchor="end">{fmt(v, yd)}</text>
        </g>
      ))}
      {xt.map((v) => (
        <text key={`x${v}`} className="tick" x={sx(v)} y={h + 12} textAnchor="middle">{fmt(v, xd)}</text>
      ))}
    </g>
  );
}
