import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { speedOfSound, turbineStages, type CycleResult, type Station } from '../../../physics';
import { Kit, annulusOf, inCut, polar, radialAt, tube } from './kit';
import { DNS, UPS, type BuiltEngine } from './types';

/**
 * Turbojet model. Layout follows a J85-class single-spool turbojet: inlet + IGV · n-stage axial
 * compressor · diffuser · annular combustor · nt-stage turbine · rear frame + tail cone + nozzle.
 * With `ab`, an afterburner duct (spray bars, V-gutter flameholders, cooling liner) sits between the
 * turbine and a variable flap nozzle, as on the afterburning J85.
 */
export function buildTurbojet(n: number, ab = false): BuiltEngine {
  const K = new Kit();
  const nt = turbineStages(n), pitch = 0.3;
  const x = {} as Record<'in0' | 'c0' | 'c1' | 'd1' | 'b1' | 't1' | 'a0' | 'a1' | 'e1', number>;
  x.in0 = 0; x.c0 = 0.95; x.c1 = x.c0 + n * pitch + 0.12; x.d1 = x.c1 + 0.35;
  x.b1 = x.d1 + 1.35; x.t1 = x.b1 + nt * 0.36 + 0.05;
  // afterburner: cone ends at a0, the burning duct runs to a1, the flap nozzle to e1
  x.a0 = x.t1 + 1.0; x.a1 = x.a0 + 2.1; x.e1 = ab ? x.a1 + 0.75 : x.t1 + 1.5;
  const L = x.e1;
  // gas path (annulus) through the engine: [x, hub, tip]
  const GP: [number, number, number][] = [[0.05, 0.0, 0.93], [0.6, 0.3, 0.95], [x.c0, 0.38, 0.95], [x.c1, 0.62, 0.78], [x.d1, 0.6, 0.86],
    [x.d1 + 0.15, 0.64, 0.86], [x.b1 - 0.2, 0.64, 0.86], [x.b1, 0.6, 0.84], [x.t1, 0.58, 0.9], [x.t1 + 0.25, 0.56, 0.9],
    ...(ab
      ? [[x.a0, 0.0, 0.92], [x.a1, 0.0, 0.92], [x.e1 - 0.3, 0.0, 0.7], [x.e1, 0.0, 0.74]] as [number, number, number][]
      : [[x.e1 - 0.45, 0.2, 0.74], [x.e1, 0.0, 0.62]] as [number, number, number][])];
  const annulus = annulusOf(GP);

  const P = {
    inlet: K.part('inlet', [x.c0 * 0.5, 1.0, 0]),
    comp: K.part('comp', [(x.c0 + x.c1) / 2, 1.0, 0]),
    burner: K.part('burner', [(x.d1 + x.b1) / 2, 0.95, 0]),
    turb: K.part('turb', [(x.b1 + x.t1) / 2, 0.95, 0]),
    ...(ab ? { ab: K.part('ab', [(x.t1 + x.a1) / 2, 1.0, 0]) } : {}),
    exhaust: K.part('exhaust', [ab ? (x.a1 + x.e1) / 2 : x.t1 + 0.8, 0.9, 0]),
    shaft: K.part('shaft', [(x.c0 + x.t1) / 2, 0.16, 0]),
    casing: K.part('casing', [x.c0 + 0.6, 1.2, 0]),
  };
  const engine = new THREE.Group();
  for (const p of Object.values(P)) engine.add(p.group);

  /* ----- inlet: lip, fixed nose bullet, struts, inlet guide vanes ----- */
  K.solid(P.inlet, [[0.95, 0.0], [1.02, -0.04], [1.1, 0.06], [1.08, x.c0], [0.97, x.c0], [0.95, 0.3]], K.mat(P.inlet, 'static'));
  K.solid(P.inlet, [[0.0, 0.05], [0.12, 0.12], [0.26, 0.35], [0.36, 0.7], [0.38, x.c0], [0.34, x.c0], [0.001, x.c0]], K.mat(P.inlet, 'static'));
  K.bladeRow(P.inlet, P.inlet.group, 0.5, 6, { hub: 0.3, tip: 0.96, cH: 0.22, cT: 0.22, bH: 0, bT: 0, camber: 0, t: 0.16 }, K.mat(P.inlet, 'stator'), true);
  K.tag = 'igv';
  K.bladeRow(P.inlet, P.inlet.group, 0.82, 22, { hub: 0.36, tip: 0.95, cH: 0.1, cT: 0.12, bH: -0.15, bT: -0.25, camber: -0.04, t: 0.08 }, K.mat(P.inlet, 'stator'), true);

  K.tag = null;
  /* ----- compressor: rotor drum + discs + blades, alternating with stators ----- */
  const compRotor = new THREE.Group(); P.comp.group.add(compRotor); P.comp.rotor = compRotor;
  const rotorMat = K.mat(P.comp, 'rotor', 0.25), statorMat = K.mat(P.comp, 'stator', 0.25);
  K.tag = 'rotor';
  const drum: [number, number][] = [];
  for (let i = 0; i <= 12; i++) { const xx = x.c0 + (x.c1 - x.c0) * i / 12; drum.push([annulus(xx)[0], xx]); }
  K.solid(P.comp, [...drum, [drum.at(-1)![0] - 0.05, x.c1], [drum[0]![0] - 0.05, x.c0]], rotorMat, { cut: false, seg: 56, parent: compRotor });
  for (let i = 0; i < n; i++) {
    const xr = x.c0 + 0.1 + i * pitch, xs = xr + 0.15, k = i / Math.max(1, n - 1);
    const [hr, tr] = annulus(xr), [hs, ts] = annulus(xs);
    K.tag = 'rotor'; K.bladeRow(P.comp, compRotor, xr, Math.round(18 + 14 * k), { hub: hr, tip: tr - 0.01, cH: 0.13 - 0.04 * k, cT: 0.12 - 0.04 * k, bH: 0.55, bT: 1.0, camber: 0.05, t: 0.09 }, rotorMat, false);
    K.tag = 'stator'; K.bladeRow(P.comp, P.comp.group, xs, Math.round(26 + 16 * k), { hub: hs + 0.01, tip: ts + 0.005, cH: 0.1 - 0.03 * k, cT: 0.1 - 0.03 * k, bH: -0.45, bT: -0.6, camber: -0.05, t: 0.08 }, statorMat, true);
    // stator inner shroud (fixed ring under the vanes)
    K.solid(P.comp, [[hs - 0.005, xs - 0.05], [hs + 0.015, xs - 0.05], [hs + 0.015, xs + 0.05], [hs - 0.005, xs + 0.05]], statorMat, { seg: 48 });
  }

  /* ----- combustor: diffuser, dome, liners, swirlers, fuel nozzles, dilution holes, igniter ----- */
  const a = x.d1 + 0.12, e = x.b1 - 0.05;
  const linerMat = K.mat(P.burner, 'static', 0.55), darkB = K.mat(P.burner, 'dark');
  K.tag = 'diffuser';
  K.solid(P.burner, [[0.62, x.c1], [0.6, x.d1], [0.56, x.d1], [0.58, x.c1]], K.mat(P.burner, 'static', 0.25));              // diffuser inner wall
  K.tag = 'liner';
  K.solid(P.burner, [[0.66, a], [0.84, a], [0.84, a + 0.03], [0.66, a + 0.03]], linerMat);                                // dome
  K.solid(P.burner, [[0.84, a], [0.9, a + 0.15], [0.9, e - 0.3], [0.84, e], [0.82, e], [0.88, e - 0.3], [0.88, a + 0.15], [0.82, a + 0.03]], linerMat);   // outer liner
  K.solid(P.burner, [[0.66, a], [0.6, a + 0.15], [0.6, e - 0.3], [0.64, e], [0.66, e], [0.62, e - 0.3], [0.62, a + 0.15], [0.68, a + 0.03]], linerMat);   // inner liner
  K.tag = null;
  K.solid(P.burner, [[0.45, x.d1], [0.48, x.d1], [0.48, x.b1], [0.45, x.b1]], K.mat(P.burner, 'static'));                    // inner casing around the shaft
  const swirl = new THREE.CylinderGeometry(0.055, 0.055, 0.05, 12).rotateZ(Math.PI / 2);
  K.tag = 'swirler';
  K.ringOf(P.burner, P.burner.group, swirl, 12, th => radialAt(a - 0.02, 0.75, th), darkB);
  K.tag = 'dilution';
  for (const [xh, rr] of [[a + 0.35, 0.905], [a + 0.75, 0.905], [a + 0.35, 0.595], [a + 0.75, 0.595]] as [number, number][]) {
    const hole = new THREE.CylinderGeometry(0.028, 0.028, 0.012, 10);
    K.ringOf(P.burner, P.burner.group, hole, 24, th => radialAt(xh, rr, th), darkB, { edges: 0, phase: 0.13 });
  }
  const nozzleGs = [];
  for (let i = 0; i < 12; i++) {
    const th = (i / 12) * Math.PI * 2;
    if (inCut(th)) continue;
    const g = tube([new THREE.Vector3(a - 0.32, 1.18, 0), new THREE.Vector3(a - 0.32, 1.0, 0), new THREE.Vector3(a - 0.22, 0.82, 0), new THREE.Vector3(a - 0.06, 0.76, 0)], 0.022);
    nozzleGs.push(g.applyMatrix4(new THREE.Matrix4().makeRotationX(th)));
  }
  K.tag = 'fuelnozzle';
  K.mesh(P.burner, mergeGeometries(nozzleGs), darkB, P.burner.group, 0);

  /* ----- turbine: nozzle guide vanes (fixed) + rotor disc and blades ----- */
  const turbRotor = new THREE.Group(); P.turb.group.add(turbRotor); P.turb.rotor = turbRotor;
  const tRot = K.mat(P.turb, 'rotor', 0.6), tSta = K.mat(P.turb, 'stator', 0.6);
  for (let i = 0; i < nt; i++) {
    const xv = x.b1 + 0.1 + i * 0.36, xr = xv + 0.17;
    const [hv, tv] = annulus(xv), [hr2, tr2] = annulus(xr);
    K.tag = 'ngv'; K.bladeRow(P.turb, P.turb.group, xv, 26, { hub: hv, tip: tv, cH: 0.15, cT: 0.15, bH: 1.0, bT: 1.05, camber: 0.12, t: 0.16 }, tSta, true);
    K.solid(P.turb, [[hv - 0.03, xv - 0.08], [hv, xv - 0.08], [hv, xv + 0.08], [hv - 0.03, xv + 0.08]], tSta, { seg: 48 });
    K.solid(P.turb, [[tv, xv - 0.08], [tv + 0.03, xv - 0.08], [tv + 0.03, xv + 0.08], [tv, xv + 0.08]], tSta, { seg: 48 });
    K.tag = 'turbrotor'; K.bladeRow(P.turb, turbRotor, xr, 34, { hub: hr2, tip: tr2 - 0.01, cH: 0.14, cT: 0.12, bH: -0.6, bT: -1.0, camber: -0.12, t: 0.14 }, tRot, false);
    K.solid(P.turb, [[0.14, xr - 0.07], [hr2, xr - 0.07], [hr2, xr + 0.07], [0.14, xr + 0.07]], tRot, { cut: false, seg: 56, parent: turbRotor });
  }

  /* ----- exhaust: rear frame struts, tail cone, nozzle, EGT probes ----- */
  // dry: all of it is the exhaust part; with the afterburner, the frame, cone and probes open its duct
  const R = P.ab ?? P.exhaust;
  K.tag = null;
  K.bladeRow(R, R.group, x.t1 + 0.12, 6, { hub: 0.56, tip: 0.92, cH: 0.24, cT: 0.24, bH: 0, bT: 0, camber: 0, t: 0.18 }, K.mat(R, 'stator', 0.4), true);
  const coneEnd = ab ? x.a0 : x.e1;
  const coneProfile: [number, number][] = [[0.58, x.t1], [0.56, x.t1 + 0.25], [0.2, coneEnd - 0.45], [0.02, coneEnd - 0.3], [0.001, coneEnd - 0.32], [0.18, coneEnd - 0.47], [0.54, x.t1 + 0.25], [0.56, x.t1]];
  K.tag = 'cone';
  K.solid(R, coneProfile, K.mat(R, 'static', 0.4));
  K.tag = 'egt';
  const egtProbe = new THREE.CylinderGeometry(0.014, 0.014, 0.36, 8);
  K.ringOf(R, R.group, egtProbe, 8, th => radialAt(x.t1 + 0.32, 0.95, th), K.mat(R, 'dark'), { phase: 0.3 });
  if (P.ab) {
    const A = P.ab, darkA = K.mat(A, 'dark'), abMat = K.mat(A, 'static', 0.5);
    K.tag = null;   // duct wall, with a flange at each end
    K.solid(A, [[0.9, x.t1], [0.98, x.t1], [0.98, x.t1 + 0.25], [1.0, x.a0 - 0.3], [1.0, x.a1], [0.94, x.a1], [0.94, x.a0 - 0.3], [0.92, x.t1 + 0.25]], abMat);
    for (const xf of [x.t1 + 0.03, x.a1 - 0.03]) K.solid(A, [[0.96, xf - 0.025], [1.08, xf - 0.025], [1.08, xf + 0.025], [0.96, xf + 0.025]], abMat, { seg: 72 });
    K.tag = 'fuelinjector';
    K.ringOf(A, A.group, new THREE.CylinderGeometry(0.018, 0.018, 0.6, 8), 10, th => radialAt(x.a0 - 0.1, 0.62, th), darkA, { phase: 0.2 });
    K.tag = 'flameholder';
    const fh = x.a0 + 0.35;
    for (const rr of [0.36, 0.7]) K.solid(A, [[rr - 0.07, fh + 0.15], [rr, fh], [rr + 0.07, fh + 0.15], [rr + 0.05, fh + 0.15], [rr, fh + 0.05], [rr - 0.05, fh + 0.15]], K.mat(A, 'stator', 0.5), { seg: 64 });
    K.ringOf(A, A.group, new THREE.BoxGeometry(0.1, 0.34, 0.03), 6, th => radialAt(fh + 0.08, 0.53, th), K.mat(A, 'stator', 0.5), { phase: 0.5 });
    K.tag = 'abliner';
    K.solid(A, [[0.86, x.a0 + 0.1], [0.89, x.a0 + 0.1], [0.89, x.a1 - 0.05], [0.86, x.a1 - 0.05]], K.mat(A, 'static', 0.65));
    K.ringOf(A, A.group, new THREE.CylinderGeometry(0.022, 0.022, 0.012, 8), 30, th => radialAt(x.a0 + 0.9, 0.895, th), darkA, { edges: 0, phase: 0.1 });
    K.tag = 'varnozzle';   // flap nozzle: a converging ring of flaps, opened to the lit throat, and its actuators
    const N = P.exhaust, nm = K.mat(N, 'static', 0.45);
    K.solid(N, [[0.94, x.a1], [1.0, x.a1], [0.86, x.e1 - 0.3], [0.8, x.e1], [0.74, x.e1], [0.7, x.e1 - 0.3], [0.92, x.a1 + 0.05]], nm);
    K.ringOf(N, N.group, new THREE.BoxGeometry(0.62, 0.025, 0.07).rotateZ(0.28), 16, th => radialAt(x.a1 + 0.34, 0.96, th), K.mat(N, 'stator', 0.45), { phase: 0.1 });
    K.ringOf(N, N.group, new THREE.CylinderGeometry(0.03, 0.03, 0.5, 8).rotateZ(Math.PI / 2), 4, th => radialAt(x.a1 + 0.1, 1.1, th), K.mat(N, 'dark'), { phase: 0.4 });
  } else {
    K.tag = 'nozzle';
    K.solid(P.exhaust, [[0.9, x.t1], [0.98, x.t1], [1.0, x.t1 + 0.05], [0.98, x.t1 + 0.45], [0.66, x.e1], [0.62, x.e1], [0.92, x.t1 + 0.45]], K.mat(P.exhaust, 'static', 0.4));
  }

  /* ----- shaft and bearings ----- */
  const shaftMat = K.mat(P.shaft, 'rotor'), brg = K.mat(P.shaft, 'dark');
  P.shaft.rotor = new THREE.Group(); P.shaft.group.add(P.shaft.rotor);
  K.tag = null;
  K.solid(P.shaft, [[0.001, x.c0 - 0.3], [0.1, x.c0 - 0.3], [0.1, x.t1 - 0.05], [0.001, x.t1 - 0.05]], shaftMat, { cut: false, seg: 32, parent: P.shaft.rotor });
  K.tag = 'bearing';
  for (const xb of [x.c0 - 0.2, x.c1 + 0.05, x.t1 - 0.12]) {
    K.solid(P.shaft, [[0.1, xb - 0.05], [0.2, xb - 0.05], [0.2, xb + 0.05], [0.1, xb + 0.05]], brg, { seg: 40 });
  }

  /* ----- casing: compressor case, combustor case, turbine case, flanges, bolts ----- */
  const caseMat = K.mat(P.casing, 'static'), hw = K.mat(P.casing, 'dark');
  K.tag = null;
  K.solid(P.casing, [[0.95, x.c0], [1.0, x.c0], [1.0, x.c1], [0.78, x.c1], [0.78, x.c1 - 0.04], [0.95, x.c0 + 0.1]], caseMat);   // compressor case (tapers with the annulus)
  K.solid(P.casing, [[0.86, x.c1], [1.06, x.c1 + 0.2], [1.06, x.b1], [0.92, x.b1], [0.92, x.b1 - 0.04], [1.02, x.b1 - 0.1], [1.02, x.c1 + 0.25], [0.86, x.c1 + 0.04]], caseMat);   // combustor case
  K.solid(P.casing, [[0.92, x.b1], [0.98, x.b1], [0.98, x.t1], [0.92, x.t1]], caseMat);   // turbine case
  for (const xf of [x.c0, x.c1, x.b1, x.t1]) {
    const rf = xf === x.c1 ? 1.04 : xf === x.c0 ? 1.1 : 1.08;
    K.solid(P.casing, [[rf - 0.1, xf - 0.025], [rf + 0.06, xf - 0.025], [rf + 0.06, xf + 0.025], [rf - 0.1, xf + 0.025]], caseMat, { seg: 72 });
    const bolt = new THREE.CylinderGeometry(0.018, 0.018, 0.09, 6).rotateZ(Math.PI / 2);
    K.ringOf(P.casing, P.casing.group, bolt, 30, th => radialAt(xf, rf + 0.02, th), hw, { phase: 0.05 });
  }

  /* ----- decorative externals (on the casing): accessory gearbox, fuel manifold, harness, mounts ----- */
  const ext = new THREE.Group(); P.casing.group.add(ext);
  const DOWN = Math.PI / 2, UP = Math.PI * 1.5;       // polar angle: φ = π/2 points to −y (below)
  K.tag = 'gearbox';
  const gb = new THREE.Group(); ext.add(gb);             // accessory gearbox under the compressor, driven by a tower shaft
  const gbL = Math.min(2.2, x.c1 - x.c0);
  K.mesh(P.casing, new THREE.BoxGeometry(gbL, 0.26, 0.5).translate(x.c0 + gbL / 2 + 0.1, -1.28, 0), caseMat, gb);
  K.mesh(P.casing, new THREE.CylinderGeometry(0.08, 0.08, 0.2, 16).translate(x.c0 + 0.5, -1.08, 0), caseMat, gb);   // tower shaft housing
  // pads: starter, fuel pump, oil pump, generator
  for (const [px, pr, pl, tag] of [[0.35, 0.14, 0.3, 'starter'], [0.85, 0.11, 0.3, 'gearbox'], [1.35, 0.13, 0.32, 'generator'], [1.8, 0.09, 0.16, 'gearbox']] as [number, number, number, string][]) {
    if (px > gbL) continue;
    K.tag = tag;
    K.mesh(P.casing, new THREE.CylinderGeometry(pr, pr, pl, 20).rotateX(Math.PI / 2).translate(x.c0 + 0.1 + px, -1.28, 0.25 + pl / 2), hw, gb);
  }
  K.tag = 'manifold';
  K.mesh(P.casing, new THREE.TorusGeometry(1.2, 0.03, 8, 96).rotateY(Math.PI / 2).translate(a - 0.32, 0, 0), hw, ext, 0);     // fuel manifold
  K.tag = 'egt';
  K.mesh(P.casing, new THREE.TorusGeometry(1.08, 0.018, 6, 96).rotateY(Math.PI / 2).translate(x.t1 + 0.32, 0, 0), hw, ext, 0); // EGT harness ring
  const IGN = [DOWN - 0.65, DOWN + 0.65];                // two igniters on the lower sides
  const harness = [
    ...IGN.map(ph => [polar(x.c0 + 0.4, 1.42, DOWN), polar(x.c1 - 0.2, 1.14, DOWN + Math.sign(ph - DOWN) * 0.2), polar(a + 0.1, 1.16, ph), polar(a + 0.3, 1.27, ph)]),   // ignition unit → igniters
    [polar(x.c0 + 1.2, 1.42, DOWN), polar(x.d1, 1.16, DOWN + 0.1), polar(x.b1, 1.06, DOWN + 0.15), polar(x.t1 + 0.32, 1.1, DOWN + 0.2)],   // EGT harness
    [polar(x.c0 + 0.8, 1.42, DOWN - 0.05), polar(x.c1, 1.12, DOWN - 0.1), polar(a - 0.32, 1.22, DOWN - 0.15)],                            // fuel line → manifold
  ];
  harness.forEach((pts, i) => { K.tag = i === harness.length - 1 ? 'fueltube' : 'harness'; K.mesh(P.casing, tube(pts, 0.022), hw, ext, 0); });
  /** a pipe bent around the axis at radius r over the visible 270° (polar angles 0 … 3π/2) */
  const ring = (xx: number, r: number, rad: number, from = 0, to = Math.PI * 1.5) =>
    tube(Array.from({ length: 40 }, (_, i) => polar(xx, r, from + ((to - from) * i) / 39)), rad);
  K.tag = 'oiltank';   // oil tank on the lower side of the compressor case
  K.mesh(P.casing, new THREE.CapsuleGeometry(0.12, 0.42, 6, 16).rotateZ(Math.PI / 2).translate(...polar(x.c0 + 0.55, 1.24, 0.55).toArray()), caseMat, ext);
  K.tag = 'bleed';   // anti-ice: hot compressor air piped forward to the inlet, through a valve
  K.mesh(P.casing, tube([polar(x.c1 - 0.15, 1.0, 0.15), polar(x.c1 - 0.6, 1.16, 0.18), polar(x.c0 + 0.2, 1.18, 0.22), polar(0.35, 1.16, 0.25)], 0.045), caseMat, ext);
  K.mesh(P.casing, new THREE.CylinderGeometry(0.065, 0.065, 0.11, 16).applyMatrix4(radialAt(x.c1 - 0.6, 1.17, 0.18 + DOWN)), hw, ext);
  K.tag = 'harness';   // bundles along the flanges and the casing, with connectors
  for (const xh of [x.c0 + 0.05, x.b1 - 0.05]) K.mesh(P.casing, ring(xh, 1.16, 0.014, 0.05, Math.PI * 1.45), hw, ext, 0);
  for (let i = 0; i < 4; i++) {
    const ph = 0.35 + i * 0.25;
    K.tag = i % 2 ? 'fueltube' : 'harness';
    K.mesh(P.casing, tube([polar(x.c0 + 0.1, 1.12, ph), polar(x.c1 - 0.3, 1.14, ph + 0.03), polar(x.d1 + 0.2, 1.12, ph - 0.02), polar(x.b1 - 0.1, 1.1, ph + 0.04)], 0.015), hw, ext, 0);
    K.tag = 'harness';
    K.mesh(P.casing, new THREE.BoxGeometry(0.07, 0.05, 0.07).translate(...polar(x.c0 + 0.5 + 0.35 * i, 1.16, ph + 0.02).toArray()), hw, ext);
  }
  K.tag = 'igniter';
  for (const ph of IGN) {
    K.mesh(P.casing, new THREE.CylinderGeometry(0.035, 0.035, 0.42, 10).applyMatrix4(radialAt(a + 0.3, 1.05, ph + Math.PI / 2)), hw, ext);   // igniter plug
    K.mesh(P.casing, new THREE.BoxGeometry(0.1, 0.1, 0.16).translate(...polar(a + 0.3, 1.3, ph).toArray()), hw, ext);                   // connector
  }
  const mount = (xm: number, ph: number) => {                            // trunnion: pad + pin
    const g = new THREE.Group(); g.rotation.x = ph - Math.PI / 2; ext.add(g);
    K.mesh(P.casing, new THREE.BoxGeometry(0.22, 0.2, 0.14).translate(xm, -1.15, 0), caseMat, g);
    K.mesh(P.casing, new THREE.CylinderGeometry(0.06, 0.06, 0.16, 14).translate(xm, -1.32, 0), hw, g);
  };
  K.tag = 'mount';
  mount(x.c1 - 0.1, 0); mount(x.c1 - 0.1, Math.PI);       // main mounts: trunnions on both sides
  mount(x.t1 - 0.05, UP);                                 // rear mount on top
  K.tag = null;

  // bounding boxes in engine space (before centering): used to explode without collisions
  engine.updateMatrixWorld(true);
  for (const p of Object.values(P)) p.box.setFromObject(p.group);
  engine.position.x = -L / 2;
  // flow: Tt and gas speed along x (design Mach inside; V0 upstream, V9 in the jet)
  const tables = (r: CycleResult): { temps: [number, number][]; speed: [number, number][] } => {
    const T = Object.fromEntries(([0, 2, 3, 4, 5, 7, 9] as const).map((k) => [k, r.T[k] ?? r.T[5] ?? r.T0])) as Record<Station, number>, V2 = 0.5 * speedOfSound(T[2]), V9 = r.ok ? r.V9 : Math.max(r.V0, V2);
    const fh = x.a0 + 0.35;
    return {
      temps: [[-UPS, T[0]], [0, T[2]], [x.c0, T[2]], [x.c1, T[3]], [x.d1 + 0.2, T[3]], [x.b1 - 0.3, T[4]], [x.b1, T[4]], [x.t1, T[5]],
        ...(ab ? [[fh, T[5]], [fh + 0.9, T[7]]] as [number, number][] : []), [L, T[9]], [L + DNS, T[9]]],
      speed: [[-UPS, Math.max(r.V0, 0.3 * V2)], [0, Math.max(r.V0, 0.5 * V2) * 0.5 + V2 * 0.5], [x.c0, V2], [x.c1, 0.3 * speedOfSound(T[3])],
        [x.d1 + 0.2, 0.1 * speedOfSound(T[3])], [x.b1 - 0.3, 0.12 * speedOfSound(T[4])], [x.b1, 0.5 * speedOfSound(T[4])], [x.t1, 0.45 * speedOfSound(T[5])],
        ...(ab ? [[fh, 0.2 * speedOfSound(T[5])], [x.a1, 0.3 * speedOfSound(T[7])], [x.e1 - 0.3, speedOfSound(T[7] / 1.2)]] as [number, number][] : []), [L, V9], [L + DNS, V9]],
    };
  };
  return { id: 'turbojet', engine, parts: P, axis: ['inlet', 'comp', 'burner', 'turb', ...(ab ? ['ab'] : []), 'exhaust'], L, annulus, tables, rotors: [P.comp.rotor!, P.turb.rotor!, P.shaft.rotor!], tags: K.tags };
}

