import type * as THREE from 'three';
import type { CycleResult } from '../../../physics';
import type { Part } from './kit';

/** A built engine model. 1 unit ≈ 0.23 m (a J85-class casing radius ≈ 1). */
export interface BuiltEngine {
  id: string;
  /** root group, centered on x */
  engine: THREE.Group;
  parts: Record<string, Part>;
  /** modules that line up along the axis when exploded, in flow order */
  axis: string[];
  /** overall length */
  L: number;
  annulus: (x: number) => [number, number];
  /** flow tables along x: total temperature and gas speed */
  tables: (r: CycleResult) => { temps: [number, number][]; speed: [number, number][] };
  /** a second stream around the core (turbofan): a share of the flow particles takes it */
  bypass?: {
    share: number;
    annulus: (x: number) => [number, number];
    tables: (r: CycleResult) => { temps: [number, number][]; speed: [number, number][] };
  };
  rotors: THREE.Group[];
  /** every glossary tag used on a mesh (checked against the glossary in tests) */
  tags: Set<string>;
}

/** The free stream starts UPS before the inlet and the jet ends DNS after the nozzle. */
export const UPS = 2.6;
export const DNS = 3.2;
