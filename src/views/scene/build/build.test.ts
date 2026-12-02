/** The 3D models against Content: tags light glossary terms, parts match, the exploded view never collides. */
import { describe, expect, it } from 'vitest';
import { ENGINES, GLOSSARY } from '../../../content';
import { drawnStages } from '../../../physics';
import fc from 'fast-check';
import { explodeOffsets } from './explode';
import { buildRamjet } from './ramjet';
import { buildTurbojet } from './turbojet';
import { buildTurbofan } from './turbofan';
import { buildTurboprop } from './turboprop';

const models = { ramjet: buildRamjet(), turbojet: buildTurbojet(drawnStages(10)), afterburning: buildTurbojet(drawnStages(10), true), turbofan: buildTurbofan(drawnStages(24 / 1.8)),
  mixed: buildTurbofan(drawnStages(24 / 3.5), { alpha: 1.5, mix: true, ab: false }),
  fighter: buildTurbofan(drawnStages(20 / 4), { alpha: 0.5, mix: true, ab: true }),
  airliner: buildTurbofan(drawnStages(40 / 1.5), { alpha: 12, mix: false, ab: false }),
  turboprop: buildTurboprop(drawnStages(15)) };
type ModelId = keyof typeof models;

describe('3D models', () => {
  it.each(Object.entries(models))('%s: every mesh tag is a glossary term marked as a sub-part', (_id, m) => {
    for (const tag of m.tags) expect(GLOSSARY[tag]?.tag, tag).toBe(true);
  });

  it('every glossary sub-part term exists on some model', () => {
    const all = new Set(Object.values(models).flatMap((m) => [...m.tags]));
    const missing = Object.entries(GLOSSARY).filter(([k, g]) => g.tag && !all.has(k)).map(([k]) => k);
    expect(missing).toEqual([]);
  });

  it.each(Object.entries(models))('%s: model parts and axis are content parts', (_id, m) => {
    const content = ENGINES[m.id as keyof typeof ENGINES].parts;
    for (const p of [...Object.keys(m.parts), ...m.axis]) expect(content[p], p).toBeDefined();
    for (const a of m.axis) expect(m.parts[a], a).toBeDefined();
  });

  it('every turbojet content part is built by the dry or the afterburning model', () => {
    const built = new Set([...Object.keys(models.turbojet.parts), ...Object.keys(models.afterburning.parts)]);
    expect(Object.keys(ENGINES.turbojet.parts).filter((p) => !built.has(p))).toEqual([]);
    expect(Object.keys(ENGINES.ramjet.parts).sort()).toEqual(Object.keys(models.ramjet.parts).sort());
    expect(Object.keys(ENGINES.turboprop.parts).sort()).toEqual(Object.keys(models.turboprop.parts).sort());
    const tf = new Set([...Object.keys(models.turbofan.parts), ...Object.keys(models.fighter.parts)]);
    expect(Object.keys(ENGINES.turbofan.parts).filter((p) => !tf.has(p))).toEqual([]);
  });

  it.each([1, 1.5, 4, 10, 25, 40])('turbojet and turbofan build for a core πc = %d', (pic) => {
    for (const m of [buildTurbojet(drawnStages(pic)), buildTurbojet(drawnStages(pic), true), buildTurbofan(drawnStages(pic)), buildTurbofan(drawnStages(pic), { alpha: 0.25, mix: true, ab: true }), buildTurbofan(drawnStages(pic), { alpha: 12, mix: true, ab: false }), buildTurboprop(drawnStages(pic))]) {
      for (const p of Object.values(m.parts)) expect(p.box.isEmpty(), `${m.id} ${p.id}`).toBe(false);
    }
  });

  /** overlap along x between consecutive axis modules, after the exploded offsets */
  const overlaps = (id: ModelId, e: number) => {
    const m = models[id], axis = m.axis, o = explodeOffsets(m.parts, axis, e);
    return axis.slice(1).map((a, i) => {
      const prev = axis[i]!;
      return m.parts[prev]!.box.max.x + o[prev]![0] - (m.parts[a]!.box.min.x + o[a]![0]);
    });
  };

  it.each(['ramjet', 'turbojet', 'afterburning', 'turbofan', 'mixed', 'fighter', 'airliner', 'turboprop'] as const)('%s: from e = 0.35 on, exploded modules never overlap along the axis', (id) =>
    fc.assert(fc.property(fc.double({ min: 0.35, max: 1, noNaN: true }), (e) => overlaps(id, e).every((d) => d <= 1e-9)), { numRuns: 500 }));

  it.each(['ramjet', 'turbojet', 'afterburning', 'turbofan', 'mixed', 'fighter', 'airliner', 'turboprop'] as const)('%s: before that, the overlap only shrinks as e grows', (id) =>
    fc.assert(fc.property(fc.double({ min: 0, max: 0.35, noNaN: true }), fc.double({ min: 0, max: 0.35, noNaN: true }), (a, b) => {
      const [lo, hi] = a < b ? [a, b] : [b, a];
      const A = overlaps(id, lo), B = overlaps(id, hi);
      return B.every((d, i) => d <= A[i]! + 1e-9);
    }), { numRuns: 500 }));

  it.each(['turbojet', 'afterburning', 'turbofan', 'mixed', 'fighter', 'airliner', 'turboprop'] as const)('%s: casing and shaft clear the core once exploded', (id) => {
    const m = models[id], axis = m.axis, o = explodeOffsets(m.parts, axis, 0.35);
    const top = Math.max(...axis.map((id) => m.parts[id]!.box.max.y)), bot = Math.min(...axis.map((id) => m.parts[id]!.box.min.y));
    expect(m.parts.casing!.box.min.y + o.casing![1]).toBeGreaterThanOrEqual(top - 1e-9);
    expect(m.parts.shaft!.box.max.y + o.shaft![1]).toBeLessThanOrEqual(bot + 1e-9);
  });
});
