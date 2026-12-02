import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { speedOfSound, turbineStages, type CycleResult } from '../../../physics';
import { LPT_STAGES } from '../../../content/engines/turbofan';
import { Kit, annulusOf, inCut, polar, radialAt, tube } from './kit';
import { DNS, UPS, type BuiltEngine } from './types';

export interface TurbofanShape {
  /** bypass ratio: the fan's size follows it */
  alpha: number;
  /** streams mixed before one nozzle */
  mix: boolean;
  /** afterburner in the mixed tailpipe */
  ab: boolean;
}

/** Outer radius of the splitter and of the inner bypass wall: the bypass annulus starts here. */
const SPLIT = 0.76;
/**
 * Fan tip radius from the bypass ratio: the bypass annulus area grows with α, R² = 0.76² + 0.377·α.
 * Calibrated so that α = 5 gives the CFM56-like 1.57; α = 0.5 gives a fighter's 0.88, α = 12 a modern
 * airliner's 2.26.
 */
export const fanRadius = (alpha: number): number => Math.sqrt(SPLIT ** 2 + 0.377 * Math.max(0.25, alpha));

/**
 * Two-spool turbofan, CFM56-class core. The fan grows with the bypass ratio. Separate exhausts: a short
 * aft cowl ends in the fan nozzle and the core has its own nozzle. Mixed: the bypass duct runs to a lobed
 * mixer and one tailpipe; with the afterburner, the tailpipe burns and ends in a flap nozzle.
 * Shown as a bare engine (no outer nacelle), so the externals are visible: accessory gearbox with starter
 * and generator, FADEC, oil tank, bleed ducts, harnesses, fuel lines, clearance-control rings.
 * Modelled from scratch from public proportions; no third-party geometry.
 */
export function buildTurbofan(n: number, shape: TurbofanShape = { alpha: 5, mix: false, ab: false }): BuiltEngine {
  const K = new Kit();
  const mix = shape.mix, ab = shape.mix && shape.ab;
  /** fan tip; the fan case and the accessories on it are placed from it */
  const R = fanRadius(shape.alpha);
  const rr = (dr: number) => R + dr;
  /** bypass exit radius: the fan nozzle (or the duct at the mixer) passes ~60 % of the fan face area */
  const rOut = (inner: number) => Math.sqrt(inner ** 2 + 0.6 * (R ** 2 - SPLIT ** 2));
  const nt = turbineStages(n), pitch = 0.13;
  const x = {} as Record<'lip' | 'F' | 'S' | 'O' | 'fc' | 'c0' | 'c1' | 'd1' | 'b1' | 't1' | 't2' | 'm1' | 'a1' | 'e1' | 'B', number>;
  x.lip = 0.12; x.F = 0.62; x.S = 0.92; x.O = 1.2; x.fc = 1.75;
  x.c0 = 1.32; x.c1 = x.c0 + n * pitch + 0.08; x.d1 = x.c1 + 0.18; x.b1 = x.d1 + 0.7;
  x.t1 = x.b1 + nt * 0.2 + 0.04; x.t2 = x.t1 + LPT_STAGES * 0.22 + 0.04;
  x.m1 = x.t2 + 0.45;                       // mixer end
  x.a1 = x.m1 + 1.6;                        // afterburner end
  x.e1 = !mix ? x.t2 + 0.75 : ab ? x.a1 + 0.6 : x.m1 + 0.9;
  x.B = Math.max(x.fc + 0.7, x.c1 - 0.1);   // fan nozzle (separate exhausts)
  const L = x.e1 + (mix ? 0.1 : 0.4);
  // mixed engines: the bypass duct continues the fan case as a near cylinder, and the tailpipe keeps
  // that diameter (as on the F404, F100 or a long-duct civil nacelle); no waist behind the fan
  const rDuct = R + 0.04;                   // inner wall of the mixed bypass duct
  const rTail = R;                          // mixed tailpipe radius
  const rB = rOut(0.72);                    // fan nozzle radius (separate)

  // core stream tube [x, hub, tip]
  const coreFront: [number, number, number][] = [[0, 0, 0.62], [x.F - 0.2, 0.3, 0.64], [x.F, 0.36, 0.64], [x.S, 0.4, 0.6], [x.c0, 0.36, 0.52], [x.c1, 0.4, 0.46],
    [x.d1, 0.38, 0.54], [x.b1 - 0.15, 0.38, 0.54], [x.b1, 0.38, 0.5], [x.t1, 0.36, 0.56], [x.t2, 0.34, 0.68]];
  const annulus = annulusOf(mix
    ? [...coreFront, [x.m1, 0.2, 0.6 * rTail], [x.e1, 0, 0.6 * rTail], [L, 0, 0.6 * rTail]]
    : [...coreFront, [x.e1 - 0.25, 0.22, 0.6], [x.e1, 0.14, 0.56], [L, 0, 0.52]]);
  // bypass stream: between the splitter / core and the fan case, then the fan jet or the outer tailpipe
  const bypassFront: [number, number, number][] = [[-UPS, SPLIT - 0.08, R - 0.07], [0, SPLIT - 0.08, R - 0.01], [x.F, SPLIT - 0.1, R], [x.S, SPLIT - 0.08, R], [x.O, SPLIT, R], [x.fc, SPLIT + 0.02, R - 0.06]];
  const bypassAnnulus = annulusOf(mix
    ? [...bypassFront, [x.t2, 0.84, rDuct - 0.03], [x.m1, 0.62 * rTail, rTail - 0.04], [L + DNS, 0.6 * rTail, rTail - 0.06]]
    : [...bypassFront, [x.B, 0.72, rB - 0.02], [x.B + 0.8, 0.68, rB - 0.08], [L + DNS, 0.64, rB - 0.14]]);

  const P = {
    fan: K.part('fan', [x.F, rr(0.13), 0]),
    comp: K.part('comp', [(x.c0 + x.c1) / 2, 0.62, 0]),
    burner: K.part('burner', [(x.d1 + x.b1) / 2, 0.66, 0]),
    turb: K.part('turb', [(x.b1 + x.t2) / 2, 0.76, 0]),
    ...(mix ? { mixer: K.part('mixer', [(x.t2 + x.m1) / 2, 0.9, 0]) } : {}),
    ...(ab ? { ab: K.part('ab', [(x.m1 + x.a1) / 2, rTail + 0.1, 0]) } : {}),
    exhaust: K.part('exhaust', [mix ? (ab ? (x.a1 + x.e1) / 2 : (x.m1 + x.e1) / 2) : (x.t2 + x.e1) / 2, mix ? rTail : 0.7, 0]),
    shaft: K.part('shaft', [(x.c0 + x.t1) / 2, 0.1, 0]),
    casing: K.part('casing', [x.O, rr(0.38), 0]),
  };
  const engine = new THREE.Group();
  for (const p of Object.values(P)) engine.add(p.group);
  /** a pipe bent around the engine axis at radius r, over the visible 270° (polar angles 0 … 3π/2) */
  const ring = (xx: number, r: number, rad: number, from = 0, to = Math.PI * 1.5) =>
    tube(Array.from({ length: 40 }, (_, i) => polar(xx, r, from + ((to - from) * i) / 39)), rad);

  /* ----- fan: spinner, disc, wide-chord blades (the LP spool) ----- */
  const fanRotor = new THREE.Group(); P.fan.group.add(fanRotor); P.fan.rotor = fanRotor;
  const fanMat = K.mat(P.fan, 'rotor', 0.1);
  K.tag = 'spinner';
  K.solid(P.fan, [[0.001, 0.0], [0.1, 0.1], [0.24, 0.3], [0.33, x.F - 0.1], [0.37, x.F + 0.12], [0.3, x.F + 0.12], [0.001, x.F + 0.12]], fanMat, { cut: false, seg: 56, parent: fanRotor });
  K.tag = 'fanblade';
  const span = R - 0.36;   // narrower chord on small fans, so the blades keep their look
  K.bladeRow(P.fan, fanRotor, x.F, R > 1.2 ? 24 : 18, { hub: 0.36, tip: R, cH: 0.3, cT: Math.min(0.5, 0.18 + 0.27 * span), bH: 0.4, bT: 1.2, camber: 0.07, t: 0.06 }, fanMat, false);
  K.tag = null;

  /* ----- core compressor: drum + alternating rotor and stator rows ----- */
  const compRotor = new THREE.Group(); P.comp.group.add(compRotor); P.comp.rotor = compRotor;
  const rotorMat = K.mat(P.comp, 'rotor', 0.25), statorMat = K.mat(P.comp, 'stator', 0.25);
  K.tag = 'rotor';
  const drum: [number, number][] = [];
  for (let i = 0; i <= 12; i++) { const xx = x.c0 + (x.c1 - x.c0) * i / 12; drum.push([annulus(xx)[0], xx]); }
  K.solid(P.comp, [...drum, [drum.at(-1)![0] - 0.04, x.c1], [drum[0]![0] - 0.04, x.c0]], rotorMat, { cut: false, seg: 56, parent: compRotor });
  for (let i = 0; i < n; i++) {
    const xr = x.c0 + 0.05 + i * pitch, xs = xr + 0.065, k = i / Math.max(1, n - 1);
    const [hr, tr] = annulus(xr), [hs, ts] = annulus(xs);
    K.tag = 'rotor'; K.bladeRow(P.comp, compRotor, xr, Math.round(22 + 14 * k), { hub: hr, tip: tr - 0.005, cH: 0.055, cT: 0.055, bH: 0.55, bT: 1.0, camber: 0.05, t: 0.09 }, rotorMat, false);
    K.tag = 'stator'; K.bladeRow(P.comp, P.comp.group, xs, Math.round(30 + 16 * k), { hub: hs + 0.005, tip: ts + 0.004, cH: 0.045, cT: 0.045, bH: -0.45, bT: -0.6, camber: -0.05, t: 0.08 }, statorMat, true);
  }

  /* ----- combustor: diffuser wall, liners, swirlers, dilution holes, fuel nozzles ----- */
  const a = x.d1 + 0.06, e = x.b1 - 0.04;
  const linerMat = K.mat(P.burner, 'static', 0.55), darkB = K.mat(P.burner, 'dark');
  K.tag = 'diffuser';
  K.solid(P.burner, [[0.4, x.c1], [0.38, x.d1], [0.35, x.d1], [0.37, x.c1]], K.mat(P.burner, 'static', 0.25));
  K.tag = 'liner';
  K.solid(P.burner, [[0.4, a], [0.54, a], [0.54, a + 0.02], [0.4, a + 0.02]], linerMat);
  K.solid(P.burner, [[0.54, a], [0.57, a + 0.08], [0.57, e - 0.16], [0.53, e], [0.515, e], [0.555, e - 0.16], [0.555, a + 0.08], [0.525, a + 0.02]], linerMat);
  K.solid(P.burner, [[0.4, a], [0.37, a + 0.08], [0.37, e - 0.16], [0.4, e], [0.415, e], [0.385, e - 0.16], [0.385, a + 0.08], [0.415, a + 0.02]], linerMat);
  K.tag = null;
  K.solid(P.burner, [[0.27, x.d1], [0.29, x.d1], [0.29, x.b1], [0.27, x.b1]], K.mat(P.burner, 'static'));
  K.tag = 'swirler';
  K.ringOf(P.burner, P.burner.group, new THREE.CylinderGeometry(0.032, 0.032, 0.03, 12).rotateZ(Math.PI / 2), 20, th => radialAt(a - 0.015, 0.47, th), darkB);
  K.tag = 'dilution';
  for (const [xh, r0] of [[a + 0.2, 0.572], [a + 0.4, 0.572], [a + 0.2, 0.368], [a + 0.4, 0.368]] as [number, number][]) {
    K.ringOf(P.burner, P.burner.group, new THREE.CylinderGeometry(0.016, 0.016, 0.01, 10), 30, th => radialAt(xh, r0, th), darkB, { edges: 0, phase: 0.13 });
  }
  const nozzleGs = [];
  for (let i = 0; i < 20; i++) {
    const th = (i / 20) * Math.PI * 2;
    if (inCut(th)) continue;
    const g = tube([new THREE.Vector3(a - 0.18, 0.72, 0), new THREE.Vector3(a - 0.16, 0.62, 0), new THREE.Vector3(a - 0.08, 0.5, 0), new THREE.Vector3(a - 0.03, 0.47, 0)], 0.012);
    nozzleGs.push(g.applyMatrix4(new THREE.Matrix4().makeRotationX(th)));
  }
  K.tag = 'fuelnozzle';
  K.mesh(P.burner, mergeGeometries(nozzleGs), darkB, P.burner.group, 0);

  /* ----- turbines: HP stages drive the compressor, LP stages drive the fan ----- */
  const turbRotor = new THREE.Group(); P.turb.group.add(turbRotor); P.turb.rotor = turbRotor;
  const tRot = K.mat(P.turb, 'rotor', 0.6), tSta = K.mat(P.turb, 'stator', 0.6), lRot = K.mat(P.turb, 'rotor', 0.4), lSta = K.mat(P.turb, 'stator', 0.4);
  const stage = (xv: number, lp: boolean) => {
    const xr = xv + (lp ? 0.11 : 0.1), [hv, tv] = annulus(xv), [hr, trr] = annulus(xr);
    K.tag = lp ? 'lpt' : 'ngv';
    K.bladeRow(P.turb, P.turb.group, xv, lp ? 48 : 36, { hub: hv, tip: tv, cH: 0.08, cT: 0.08, bH: 1.0, bT: 1.05, camber: 0.12, t: 0.14 }, lp ? lSta : tSta, true);
    K.tag = lp ? 'lpt' : 'turbrotor';
    K.bladeRow(P.turb, turbRotor, xr, lp ? 60 : 44, { hub: hr, tip: trr - 0.005, cH: 0.08, cT: 0.07, bH: -0.6, bT: -1.0, camber: -0.12, t: 0.13 }, lp ? lRot : tRot, false);
    K.solid(P.turb, [[0.07, xr - 0.04], [hr, xr - 0.04], [hr, xr + 0.04], [0.07, xr + 0.04]], lp ? lRot : tRot, { cut: false, seg: 56, parent: turbRotor });
  };
  for (let i = 0; i < nt; i++) stage(x.b1 + 0.05 + i * 0.2, false);
  for (let i = 0; i < LPT_STAGES; i++) stage(x.t1 + 0.03 + i * 0.22, true);

  /* ----- rear: separate core nozzle, or mixer + tailpipe (+ afterburner) + nozzle ----- */
  if (!P.mixer) {
    K.tag = null;
    K.bladeRow(P.exhaust, P.exhaust.group, x.t2 + 0.08, 10, { hub: 0.34, tip: 0.68, cH: 0.14, cT: 0.14, bH: 0, bT: 0, camber: 0, t: 0.16 }, K.mat(P.exhaust, 'stator', 0.4), true);
    K.tag = 'cone';
    K.solid(P.exhaust, [[0.34, x.t2], [0.33, x.t2 + 0.25], [0.15, x.e1], [0.04, L - 0.05], [0.001, L], [0.001, L - 0.03], [0.12, x.e1 - 0.02], [0.3, x.t2 + 0.25], [0.31, x.t2]], K.mat(P.exhaust, 'static', 0.4));
    K.tag = 'nozzle';
    K.solid(P.exhaust, [[0.68, x.t2], [0.74, x.t2], [0.72, x.t2 + 0.3], [0.59, x.e1], [0.56, x.e1], [0.68, x.t2 + 0.3]], K.mat(P.exhaust, 'static', 0.4));
  } else {
    const M = P.mixer, mm = K.mat(M, 'stator', 0.3);
    K.tag = 'cone';   // short tail cone inside the mixer
    K.solid(M, [[0.34, x.t2], [0.3, x.t2 + 0.2], [0.12, x.m1], [0.001, x.m1 + 0.12], [0.001, x.m1 + 0.09], [0.1, x.m1 - 0.02], [0.27, x.t2 + 0.2], [0.31, x.t2]], K.mat(M, 'static', 0.4));
    K.tag = 'mixer';   // lobed mixer: a ring of chutes that fold the bypass air into the core gas
    K.solid(M, [[0.8, x.t2], [0.86, x.t2], [0.74, x.m1], [0.7, x.m1]], mm);
    K.ringOf(M, M.group, new THREE.BoxGeometry(0.42, 0.22, 0.05).translate(0, 0.08, 0).rotateZ(-0.35), 14, th => radialAt((x.t2 + x.m1) / 2 + 0.02, 0.7, th), mm, { phase: 0.11 });
    K.tag = null;
    const T = P.ab ?? P.exhaust, tm = K.mat(T, 'static', 0.45);
    const t0 = x.m1, t1 = P.ab ? x.a1 : x.e1;
    K.solid(T, [[rTail, t0], [rTail + 0.07, t0], [rTail + 0.07, t1], [rTail, t1]], tm);   // tailpipe wall
    if (P.ab) {
      const A = P.ab, darkA = K.mat(A, 'dark');
      K.tag = 'fuelinjector';
      K.ringOf(A, A.group, new THREE.CylinderGeometry(0.016, 0.016, 0.7 * rTail, 8), 12, th => radialAt(x.m1 + 0.15, 0.48 * rTail, th), darkA, { phase: 0.2 });
      K.tag = 'flameholder';
      const fh = x.m1 + 0.45;
      for (const r0 of [0.35 * rTail, 0.7 * rTail]) K.solid(A, [[r0 - 0.06, fh + 0.13], [r0, fh], [r0 + 0.06, fh + 0.13], [r0 + 0.045, fh + 0.13], [r0, fh + 0.04], [r0 - 0.045, fh + 0.13]], K.mat(A, 'stator', 0.5), { seg: 64 });
      K.ringOf(A, A.group, new THREE.BoxGeometry(0.09, 0.35 * rTail, 0.025), 6, th => radialAt(fh + 0.07, 0.52 * rTail, th), K.mat(A, 'stator', 0.5), { phase: 0.5 });
      K.tag = 'abliner';
      K.solid(A, [[rTail - 0.05, x.m1 + 0.6], [rTail - 0.025, x.m1 + 0.6], [rTail - 0.025, x.a1 - 0.05], [rTail - 0.05, x.a1 - 0.05]], K.mat(A, 'static', 0.65));
      K.ringOf(A, A.group, new THREE.CylinderGeometry(0.018, 0.018, 0.01, 8), 36, th => radialAt(x.m1 + 1.1, rTail - 0.025, th), darkA, { edges: 0, phase: 0.1 });
      K.tag = 'varnozzle';   // flap nozzle and its actuators
      const N = P.exhaust, nm = K.mat(N, 'static', 0.45);
      K.solid(N, [[rTail, x.a1], [rTail + 0.07, x.a1], [0.82 * rTail + 0.06, x.e1 - 0.2], [0.85 * rTail + 0.05, x.e1], [0.85 * rTail, x.e1], [0.82 * rTail, x.e1 - 0.2], [rTail - 0.02, x.a1 + 0.05]], nm);
      K.ringOf(N, N.group, new THREE.BoxGeometry(0.5, 0.025, 0.08).rotateZ(0.3), 18, th => radialAt(x.a1 + 0.28, rTail + 0.02, th), K.mat(N, 'stator', 0.45), { phase: 0.1 });
      K.ringOf(N, N.group, new THREE.CylinderGeometry(0.03, 0.03, 0.45, 8).rotateZ(Math.PI / 2), 4, th => radialAt(x.a1 + 0.05, rTail + 0.14, th), K.mat(N, 'dark'), { phase: 0.4 });
    } else {
      K.tag = 'nozzle';
      K.solid(P.exhaust, [[rTail, x.m1 + 0.3], [rTail + 0.07, x.m1 + 0.3], [0.82 * rTail + 0.06, x.e1], [0.82 * rTail, x.e1]], K.mat(P.exhaust, 'static', 0.45));
    }
  }

  /* ----- shafts: LP inside HP, with bearings ----- */
  const shaftMat = K.mat(P.shaft, 'rotor'), brg = K.mat(P.shaft, 'dark');
  P.shaft.rotor = new THREE.Group(); P.shaft.group.add(P.shaft.rotor);
  K.tag = null;
  K.solid(P.shaft, [[0.001, x.F], [0.045, x.F], [0.045, x.t2], [0.001, x.t2]], shaftMat, { cut: false, seg: 32, parent: P.shaft.rotor });
  K.solid(P.shaft, [[0.065, x.c0 - 0.06], [0.1, x.c0 - 0.06], [0.1, x.t1], [0.065, x.t1]], shaftMat, { seg: 40, parent: P.shaft.rotor });
  K.tag = 'bearing';
  for (const [xb, r0] of [[x.F + 0.15, 0.045], [x.c0 - 0.03, 0.1], [x.t1 - 0.06, 0.1], [x.t2 - 0.06, 0.045]] as [number, number][]) {
    K.solid(P.shaft, [[r0, xb - 0.035], [r0 + 0.06, xb - 0.035], [r0 + 0.06, xb + 0.035], [r0, xb + 0.035]], brg, { seg: 40 });
  }

  /* ----- casings: fan case, fan frame, aft cowl or full bypass duct, core cases ----- */
  const caseMat = K.mat(P.casing, 'static'), hw = K.mat(P.casing, 'dark'), frame = K.mat(P.casing, 'stator', 0.2);
  K.tag = null;   // fan case with its containment band
  K.solid(P.casing, [[rr(0.03), x.lip], [rr(0.09), x.lip - 0.03], [rr(0.17), x.lip + 0.05], [rr(0.21), x.F - 0.15], [rr(0.21), x.F + 0.3], [rr(0.15), x.F + 0.45], [rr(0.13), x.fc], [rr(0.05), x.fc], [rr(0.03), x.O], [rr(0.03), x.F], [rr(0.01), x.lip + 0.08]], caseMat);
  for (const xf of [x.lip + 0.05, x.F + 0.45, x.fc]) {
    K.solid(P.casing, [[rr(0.11), xf - 0.02], [rr(0.27), xf - 0.02], [rr(0.27), xf + 0.02], [rr(0.11), xf + 0.02]], caseMat, { seg: 96 });
    K.ringOf(P.casing, P.casing.group, new THREE.CylinderGeometry(0.014, 0.014, 0.07, 6).rotateZ(Math.PI / 2), 48, th => radialAt(xf, rr(0.23), th), hw, { phase: 0.03 });
  }
  if (!mix) {
    K.tag = 'fannozzle';   // aft cowl: its trailing edge is the fan nozzle
    K.solid(P.casing, [[rr(0.05), x.fc], [rr(0.13), x.fc], [(rr(0.13) + rB) / 2 + 0.04, x.fc + 0.35], [rB + 0.04, x.B], [rB, x.B], [(rr(0.05) + rB) / 2, x.fc + 0.35]], caseMat);
  } else {
    K.tag = null;   // bypass duct: the fan case carried on to the mixer, with flanges, then joined to the tailpipe
    K.solid(P.casing, [[rr(0.05), x.fc], [rr(0.13), x.fc], [rDuct + 0.08, x.t2], [rTail + 0.07, x.m1], [rTail, x.m1], [rDuct, x.t2]], caseMat);
    for (const xf of [(x.fc + x.t2) / 2, x.t2]) K.solid(P.casing, [[rDuct + 0.06, xf - 0.02], [rDuct + 0.16, xf - 0.02], [rDuct + 0.16, xf + 0.02], [rDuct + 0.06, xf + 0.02]], caseMat, { seg: 96 });
  }
  K.tag = 'splitter';
  K.solid(P.casing, [[0.64, x.S], [0.68, x.S + 0.15], [SPLIT, x.O], [SPLIT, x.fc], [0.7, x.fc], [0.66, x.O], [0.65, x.S + 0.15]], frame, { seg: 72 });
  K.tag = 'ogv';
  K.bladeRow(P.casing, P.casing.group, x.O + 0.1, R > 1.2 ? 40 : 28, { hub: SPLIT, tip: rr(0.03), cH: 0.18, cT: 0.2, bH: -0.35, bT: -0.45, camber: -0.06, t: 0.08 }, frame, true);
  K.tag = null;   // core cases: compressor, combustor, turbines, with flanges
  K.solid(P.casing, [[0.54, x.fc], [0.56, x.c0 + 0.3], [0.5, x.c1], [0.47, x.c1], [0.53, x.c0 + 0.3], [0.52, x.fc]], caseMat);
  K.solid(P.casing, [[0.5, x.c1], [0.62, x.d1 + 0.1], [0.64, x.b1], [0.6, x.b1], [0.6, x.d1 + 0.1], [0.47, x.c1 + 0.02]], caseMat);
  K.solid(P.casing, [[0.6, x.b1], [0.66, x.b1], [0.7, x.t1], [0.8, x.t2], [0.76, x.t2], [0.66, x.t1], [0.6, x.b1 + 0.02]], caseMat);
  for (const xf of [x.c1, x.b1, x.t1, x.t2]) {
    const rf = annulus(xf)[1] + 0.16;
    K.solid(P.casing, [[rf - 0.06, xf - 0.015], [rf + 0.04, xf - 0.015], [rf + 0.04, xf + 0.015], [rf - 0.06, xf + 0.015]], caseMat, { seg: 72 });
  }

  /* ----- externals ----- */
  const DOWN = Math.PI / 2, UP = Math.PI * 1.5;   // polar angles: π/2 below, 3π/2 on top; 0 faces the viewer's side
  const ext = new THREE.Group(); P.casing.group.add(ext);
  // accessory gearbox: a curved box on the lower fan case, driven by a radial shaft from the core
  K.tag = 'gearbox';
  const gbx = x.F + 0.55;
  for (let i = 0; i < 5; i++) {
    const ph = 0.35 + i * 0.16;
    const g = new THREE.BoxGeometry(0.34, 0.22, 0.3).translate(0, -rr(0.36), 0);
    K.mesh(P.casing, g.applyMatrix4(new THREE.Matrix4().makeRotationX(ph - DOWN)).translate(gbx, 0, 0), caseMat, ext);
  }
  K.mesh(P.casing, tube([polar(x.fc + 0.1, 0.56, 0.75), polar(x.fc - 0.1, (0.56 + rr(0.28)) / 2, 0.75), polar(gbx + 0.1, rr(0.28), 0.75)], 0.045), caseMat, ext);
  K.tag = 'starter';
  K.mesh(P.casing, new THREE.CylinderGeometry(0.11, 0.13, 0.36, 20).rotateZ(Math.PI / 2).translate(...polar(gbx - 0.32, rr(0.48), 0.45).toArray()), hw, ext);
  K.tag = 'generator';
  K.mesh(P.casing, new THREE.CylinderGeometry(0.17, 0.17, 0.42, 24).rotateZ(Math.PI / 2).translate(...polar(gbx + 0.36, rr(0.53), 0.9).toArray()), caseMat, ext);
  K.mesh(P.casing, new THREE.CylinderGeometry(0.06, 0.06, 0.12, 12).rotateZ(Math.PI / 2).translate(...polar(gbx + 0.62, rr(0.53), 0.9).toArray()), hw, ext);
  K.tag = 'fueltube';   // fuel pump on the gearbox, then a line along the core to the fuel manifold
  K.mesh(P.casing, new THREE.BoxGeometry(0.22, 0.18, 0.2).translate(...polar(gbx + 0.05, rr(0.45), 1.15).toArray()), hw, ext);
  K.mesh(P.casing, tube([polar(gbx + 0.05, rr(0.38), 1.15), polar(x.fc, rr(-0.02), 1.1), polar(x.fc + 0.3, 0.8, 1.0), polar(a - 0.18, 0.72, 0.9)], 0.02), hw, ext, 0);
  K.tag = 'manifold';
  K.mesh(P.casing, ring(a - 0.18, 0.72, 0.018), hw, ext, 0);
  K.tag = 'igniter';
  for (const ph of [0.55, 1.05]) K.mesh(P.casing, new THREE.CylinderGeometry(0.022, 0.022, 0.24, 10).applyMatrix4(radialAt(a + 0.12, 0.66, ph + DOWN)), hw, ext);
  K.tag = 'fadec';   // engine control unit on the upper fan case, away from the viewer
  K.mesh(P.casing, new THREE.BoxGeometry(0.4, 0.14, 0.3).translate(0, -rr(0.33), 0).applyMatrix4(new THREE.Matrix4().makeRotationX(3.7 - DOWN)).translate(x.F + 0.35, 0, 0), caseMat, ext);
  K.tag = 'oiltank';
  K.mesh(P.casing, new THREE.CapsuleGeometry(0.13, 0.32, 6, 16).rotateZ(Math.PI / 2).translate(...polar(x.F + 0.75, rr(0.38), 4.1).toArray()), caseMat, ext);
  K.tag = 'bleed';   // bleed-air ducts from the compressor case up to the pylon, and an anti-ice duct down the fan case
  for (const [x0, ph] of [[x.c0 + 0.35, 3.9], [x.c1 - 0.15, 4.25]] as [number, number][]) {
    K.mesh(P.casing, tube([polar(x0, 0.56, ph), polar(x0 + 0.05, (0.56 + rr(0)) / 2, ph + 0.08), polar(x.fc + 0.1, rr(-0.07), UP - 0.12), polar(x.fc - 0.05, rr(0.28), UP - 0.12)], 0.05), caseMat, ext);
  }
  K.mesh(P.casing, tube([polar(x.F + 0.95, rr(0.33), 0.05), polar(x.F + 0.95, rr(0.38), 0.5), polar(x.F + 0.9, rr(0.4), 0.95), polar(gbx + 0.15, rr(0.48), 1.2)], 0.055), caseMat, ext);
  K.mesh(P.casing, new THREE.CylinderGeometry(0.075, 0.075, 0.12, 16).applyMatrix4(radialAt(x.F + 0.95, rr(0.36), 0.4 + DOWN)), hw, ext);   // valve
  K.tag = 'harness';   // wiring bundles around the fan case flanges and down to the core sensors
  for (const xh of [x.lip + 0.12, x.F + 0.52, x.fc - 0.08]) K.mesh(P.casing, ring(xh, rr(0.26), 0.016, 0.1, Math.PI * 1.45), hw, ext, 0);
  // lines along the visible side of the fan case, with connector boxes
  for (let i = 0; i < 5; i++) {
    const ph = 0.12 + i * 0.22, r = rr(0.29) + 0.02 * (i % 2);
    K.tag = i % 2 ? 'fueltube' : 'harness';
    K.mesh(P.casing, tube([polar(x.lip + 0.2, r, ph), polar(x.F + 0.2, r + 0.03, ph + 0.04), polar(x.F + 0.7, r + 0.02, ph - 0.03), polar(x.fc - 0.05, r - 0.08, ph + 0.05), polar(x.fc + 0.25, 0.72, ph + 0.15)], 0.016), hw, ext, 0);
    K.tag = 'harness';
    K.mesh(P.casing, new THREE.BoxGeometry(0.08, 0.06, 0.08).translate(...polar(x.F + 0.2 + 0.15 * i, r + 0.04, ph + 0.04).toArray()), hw, ext);
  }
  for (const ph of [3.75, 3.95]) K.mesh(P.casing, tube([polar(x.F + 0.35, rr(0.28), ph), polar(x.fc, rr(0.03), ph + 0.1), polar(x.fc + 0.2, 0.75, ph + 0.2), polar(x.t1, 0.84, ph + 0.3)], 0.014), hw, ext, 0);
  K.tag = 'acc';   // turbine clearance control: rings of pipe that blow fan air on the turbine case
  for (let i = 0; i < 6; i++) {
    const xx = x.b1 + 0.08 + ((x.t2 - x.b1 - 0.16) * i) / 5;
    K.mesh(P.casing, ring(xx, annulus(xx)[1] + 0.21, 0.022), hw, ext, 0);
  }
  K.mesh(P.casing, tube([polar(x.fc, 0.9, 3.4), polar(x.b1 - 0.1, 0.9, 3.4), polar(x.b1 + 0.05, 0.78, 3.4)], 0.035), caseMat, ext, 0);
  K.tag = 'mount';   // forward mount on the fan case, aft mount on the turbine case, both on top
  K.mesh(P.casing, new THREE.BoxGeometry(0.3, 0.18, 0.24).translate(...polar(x.F + 0.45, rr(0.31), UP).toArray()), caseMat, ext);
  K.mesh(P.casing, new THREE.BoxGeometry(0.24, 0.3, 0.18).translate(...polar(x.t2 - 0.1, mix ? rDuct + 0.22 : 0.92, UP).toArray()), caseMat, ext);
  K.tag = null;

  engine.updateMatrixWorld(true);
  for (const p of Object.values(P)) p.box.setFromObject(p.group);
  engine.position.x = -L / 2;

  // flow: the core air takes the fan's compression, then the compressor; the HP turbine pays the
  // compressor (Tt4 → Tt45) and the LP turbine pays the fan for both streams (Tt45 → Tt5); mixed,
  // both streams meet at Tt6 and may be reheated to Tt7
  const tables = (r: CycleResult): { temps: [number, number][]; speed: [number, number][] } => {
    const T0 = r.T0, T2 = r.T[2] ?? T0, T13 = r.T[13] ?? T2, T3 = r.T[3] ?? T2, T4 = r.T[4] ?? T3, T5 = r.T[5] ?? T4, T9 = r.T[9] ?? T5, T6 = r.T[6] ?? T5;
    const T45 = T4 - (T3 - T13), V2 = 0.5 * speedOfSound(T2), V9 = r.ok ? r.V9 : Math.max(r.V0, V2);
    const rear: [number, number][] = mix ? [[x.m1, T6], ...(ab ? [[x.m1 + 0.5, T6], [x.m1 + 1.3, T9]] as [number, number][] : [])] : [];
    return {
      temps: [[-UPS, T0], [0, T2], [x.F, T2], [x.S, T13], [x.c0, T13], [x.c1, T3], [x.d1 + 0.1, T3], [x.b1 - 0.2, T4], [x.b1, T4], [x.t1, T45], [x.t2, T5], ...rear, [L, T9], [L + DNS, T9]],
      speed: [[-UPS, Math.max(r.V0, 0.3 * V2)], [0, Math.max(r.V0, 0.5 * V2) * 0.5 + V2 * 0.5], [x.F, V2], [x.c0, 0.5 * speedOfSound(T13)], [x.c1, 0.3 * speedOfSound(T3)],
        [x.d1 + 0.1, 0.1 * speedOfSound(T3)], [x.b1 - 0.2, 0.12 * speedOfSound(T4)], [x.b1, 0.5 * speedOfSound(T4)], [x.t2, 0.45 * speedOfSound(T5)],
        ...(mix ? [[x.m1, 0.3 * speedOfSound(T6)], [x.e1 - 0.3, 0.8 * speedOfSound(T9)]] as [number, number][] : []), [L, V9], [L + DNS, V9]],
    };
  };
  const bypassTables = (r: CycleResult): { temps: [number, number][]; speed: [number, number][] } => {
    const T0 = r.T0, T2 = r.T[2] ?? T0, T13 = r.T[13] ?? T2, T6 = r.T[6] ?? T13, T9 = r.T[9] ?? T6, V2 = 0.5 * speedOfSound(T2);
    const Vj = r.ok && r.fan ? r.fan.V19 : Math.max(r.V0, V2);
    return mix
      ? {
          temps: [[-UPS, T0], [0, T2], [x.F, T2], [x.F + 0.2, T13], [x.t2, T13], [x.m1, T6], ...(ab ? [[x.m1 + 0.5, T6], [x.m1 + 1.3, T9]] as [number, number][] : []), [L + DNS, T9]],
          speed: [[-UPS, Math.max(r.V0, 0.3 * V2)], [x.F, V2], [x.O, 0.45 * speedOfSound(T13)], [x.t2, 0.4 * speedOfSound(T13)], [x.m1, 0.3 * speedOfSound(T6)], [x.e1 - 0.3, 0.8 * speedOfSound(T9)], [L, Vj], [L + DNS, Vj]],
        }
      : {
          temps: [[-UPS, T0], [0, T2], [x.F, T2], [x.F + 0.2, T13], [L + DNS, T13]],
          speed: [[-UPS, Math.max(r.V0, 0.3 * V2)], [x.F, V2], [x.O, 0.45 * speedOfSound(T13)], [x.B, Vj], [L + DNS, Vj]],
        };
  };
  return {
    id: 'turbofan', engine, parts: P, axis: ['fan', 'comp', 'burner', 'turb', ...(mix ? ['mixer'] : []), ...(ab ? ['ab'] : []), 'exhaust'], L, annulus, tables,
    bypass: { share: Math.min(0.75, 0.3 + 0.06 * shape.alpha), annulus: bypassAnnulus, tables: bypassTables },
    rotors: [P.fan.rotor!, P.comp.rotor!, P.turb.rotor!, P.shaft.rotor!], tags: K.tags,
  };
}
