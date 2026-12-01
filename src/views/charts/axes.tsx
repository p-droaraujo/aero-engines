import { createContext, useContext } from 'react';
import { fmt } from '../../lib/format';

/**
 * Shared chart frame: one axis each, recessive grid, ticks in text ink (design sheet, dataviz rules).
 * Charts draw at the real pixel width of their panel, so a larger panel gives the plot more room
 * while text keeps its size.
 */
export const W0 = 336;
export const ChartWidth = createContext(W0);
export const useChartWidth = () => useContext(ChartWidth);
/** chart height grows with the width, from its base height at W0 */
export const scaleH = (base: number, w: number) => Math.round(base * Math.sqrt(w / W0));
export const PADL = 40;
export const PADR = 10;

/** A round tick step: 1, 2 or 5 × 10^n, giving about n ticks over the span. */
export function niceStep(span: number, n: number): number {
  const raw = span / n, m = 10 ** Math.floor(Math.log10(raw)), f = raw / m;
  return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * m;
}

export function ticks(min: number, max: number, n: number): number[] {
  const s = niceStep(max - min, n), out: number[] = [];
  for (let v = Math.ceil(min / s) * s; v <= max + 1e-9; v += s) out.push(+v.toFixed(6));
  return out;
}

export function Axes({ w, h, xt, yt, sx, sy, xd = 0 }: { w: number; h: number; xt: number[]; yt: number[]; sx: (v: number) => number; sy: (v: number) => number; xd?: number }) {
  return (
    <g>
      <line className="ax" x1={PADL} y1={h} x2={w - PADR} y2={h} />
      <line className="ax" x1={PADL} y1={6} x2={PADL} y2={h} />
      {yt.map((v) => (
        <g key={`y${v}`}>
          <line className="gr" x1={PADL} x2={w - PADR} y1={sy(v)} y2={sy(v)} />
          <text className="tick" x={PADL - 5} y={sy(v) + 3} textAnchor="end">{fmt(v)}</text>
        </g>
      ))}
      {xt.map((v) => (
        <text key={`x${v}`} className="tick" x={sx(v)} y={h + 12} textAnchor="middle">{fmt(v, xd)}</text>
      ))}
    </g>
  );
}
