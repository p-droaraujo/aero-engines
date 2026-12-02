import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { speedOfSound, type CycleResult } from '../../../physics';
import { PT_STAGES, ggStages } from '../../../content/engines/turboprop';
import { Kit, annulusOf, inCut, polar, radialAt, tube } from './kit';
import { DNS, UPS, type BuiltEngine } from './types';

/**
 * Straight-through turboprop, PW100-class layout: six-blade propeller and spinner · reduction gearbox in
 * the nose · annular inlet · axial compressor · annular combustor · gas generator turbine · free power
 * turbine · short exhaust. The air the propeller moves outside the engine flows as a second stream.
 * Modelled from scratch from public proportions; no third-party geometry.
 */
export function buildTurboprop(n: number): BuiltEngine {
  const K = new Kit();
  const nt = ggStages(n), pitch = 0.15;
  const x = {} as Record<'P' | 'g0' | 'g1' | 'i1' | 'c0' | 'c1' | 'd1' | 'b1' | 't1' | 't2' | 'e1', number>;
  x.P = 0.35; x.g0 = 0.55; x.g1 = 1.35; x.i1 = 1.75; x.c0 = 1.9; x.c1 = x.c0 + n * pitch + 0.08; x.d1 = x.c1 + 0.2; x.b1 = x.d1 + 0.75;
  x.t1 = x.b1 + nt * 0.2 + 0.04; x.t2 = x.t1 + PT_STAGES * 0.24 + 0.04; x.e1 = x.t2 + 0.6;
  const L = x.e1 + 0.15;
  const RP = 2.3;   // propeller tip
  // core stream: around the gearbox housing, into the annular inlet, then the core
  const annulus = annulusOf([[0, 0.6, 0.82], [x.g1, 0.6, 0.82], [x.i1, 0.4, 0.62], [x.c0, 0.3, 0.52], [x.c1, 0.36, 0.44], [x.d1, 0.34, 0.5],
    [x.b1 - 0.15, 0.34, 0.5], [x.b1, 0.34, 0.47], [x.t1, 0.32, 0.52], [x.t2, 0.3, 0.6], [x.e1, 0.18, 0.5], [L, 0.12, 0.48]]);
  // propeller slipstream: the air the blades push around the engine
  const slip = annulusOf([[-UPS, 0.95, RP], [x.P, 0.95, RP], [x.P + 1, 0.95, RP * 0.92], [L + DNS, 0.95, RP * 0.85]]);

  const P = {
    prop: K.part('prop', [x.P, RP + 0.1, 0]),
    rgb: K.part('rgb', [(x.g0 + x.g1) / 2, 0.75, 0]),
    inlet: K.part('inlet', [(x.g1 + x.i1) / 2, 0.95, 0]),
    comp: K.part('comp', [(x.c0 + x.c1) / 2, 0.7, 0]),
    burner: K.part('burner', [(x.d1 + x.b1) / 2, 0.7, 0]),
    turb: K.part('turb', [(x.b1 + x.t2) / 2, 0.75, 0]),
    exhaust: K.part('exhaust', [(x.t2 + x.e1) / 2, 0.75, 0]),
    shaft: K.part('shaft', [(x.c0 + x.t1) / 2, 0.1, 0]),
    casing: K.part('casing', [(x.c0 + x.b1) / 2, 1.0, 0]),
  };
  const engine = new THREE.Group();
  for (const p of Object.values(P)) engine.add(p.group);

  /* ----- propeller: spinner, hub, six twisted blades ----- */
  const propRotor = new THREE.Group(); P.prop.group.add(propRotor); P.prop.rotor = propRotor;
  const propMat = K.mat(P.prop, 'rotor', 0.1);
  K.tag = null;
  K.solid(P.prop, [[0.001, -0.35], [0.12, -0.25], [0.26, -0.05], [0.36, x.P], [0.4, x.g0], [0.3, x.g0], [0.001, x.g0]], propMat, { cut: false, seg: 48, parent: propRotor });
  K.tag = 'propblade';
  K.bladeRow(P.prop, propRotor, x.P, 6, { hub: 0.36, tip: RP, cH: 0.42, cT: 0.34, bH: 0.7, bT: 1.25, camber: 0.07, t: 0.08 }, propMat, false);

  /* ----- reduction gearbox: nose housing with the gears in the cut ----- */
  const gearMat = K.mat(P.rgb, 'rotor', 0.2), housing = K.mat(P.rgb, 'static');
  K.tag = 'rgb';
  K.solid(P.rgb, [[0.4, x.g0], [0.5, x.g0 + 0.15], [0.58, x.g0 + 0.5], [0.58, x.g1], [0.52, x.g1], [0.52, x.g0 + 0.5], [0.44, x.g0 + 0.15], [0.34, x.g0]], housing);
  K.mesh(P.rgb, new THREE.CylinderGeometry(0.34, 0.34, 0.14, 40).rotateZ(Math.PI / 2).translate(x.g0 + 0.35, 0, 0), gearMat);            // output gear
  K.mesh(P.rgb, new THREE.CylinderGeometry(0.12, 0.12, 0.16, 24).rotateZ(Math.PI / 2).translate(x.g0 + 0.6, 0, 0), gearMat);             // sun gear
  K.ringOf(P.rgb, P.rgb.group, new THREE.CylinderGeometry(0.1, 0.1, 0.14, 20).rotateZ(Math.PI / 2), 3, th => radialAt(x.g0 + 0.6, 0.24, th), gearMat, { skipCut: false });   // planets
  K.tag = null;
  K.solid(P.rgb, [[0.001, x.g0 - 0.05], [0.06, x.g0 - 0.05], [0.06, x.g0 + 0.7], [0.001, x.g0 + 0.7]], gearMat, { cut: false, seg: 24 });   // propeller shaft

  /* ----- inlet: annular lip and struts ----- */
  const inMat = K.mat(P.inlet, 'static');
  K.solid(P.inlet, [[0.82, x.g1 - 0.05], [0.88, x.g1 - 0.08], [0.94, x.g1], [0.9, x.i1], [0.62, x.c0], [0.58, x.c0], [0.82, x.i1 - 0.1], [0.84, x.g1 + 0.05]], inMat);
  K.solid(P.inlet, [[0.58, x.g1], [0.6, x.g1 + 0.1], [0.42, x.i1], [0.3, x.c0], [0.27, x.c0], [0.38, x.i1], [0.55, x.g1 + 0.1]], inMat);
  K.bladeRow(P.inlet, P.inlet.group, (x.g1 + x.i1) / 2, 6, { hub: 0.55, tip: 0.86, cH: 0.3, cT: 0.3, bH: 0, bT: 0, camber: 0, t: 0.12 }, K.mat(P.inlet, 'stator'), true);

  /* ----- compressor ----- */
  const compRotor = new THREE.Group(); P.comp.group.add(compRotor); P.comp.rotor = compRotor;
  const rotorMat = K.mat(P.comp, 'rotor', 0.25), statorMat = K.mat(P.comp, 'stator', 0.25);
  K.tag = 'rotor';
  const drum: [number, number][] = [];
  for (let i = 0; i <= 10; i++) { const xx = x.c0 + (x.c1 - x.c0) * i / 10; drum.push([annulus(xx)[0], xx]); }
  K.solid(P.comp, [...drum, [drum.at(-1)![0] - 0.04, x.c1], [drum[0]![0] - 0.04, x.c0]], rotorMat, { cut: false, seg: 48, parent: compRotor });
  for (let i = 0; i < n; i++) {
    const xr = x.c0 + 0.05 + i * pitch, xs = xr + 0.075, k = i / Math.max(1, n - 1);
    const [hr, tr] = annulus(xr), [hs, ts] = annulus(xs);
    K.tag = 'rotor'; K.bladeRow(P.comp, compRotor, xr, Math.round(20 + 12 * k), { hub: hr, tip: tr - 0.005, cH: 0.065, cT: 0.065, bH: 0.55, bT: 1.0, camber: 0.05, t: 0.09 }, rotorMat, false);
    K.tag = 'stator'; K.bladeRow(P.comp, P.comp.group, xs, Math.round(28 + 14 * k), { hub: hs + 0.005, tip: ts + 0.004, cH: 0.05, cT: 0.05, bH: -0.45, bT: -0.6, camber: -0.05, t: 0.08 }, statorMat, true);
  }

  /* ----- combustor ----- */
  const a = x.d1 + 0.06, e = x.b1 - 0.04;
  const linerMat = K.mat(P.burner, 'static', 0.55), darkB = K.mat(P.burner, 'dark');
  K.tag = 'diffuser';
  K.solid(P.burner, [[0.38, x.c1], [0.36, x.d1], [0.33, x.d1], [0.35, x.c1]], K.mat(P.burner, 'static', 0.25));
  K.tag = 'liner';
  K.solid(P.burner, [[0.38, a], [0.5, a], [0.5, a + 0.02], [0.38, a + 0.02]], linerMat);
  K.solid(P.burner, [[0.5, a], [0.53, a + 0.08], [0.53, e - 0.15], [0.49, e], [0.475, e], [0.515, e - 0.15], [0.515, a + 0.08], [0.485, a + 0.02]], linerMat);
  K.solid(P.burner, [[0.38, a], [0.35, a + 0.08], [0.35, e - 0.15], [0.37, e], [0.385, e], [0.365, e - 0.15], [0.365, a + 0.08], [0.395, a + 0.02]], linerMat);
  K.tag = 'swirler';
  K.ringOf(P.burner, P.burner.group, new THREE.CylinderGeometry(0.03, 0.03, 0.03, 12).rotateZ(Math.PI / 2), 14, th => radialAt(a - 0.015, 0.44, th), darkB);
  K.tag = 'dilution';
  for (const [xh, r0] of [[a + 0.22, 0.532], [a + 0.42, 0.532], [a + 0.22, 0.348], [a + 0.42, 0.348]] as [number, number][]) {
    K.ringOf(P.burner, P.burner.group, new THREE.CylinderGeometry(0.015, 0.015, 0.01, 10), 26, th => radialAt(xh, r0, th), darkB, { edges: 0, phase: 0.13 });
  }
  const nozzleGs = [];
  for (let i = 0; i < 14; i++) {
    const th = (i / 14) * Math.PI * 2;
    if (inCut(th)) continue;
    const g = tube([new THREE.Vector3(a - 0.16, 0.7, 0), new THREE.Vector3(a - 0.14, 0.6, 0), new THREE.Vector3(a - 0.07, 0.47, 0), new THREE.Vector3(a - 0.03, 0.44, 0)], 0.011);
    nozzleGs.push(g.applyMatrix4(new THREE.Matrix4().makeRotationX(th)));
  }
  K.tag = 'fuelnozzle';
  K.mesh(P.burner, mergeGeometries(nozzleGs), darkB, P.burner.group, 0);

  /* ----- turbines: gas generator stages, then the free power turbine ----- */
  const turbRotor = new THREE.Group(); P.turb.group.add(turbRotor); P.turb.rotor = turbRotor;
  const tRot = K.mat(P.turb, 'rotor', 0.6), tSta = K.mat(P.turb, 'stator', 0.6), pRot = K.mat(P.turb, 'rotor', 0.4), pSta = K.mat(P.turb, 'stator', 0.4);
  const stage = (xv: number, pt: boolean) => {
    const xr = xv + 0.11, [hv, tv] = annulus(xv), [hr, trr] = annulus(xr);
    K.tag = pt ? 'powerturbine' : 'ngv';
    K.bladeRow(P.turb, P.turb.group, xv, pt ? 40 : 30, { hub: hv, tip: tv, cH: 0.08, cT: 0.08, bH: 1.0, bT: 1.05, camber: 0.12, t: 0.14 }, pt ? pSta : tSta, true);
    K.tag = pt ? 'powerturbine' : 'turbrotor';
    K.bladeRow(P.turb, turbRotor, xr, pt ? 50 : 40, { hub: hr, tip: trr - 0.005, cH: 0.08, cT: 0.07, bH: -0.6, bT: -1.0, camber: -0.12, t: 0.13 }, pt ? pRot : tRot, false);
    K.solid(P.turb, [[0.07, xr - 0.04], [hr, xr - 0.04], [hr, xr + 0.04], [0.07, xr + 0.04]], pt ? pRot : tRot, { cut: false, seg: 48, parent: turbRotor });
  };
  for (let i = 0; i < nt; i++) stage(x.b1 + 0.05 + i * 0.2, false);
  for (let i = 0; i < PT_STAGES; i++) stage(x.t1 + 0.04 + i * 0.24, true);

  /* ----- exhaust: struts, cone, short nozzle ----- */
  K.tag = null;
  K.bladeRow(P.exhaust, P.exhaust.group, x.t2 + 0.08, 6, { hub: 0.3, tip: 0.62, cH: 0.14, cT: 0.14, bH: 0, bT: 0, camber: 0, t: 0.16 }, K.mat(P.exhaust, 'stator', 0.4), true);
  K.tag = 'cone';
  K.solid(P.exhaust, [[0.3, x.t2], [0.28, x.t2 + 0.2], [0.12, L], [0.1, L], [0.25, x.t2 + 0.2], [0.27, x.t2]], K.mat(P.exhaust, 'static', 0.4));
  K.tag = 'nozzle';
  K.solid(P.exhaust, [[0.62, x.t2], [0.68, x.t2], [0.64, x.t2 + 0.3], [0.54, x.e1], [0.5, x.e1], [0.58, x.t2 + 0.3]], K.mat(P.exhaust, 'static', 0.4));

  /* ----- shafts: power shaft inside the gas generator spool ----- */
  const shaftMat = K.mat(P.shaft, 'rotor'), brg = K.mat(P.shaft, 'dark');
  P.shaft.rotor = new THREE.Group(); P.shaft.group.add(P.shaft.rotor);
  K.tag = null;
  K.solid(P.shaft, [[0.001, x.g0 + 0.6], [0.04, x.g0 + 0.6], [0.04, x.t2], [0.001, x.t2]], shaftMat, { cut: false, seg: 32, parent: P.shaft.rotor });
  K.solid(P.shaft, [[0.06, x.c0 - 0.05], [0.09, x.c0 - 0.05], [0.09, x.t1], [0.06, x.t1]], shaftMat, { seg: 40, parent: P.shaft.rotor });
  K.tag = 'bearing';
  for (const [xb, r0] of [[x.g1 - 0.1, 0.04], [x.c0 - 0.02, 0.09], [x.t1 - 0.05, 0.09], [x.t2 - 0.05, 0.04]] as [number, number][]) {
    K.solid(P.shaft, [[r0, xb - 0.03], [r0 + 0.05, xb - 0.03], [r0 + 0.05, xb + 0.03], [r0, xb + 0.03]], brg, { seg: 40 });
  }

  /* ----- casing and accessories ----- */
  const caseMat = K.mat(P.casing, 'static'), hw = K.mat(P.casing, 'dark');
  K.tag = null;
  K.solid(P.casing, [[0.58, x.c0], [0.64, x.c0], [0.56, x.c1], [0.5, x.c1], [0.55, x.c0 + 0.05]], caseMat);
  K.solid(P.casing, [[0.5, x.c1], [0.62, x.d1 + 0.1], [0.64, x.b1], [0.58, x.b1], [0.58, x.d1 + 0.1], [0.47, x.c1 + 0.02]], caseMat);
  K.solid(P.casing, [[0.58, x.b1], [0.64, x.b1], [0.7, x.t2], [0.64, x.t2], [0.58, x.b1 + 0.02]], caseMat);
  for (const xf of [x.c0, x.c1, x.b1, x.t2]) {
    const rf = annulus(xf)[1] + 0.14;
    K.solid(P.casing, [[rf - 0.05, xf - 0.015], [rf + 0.05, xf - 0.015], [rf + 0.05, xf + 0.015], [rf - 0.05, xf + 0.015]], caseMat, { seg: 72 });
  }
  const ext = new THREE.Group(); P.casing.group.add(ext);
  const DOWN = Math.PI / 2, UP = Math.PI * 1.5;
  K.tag = 'gearbox';   // accessory gearbox under the compressor, with two pads
  K.mesh(P.casing, new THREE.BoxGeometry(0.7, 0.2, 0.36).translate(x.c0 + 0.45, -0.82, 0), caseMat, ext);
  for (const px of [0.2, 0.55]) K.mesh(P.casing, new THREE.CylinderGeometry(0.09, 0.09, 0.2, 18).rotateX(Math.PI / 2).translate(x.c0 + px, -0.82, 0.27), hw, ext);
  K.tag = 'manifold';
  K.mesh(P.casing, tube(Array.from({ length: 40 }, (_, i) => polar(a - 0.16, 0.7, (Math.PI * 1.5 * i) / 39)), 0.016), hw, ext, 0);
  K.tag = 'igniter';
  for (const ph of [0.55, 1.05]) K.mesh(P.casing, new THREE.CylinderGeometry(0.02, 0.02, 0.22, 10).applyMatrix4(radialAt(a + 0.12, 0.62, ph + DOWN)), hw, ext);
  K.tag = 'mount';
  for (const xm of [x.c0 + 0.2, x.t2 - 0.1]) K.mesh(P.casing, new THREE.BoxGeometry(0.2, 0.22, 0.16).translate(...polar(xm, 0.78, UP).toArray()), caseMat, ext);
  K.tag = null;

  engine.updateMatrixWorld(true);
  for (const p of Object.values(P)) p.box.setFromObject(p.group);
  engine.position.x = -L / 2;

  // flow: the gas generator turbine pays the compressor (Tt4 → Tt45), the power turbine the propeller (→ Tt5)
  const tables = (r: CycleResult): { temps: [number, number][]; speed: [number, number][] } => {
    const T0 = r.T0, T2 = r.T[2] ?? T0, T3 = r.T[3] ?? T2, T4 = r.T[4] ?? T3, T5 = r.T[5] ?? T4, T45 = T4 * (r.prop?.ttH ?? 1);
    const V2 = 0.4 * speedOfSound(T2), V9 = r.ok ? r.V9 : Math.max(r.V0, V2);
    return {
      temps: [[-UPS, T0], [x.g1, T2], [x.c0, T2], [x.c1, T3], [x.d1 + 0.1, T3], [x.b1 - 0.2, T4], [x.b1, T4], [x.t1, T45], [x.t2, T5], [L, T5], [L + DNS, T5]],
      speed: [[-UPS, r.V0], [x.g1, Math.max(r.V0, V2)], [x.c0, V2], [x.c1, 0.3 * speedOfSound(T3)], [x.d1 + 0.1, 0.1 * speedOfSound(T3)], [x.b1 - 0.2, 0.12 * speedOfSound(T4)],
        [x.b1, 0.5 * speedOfSound(T4)], [x.t2, 0.35 * speedOfSound(T5)], [L, V9], [L + DNS, V9]],
    };
  };
  const slipTables = (r: CycleResult): { temps: [number, number][]; speed: [number, number][] } => ({
    temps: [[-UPS, r.T0], [x.P, r.T0], [L + DNS, r.T0]],
    speed: [[-UPS, r.V0], [x.P - 0.2, r.V0], [x.P + 0.4, 1.25 * r.V0], [L + DNS, 1.3 * r.V0]],
  });
  return {
    id: 'turboprop', engine, parts: P, axis: ['prop', 'rgb', 'inlet', 'comp', 'burner', 'turb', 'exhaust'], L, annulus, tables,
    bypass: { share: 0.55, annulus: slip, tables: slipTables },
    rotors: [P.prop.rotor!, P.comp.rotor!, P.turb.rotor!, P.shaft.rotor!], tags: K.tags,
  };
}
