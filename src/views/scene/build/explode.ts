import type { Part } from './kit';

export const GAP = 1.0; // final gap between modules along the axis
export const VGAP = 0.45; // final gap for the casing (up) and the shaft (down)

export const smooth = (t: number) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };

/**
 * Exploded layout. Modules move along the axis in order. Each first clears its bounding-box overlap
 * with the previous one (done by e = 0.35), then the gap grows to GAP at e = 1. The casing lifts and
 * the shaft drops by just enough to clear the core. The combustor stays put.
 * Returns [dx, dy] per part.
 */
export function explodeOffsets(parts: Record<string, Part>, axis: string[], e: number): Record<string, [number, number]> {
  const k = smooth(e / 0.35), o: Record<string, [number, number]> = {}, acc = [0];
  for (let i = 1; i < axis.length; i++) acc.push(acc[i - 1]! + Math.max(0, parts[axis[i - 1]!]!.box.max.x - parts[axis[i]!]!.box.min.x) * k + GAP * e);
  const mid = acc[Math.max(0, axis.indexOf('burner'))]!;
  axis.forEach((id, i) => { o[id] = [acc[i]! - mid, 0]; });
  const top = Math.max(...axis.map((id) => parts[id]!.box.max.y)), bot = Math.min(...axis.map((id) => parts[id]!.box.min.y));
  if (parts.casing) o.casing = [0, (top - parts.casing.box.min.y) * k + VGAP * e];
  if (parts.shaft) o.shaft = [0, -((parts.shaft.box.max.y - bot) * k + VGAP * e)];
  return o;
}
