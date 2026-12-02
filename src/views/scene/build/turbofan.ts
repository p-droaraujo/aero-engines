import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { speedOfSound, turbineStages, type CycleResult } from '../../../physics';
import { Kit, annulusOf, inCut, radialAt, tube } from './kit';
import { DNS, UPS, type BuiltEngine } from './types';

/** Low-pressure turbine stages that drive the fan (kept equal to the content's count). */
const NLPT = 3;

/**
 * Two-spool, separate-exhaust turbofan, CFM56-class proportions: spinner + wide-chord fan · splitter ·
 * outlet guide vanes in the bypass duct · n-stage core compressor · annular combustor · HP turbine ·
 * LP turbine · core nozzle and tail cone; nacelle with the fan nozzle at its end.
 */
export function buildTurbofan(n: number): BuiltEngine {
  const K = new Kit();
  const nt = turbineStages(n), pitch = 0.24;
  const x = {} as Record<'F' | 'S' | 'O' | 'c0' | 'c1' | 'd1' | 'b1' | 't1' | 't2' | 'e1' | 'B', number>;
  x.F = 0.75; x.S = 1.05; x.O = 1.4; x.c0 = 1.35; x.c1 = x.c0 + n * pitch + 0.1; x.d1 = x.c1 + 0.3; x.b1 = x.d1 + 1.1;
  x.t1 = x.b1 + nt * 0.3 + 0.05; x.t2 = x.t1 + NLPT * 0.32 + 0.05; x.e1 = x.t2 + 0.9; x.B = x.d1 + 0.6;
  const L = x.e1 + 0.45;
  // core stream tube [x, hub, tip]: through the fan root, the compressor, the combustor and the turbines
  const annulus = annulusOf([[0, 0, 0.82], [x.F - 0.2, 0.36, 0.84], [x.F, 0.42, 0.84], [x.S, 0.5, 0.8], [x.c0, 0.52, 0.78], [x.c1, 0.6, 0.68],
    [x.d1, 0.58, 0.74], [x.b1 - 0.2, 0.58, 0.74], [x.b1, 0.55, 0.72], [x.t1, 0.52, 0.76], [x.t2, 0.48, 0.86], [x.e1 - 0.3, 0.3, 0.72], [x.e1, 0.18, 0.66], [L, 0, 0.62]]);
  // bypass stream: around the core, from upstream of the fan to well after the fan nozzle
  const bypassAnnulus = annulusOf([[-UPS, 0.86, 1.38], [0, 0.86, 1.44], [x.F, 0.86, 1.44], [x.S, 0.88, 1.45], [x.O, 0.97, 1.45], [x.c1, 1.0, 1.38],
    [x.B, 0.94, 1.22], [x.B + 0.8, 0.9, 1.17], [L + DNS, 0.86, 1.12]]);

  const P = {
    fan: K.part('fan', [x.F, 1.55, 0]),
    comp: K.part('comp', [(x.c0 + x.c1) / 2, 0.85, 0]),
    burner: K.part('burner', [(x.d1 + x.b1) / 2, 0.85, 0]),
    turb: K.part('turb', [(x.b1 + x.t2) / 2, 0.9, 0]),
    exhaust: K.part('exhaust', [(x.t2 + x.e1) / 2, 0.85, 0]),
    shaft: K.part('shaft', [(x.c0 + x.t1) / 2, 0.14, 0]),
    casing: K.part('casing', [x.O + 0.4, 1.78, 0]),
  };
  const engine = new THREE.Group();
  for (const p of Object.values(P)) engine.add(p.group);

  /* ----- fan: spinner, disc, wide-chord blades (the LP spool) ----- */
  const fanRotor = new THREE.Group(); P.fan.group.add(fanRotor); P.fan.rotor = fanRotor;
  const fanMat = K.mat(P.fan, 'rotor', 0.1);
  K.tag = 'spinner';
  K.solid(P.fan, [[0.001, 0.12], [0.12, 0.22], [0.26, 0.42], [0.38, x.F - 0.1], [0.43, x.F + 0.12], [0.36, x.F + 0.12], [0.001, x.F + 0.12]], fanMat, { cut: false, seg: 56, parent: fanRotor });
  K.tag = 'fanblade';
  K.bladeRow(P.fan, fanRotor, x.F, 22, { hub: 0.42, tip: 1.44, cH: 0.3, cT: 0.42, bH: 0.45, bT: 1.15, camber: 0.07, t: 0.07 }, fanMat, false);
  K.tag = null;

  /* ----- core compressor: drum + alternating rotor and stator rows ----- */
  const compRotor = new THREE.Group(); P.comp.group.add(compRotor); P.comp.rotor = compRotor;
  const rotorMat = K.mat(P.comp, 'rotor', 0.25), statorMat = K.mat(P.comp, 'stator', 0.25);
  K.tag = 'rotor';
  const drum: [number, number][] = [];
  for (let i = 0; i <= 12; i++) { const xx = x.c0 + (x.c1 - x.c0) * i / 12; drum.push([annulus(xx)[0], xx]); }
  K.solid(P.comp, [...drum, [drum.at(-1)![0] - 0.05, x.c1], [drum[0]![0] - 0.05, x.c0]], rotorMat, { cut: false, seg: 56, parent: compRotor });
  for (let i = 0; i < n; i++) {
    const xr = x.c0 + 0.08 + i * pitch, xs = xr + 0.12, k = i / Math.max(1, n - 1);
    const [hr, tr] = annulus(xr), [hs, ts] = annulus(xs);
    K.tag = 'rotor'; K.bladeRow(P.comp, compRotor, xr, Math.round(20 + 14 * k), { hub: hr, tip: tr - 0.01, cH: 0.1 - 0.03 * k, cT: 0.1 - 0.03 * k, bH: 0.55, bT: 1.0, camber: 0.05, t: 0.09 }, rotorMat, false);
    K.tag = 'stator'; K.bladeRow(P.comp, P.comp.group, xs, Math.round(28 + 16 * k), { hub: hs + 0.01, tip: ts + 0.005, cH: 0.08 - 0.02 * k, cT: 0.08 - 0.02 * k, bH: -0.45, bT: -0.6, camber: -0.05, t: 0.08 }, statorMat, true);
  }

  /* ----- combustor: diffuser wall, liners, swirlers, dilution holes, fuel nozzles ----- */
  const a = x.d1 + 0.1, e = x.b1 - 0.05;
  const linerMat = K.mat(P.burner, 'static', 0.55), darkB = K.mat(P.burner, 'dark');
  K.tag = 'diffuser';
  K.solid(P.burner, [[0.6, x.c1], [0.58, x.d1], [0.54, x.d1], [0.56, x.c1]], K.mat(P.burner, 'static', 0.25));
  K.tag = 'liner';
  K.solid(P.burner, [[0.6, a], [0.78, a], [0.78, a + 0.03], [0.6, a + 0.03]], linerMat);
  K.solid(P.burner, [[0.78, a], [0.82, a + 0.12], [0.82, e - 0.25], [0.77, e], [0.75, e], [0.8, e - 0.25], [0.8, a + 0.12], [0.76, a + 0.03]], linerMat);
  K.solid(P.burner, [[0.6, a], [0.56, a + 0.12], [0.56, e - 0.25], [0.6, e], [0.62, e], [0.58, e - 0.25], [0.58, a + 0.12], [0.62, a + 0.03]], linerMat);
  K.tag = null;
  K.solid(P.burner, [[0.4, x.d1], [0.43, x.d1], [0.43, x.b1], [0.4, x.b1]], K.mat(P.burner, 'static'));
  K.tag = 'swirler';
  K.ringOf(P.burner, P.burner.group, new THREE.CylinderGeometry(0.045, 0.045, 0.045, 12).rotateZ(Math.PI / 2), 14, th => radialAt(a - 0.02, 0.69, th), darkB);
  K.tag = 'dilution';
  for (const [xh, rr] of [[a + 0.3, 0.825], [a + 0.6, 0.825], [a + 0.3, 0.555], [a + 0.6, 0.555]] as [number, number][]) {
    K.ringOf(P.burner, P.burner.group, new THREE.CylinderGeometry(0.024, 0.024, 0.012, 10), 24, th => radialAt(xh, rr, th), darkB, { edges: 0, phase: 0.13 });
  }
  const nozzleGs = [];
  for (let i = 0; i < 14; i++) {
    const th = (i / 14) * Math.PI * 2;
    if (inCut(th)) continue;
    const g = tube([new THREE.Vector3(a - 0.3, 0.98, 0), new THREE.Vector3(a - 0.28, 0.86, 0), new THREE.Vector3(a - 0.15, 0.73, 0), new THREE.Vector3(a - 0.04, 0.69, 0)], 0.018);
    nozzleGs.push(g.applyMatrix4(new THREE.Matrix4().makeRotationX(th)));
  }
  K.tag = 'fuelnozzle';
  K.mesh(P.burner, mergeGeometries(nozzleGs), darkB, P.burner.group, 0);

  /* ----- turbines: HP stages drive the compressor, LP stages drive the fan ----- */
  const turbRotor = new THREE.Group(); P.turb.group.add(turbRotor); P.turb.rotor = turbRotor;
  const tRot = K.mat(P.turb, 'rotor', 0.6), tSta = K.mat(P.turb, 'stator', 0.6), lRot = K.mat(P.turb, 'rotor', 0.4), lSta = K.mat(P.turb, 'stator', 0.4);
  const stage = (xv: number, lp: boolean) => {
    const xr = xv + (lp ? 0.15 : 0.14), [hv, tv] = annulus(xv), [hr, trr] = annulus(xr);
    K.tag = lp ? 'lpt' : 'ngv';
    K.bladeRow(P.turb, P.turb.group, xv, lp ? 40 : 30, { hub: hv, tip: tv, cH: 0.12, cT: 0.12, bH: 1.0, bT: 1.05, camber: 0.12, t: 0.14 }, lp ? lSta : tSta, true);
    K.solid(P.turb, [[tv, xv - 0.07], [tv + 0.03, xv - 0.07], [tv + 0.03, xv + 0.07], [tv, xv + 0.07]], lp ? lSta : tSta, { seg: 48 });
    K.tag = lp ? 'lpt' : 'turbrotor';
    K.bladeRow(P.turb, turbRotor, xr, lp ? 52 : 38, { hub: hr, tip: trr - 0.01, cH: 0.12, cT: 0.1, bH: -0.6, bT: -1.0, camber: -0.12, t: 0.13 }, lp ? lRot : tRot, false);
    K.solid(P.turb, [[0.1, xr - 0.06], [hr, xr - 0.06], [hr, xr + 0.06], [0.1, xr + 0.06]], lp ? lRot : tRot, { cut: false, seg: 56, parent: turbRotor });
  };
  for (let i = 0; i < nt; i++) stage(x.b1 + 0.08 + i * 0.3, false);
  for (let i = 0; i < NLPT; i++) stage(x.t1 + 0.05 + i * 0.32, true);

  /* ----- core nozzle: rear struts, tail cone, converging nozzle ----- */
  K.tag = null;
  K.bladeRow(P.exhaust, P.exhaust.group, x.t2 + 0.1, 8, { hub: 0.48, tip: 0.86, cH: 0.2, cT: 0.2, bH: 0, bT: 0, camber: 0, t: 0.16 }, K.mat(P.exhaust, 'stator', 0.4), true);
  K.tag = 'cone';
  K.solid(P.exhaust, [[0.48, x.t2], [0.46, x.t2 + 0.3], [0.2, x.e1], [0.001, L], [0.001, L - 0.04], [0.17, x.e1 - 0.02], [0.43, x.t2 + 0.3], [0.45, x.t2]], K.mat(P.exhaust, 'static', 0.4));
  K.tag = 'nozzle';
  K.solid(P.exhaust, [[0.86, x.t2], [0.93, x.t2], [0.9, x.t2 + 0.4], [0.7, x.e1], [0.66, x.e1], [0.86, x.t2 + 0.4]], K.mat(P.exhaust, 'static', 0.4));

  /* ----- shafts: LP inside HP, with bearings ----- */
  const shaftMat = K.mat(P.shaft, 'rotor'), brg = K.mat(P.shaft, 'dark');
  P.shaft.rotor = new THREE.Group(); P.shaft.group.add(P.shaft.rotor);
  K.tag = null;
  K.solid(P.shaft, [[0.001, x.F], [0.07, x.F], [0.07, x.t2], [0.001, x.t2]], shaftMat, { cut: false, seg: 32, parent: P.shaft.rotor });
  K.solid(P.shaft, [[0.1, x.c0 - 0.1], [0.16, x.c0 - 0.1], [0.16, x.t1], [0.1, x.t1]], shaftMat, { seg: 40, parent: P.shaft.rotor });
  K.tag = 'bearing';
  for (const [xb, r0] of [[x.F + 0.2, 0.07], [x.c0 - 0.05, 0.16], [x.t1 - 0.1, 0.16], [x.t2 - 0.1, 0.07]] as [number, number][]) {
    K.solid(P.shaft, [[r0, xb - 0.05], [r0 + 0.09, xb - 0.05], [r0 + 0.09, xb + 0.05], [r0, xb + 0.05]], brg, { seg: 40 });
  }

  /* ----- nacelle, splitter, outlet guide vanes, core cowl, fan nozzle, accessories ----- */
  const caseMat = K.mat(P.casing, 'static'), hw = K.mat(P.casing, 'dark');
  K.tag = null;   // nacelle: inlet lip, outer skin, fan case
  K.solid(P.casing, [[1.5, 0], [1.56, -0.05], [1.66, 0.06], [1.73, 0.55], [1.73, x.c1], [1.4, x.c1], [1.47, x.O], [1.48, x.F], [1.47, 0.12]], caseMat);
  K.tag = 'fannozzle';   // aft cowl: its trailing edge is the fan nozzle
  K.solid(P.casing, [[1.4, x.c1], [1.73, x.c1], [1.62, x.c1 + 0.4], [1.3, x.B], [1.24, x.B], [1.36, x.c1 + 0.4]], caseMat);
  K.tag = 'splitter';
  K.solid(P.casing, [[0.84, x.S], [0.89, x.S + 0.2], [0.97, x.O], [0.9, x.O], [0.86, x.S + 0.2]], K.mat(P.casing, 'stator', 0.2), { seg: 72 });
  K.tag = 'ogv';
  K.bladeRow(P.casing, P.casing.group, x.O + 0.12, 34, { hub: 0.97, tip: 1.46, cH: 0.2, cT: 0.22, bH: -0.35, bT: -0.45, camber: -0.06, t: 0.08 }, K.mat(P.casing, 'stator', 0.2), true);
  K.tag = null;   // core cowl: the inner wall of the bypass duct, down to the core nozzle
  K.solid(P.casing, [[0.97, x.O], [1.0, x.c1], [0.98, x.B], [0.94, x.b1], [0.93, x.t2], [0.87, x.t2], [0.9, x.b1], [0.82, x.d1], [0.8, x.c1], [0.9, x.O]], caseMat);
  K.tag = 'gearbox';   // accessory gearbox on the fan case, underneath
  K.mesh(P.casing, new THREE.BoxGeometry(0.9, 0.24, 0.5).translate(x.F + 0.5, -1.86, 0), caseMat);
  for (const [px, pr] of [[0.25, 0.12], [0.6, 0.1], [0.85, 0.08]] as [number, number][]) {
    K.mesh(P.casing, new THREE.CylinderGeometry(pr, pr, 0.2, 18).rotateX(Math.PI / 2).translate(x.F + 0.05 + px, -1.86, 0.35), hw);
  }
  K.tag = 'mount';   // forward and aft mounts on top of the core
  for (const xm of [x.c1 - 0.1, x.t1]) K.mesh(P.casing, new THREE.BoxGeometry(0.24, 0.5, 0.16).translate(xm, 1.18, 0), caseMat);
  K.tag = null;

  engine.updateMatrixWorld(true);
  for (const p of Object.values(P)) p.box.setFromObject(p.group);
  engine.position.x = -L / 2;

  // flow: the core air takes the fan's compression, then the compressor; the HP turbine pays the
  // compressor (Tt4 → Tt45) and the LP turbine pays the fan for both streams (Tt45 → Tt5)
  const tables = (r: CycleResult): { temps: [number, number][]; speed: [number, number][] } => {
    const T0 = r.T0, T2 = r.T[2] ?? T0, T13 = r.T[13] ?? T2, T3 = r.T[3] ?? T2, T4 = r.T[4] ?? T3, T5 = r.T[5] ?? T4, T9 = r.T[9] ?? T5;
    const T45 = T4 - (T3 - T13), V2 = 0.5 * speedOfSound(T2), V9 = r.ok ? r.V9 : Math.max(r.V0, V2);
    return {
      temps: [[-UPS, T0], [0, T2], [x.F, T2], [x.S, T13], [x.c0, T13], [x.c1, T3], [x.d1 + 0.2, T3], [x.b1 - 0.3, T4], [x.b1, T4], [x.t1, T45], [x.t2, T5], [L, T9], [L + DNS, T9]],
      speed: [[-UPS, Math.max(r.V0, 0.3 * V2)], [0, Math.max(r.V0, 0.5 * V2) * 0.5 + V2 * 0.5], [x.F, V2], [x.c0, 0.5 * speedOfSound(T13)], [x.c1, 0.3 * speedOfSound(T3)],
        [x.d1 + 0.2, 0.1 * speedOfSound(T3)], [x.b1 - 0.3, 0.12 * speedOfSound(T4)], [x.b1, 0.5 * speedOfSound(T4)], [x.t2, 0.45 * speedOfSound(T5)], [L, V9], [L + DNS, V9]],
    };
  };
  const bypassTables = (r: CycleResult): { temps: [number, number][]; speed: [number, number][] } => {
    const T0 = r.T0, T2 = r.T[2] ?? T0, T13 = r.T[13] ?? T2, V2 = 0.5 * speedOfSound(T2), V19 = r.ok && r.fan ? r.fan.V19 : Math.max(r.V0, V2);
    return {
      temps: [[-UPS, T0], [0, T2], [x.F, T2], [x.F + 0.2, T13], [L + DNS, T13]],
      speed: [[-UPS, Math.max(r.V0, 0.3 * V2)], [x.F, V2], [x.O, 0.45 * speedOfSound(T13)], [x.B, V19], [L + DNS, V19]],
    };
  };
  return {
    id: 'turbofan', engine, parts: P, axis: ['fan', 'comp', 'burner', 'turb', 'exhaust'], L, annulus, tables,
    bypass: { share: 0.6, annulus: bypassAnnulus, tables: bypassTables },
    rotors: [P.fan.rotor!, P.comp.rotor!, P.turb.rotor!, P.shaft.rotor!], tags: K.tags,
  };
}
