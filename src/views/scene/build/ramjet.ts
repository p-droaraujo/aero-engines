import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { speedOfSound, type CycleResult, type Station } from '../../../physics';
import { Kit, annulusOf, inCut, polar, radialAt, tube } from './kit';
import { DNS, UPS, type BuiltEngine } from './types';

/** Ramjet model: spike inlet · diffuser · spray bars + V-gutter flameholders · liner · C-D nozzle. */
export function buildRamjet(): BuiltEngine {
  const K = new Kit();
  const x = { lip: 0.7, d1: 2.9, b1: 5.7, th: 6.4, e1: 7.3 }, L = x.e1;
  const GP: [number, number, number][] = [[0.0, 0.0, 0.72], [0.7, 0.33, 0.75], [1.4, 0.42, 0.9], [2.1, 0.38, 0.92], [2.6, 0.2, 0.93], [2.9, 0.0, 0.92],
    [5.7, 0.0, 0.9], [6.4, 0.0, 0.57], [7.3, 0.0, 0.79]];
  const annulus = annulusOf(GP);
  const P = {
    inlet: K.part('inlet', [1.2, 1.0, 0]),
    burner: K.part('burner', [4.1, 1.0, 0]),
    nozzle: K.part('nozzle', [6.6, 0.95, 0]),
    casing: K.part('casing', [3.4, 1.2, 0]),
  };
  const engine = new THREE.Group();
  for (const p of Object.values(P)) engine.add(p.group);

  /* inlet: spike (centerbody), cowl and diffuser, support struts */
  K.tag = 'spike';
  K.solid(P.inlet, [[0.001, 0], [0.18, 0.45], [0.33, 0.7], [0.42, 1.4], [0.38, 2.1], [0.2, 2.6], [0.001, 2.8]], K.mat(P.inlet, 'static'));
  K.tag = null;
  K.solid(P.inlet, [[0.74, x.lip], [0.8, x.lip + 0.02], [0.97, 1.2], [1.0, x.d1], [0.94, x.d1], [0.92, 1.6], [0.75, x.lip + 0.08]], K.mat(P.inlet, 'static'));
  K.bladeRow(P.inlet, P.inlet.group, 1.9, 4, { hub: 0.38, tip: 0.93, cH: 0.5, cT: 0.45, bH: 0, bT: 0, camber: 0, t: 0.08 }, K.mat(P.inlet, 'stator'), true);

  /* combustor: spray bars, two V-gutter rings, cooling liner */
  const darkB = K.mat(P.burner, 'dark'), linerMat = K.mat(P.burner, 'static', 0.55);
  K.tag = 'fuelinjector';
  const bar = new THREE.CylinderGeometry(0.018, 0.018, 0.62, 8);
  K.ringOf(P.burner, P.burner.group, bar, 10, th => radialAt(3.1, 0.6, th), darkB, { phase: 0.2 });
  K.tag = 'flameholder';
  for (const rr of [0.34, 0.66]) {
    K.solid(P.burner, [[rr - 0.07, 3.55], [rr, 3.4], [rr + 0.07, 3.55], [rr + 0.05, 3.55], [rr, 3.45], [rr - 0.05, 3.55]], K.mat(P.burner, 'stator', 0.4), { seg: 64 });
  }
  const gutter = new THREE.BoxGeometry(0.1, 0.32, 0.03);
  K.ringOf(P.burner, P.burner.group, gutter, 6, th => radialAt(3.48, 0.5, th), K.mat(P.burner, 'stator', 0.4), { phase: 0.5 });
  K.tag = 'liner';
  K.solid(P.burner, [[0.86, 3.7], [0.89, 3.7], [0.89, x.b1], [0.86, x.b1]], linerMat);
  K.tag = null;

  /* nozzle: converging–diverging */
  K.tag = 'cdnozzle';
  K.solid(P.nozzle, [[0.9, x.b1], [1.0, x.b1], [0.98, x.th], [0.86, x.e1], [0.8, x.e1], [0.57, x.th]], K.mat(P.nozzle, 'static', 0.45));
  K.tag = null;

  /* casing: combustor case, flanges and bolts; externals */
  const caseMat = K.mat(P.casing, 'static'), hw = K.mat(P.casing, 'dark');
  K.solid(P.casing, [[0.93, x.d1], [1.02, x.d1], [1.02, x.b1], [0.93, x.b1]], caseMat);
  for (const xf of [x.d1, x.b1]) {
    K.solid(P.casing, [[0.98, xf - 0.025], [1.1, xf - 0.025], [1.1, xf + 0.025], [0.98, xf + 0.025]], caseMat, { seg: 72 });
    K.ringOf(P.casing, P.casing.group, new THREE.CylinderGeometry(0.018, 0.018, 0.09, 6).rotateZ(Math.PI / 2), 28, th => radialAt(xf, 1.06, th), hw, { phase: 0.05 });
  }
  const ext = new THREE.Group(); P.casing.group.add(ext);
  const DOWN = Math.PI / 2, UP = Math.PI * 1.5;
  K.tag = 'manifold';
  K.mesh(P.casing, new THREE.TorusGeometry(1.14, 0.03, 8, 96).rotateY(Math.PI / 2).translate(3.1, 0, 0), hw, ext, 0);
  const feeds = [];
  for (let i = 0; i < 10; i++) { const th = (i / 10) * Math.PI * 2 + 0.2; if (inCut(th)) continue; feeds.push(new THREE.CylinderGeometry(0.014, 0.014, 0.14, 6).applyMatrix4(radialAt(3.1, 1.06, th))); }
  K.mesh(P.casing, mergeGeometries(feeds), hw, ext, 0);
  K.tag = 'fueltube';   // fuel control unit underneath, and its line to the manifold
  K.mesh(P.casing, new THREE.BoxGeometry(0.7, 0.22, 0.36).translate(3.9, -1.18, 0), caseMat, ext);
  K.mesh(P.casing, tube([polar(3.6, 1.18, DOWN), polar(3.3, 1.2, DOWN + 0.1), polar(3.1, 1.17, DOWN + 0.2)], 0.025), hw, ext, 0);
  K.tag = 'harness';   // leads from the control unit to the igniter and to two pressure/temperature probes
  for (const [xp, ph] of [[2.95, 0.5], [5.4, 0.35]] as [number, number][]) {
    K.mesh(P.casing, new THREE.CylinderGeometry(0.03, 0.03, 0.12, 10).applyMatrix4(radialAt(xp, 1.06, ph + DOWN)), hw, ext);
    K.mesh(P.casing, tube([polar(3.9, 1.22, DOWN - 0.25), polar((3.9 + xp) / 2, 1.14, (DOWN - 0.25 + ph) / 2), polar(xp, 1.1, ph)], 0.014), hw, ext, 0);
  }
  K.mesh(P.casing, tube([polar(4.1, 1.22, DOWN + 0.2), polar(3.95, 1.2, DOWN + 0.45), polar(3.9, 1.18, DOWN + 0.6)], 0.014), hw, ext, 0);
  K.tag = 'igniter';
  K.mesh(P.casing, new THREE.CylinderGeometry(0.035, 0.035, 0.4, 10).applyMatrix4(radialAt(3.9, 1.0, DOWN + 0.6 + Math.PI / 2)), hw, ext);
  K.mesh(P.casing, new THREE.BoxGeometry(0.1, 0.1, 0.16).translate(...polar(3.9, 1.22, DOWN + 0.6).toArray()), hw, ext);
  K.tag = 'mount';
  for (const xm of [3.3, 5.2]) {
    const g = new THREE.Group(); g.rotation.x = UP - Math.PI / 2; ext.add(g);
    K.mesh(P.casing, new THREE.BoxGeometry(0.22, 0.2, 0.14).translate(xm, -1.12, 0), caseMat, g);
    K.mesh(P.casing, new THREE.CylinderGeometry(0.06, 0.06, 0.16, 14).translate(xm, -1.29, 0), hw, g);
  }
  K.tag = null;

  engine.updateMatrixWorld(true);
  for (const p of Object.values(P)) p.box.setFromObject(p.group);
  engine.position.x = -L / 2;
  const tables = (r: CycleResult): { temps: [number, number][]; speed: [number, number][] } => {
    const T = Object.fromEntries(([0, 2, 3, 4, 5, 9] as const).map((k) => [k, r.T[k] ?? r.T0])) as Record<Station, number>, V2 = 0.2 * speedOfSound(T[2]), V9 = r.ok ? r.V9 : Math.max(r.V0, V2);
    return {
      temps: [[-UPS, T[0]], [0, T[0]], [x.lip, T[2]], [3.3, T[2]], [4.2, T[4]], [L, T[9]], [L + DNS, T[9]]],
      speed: [[-UPS, Math.max(r.V0, 0.5 * V2)], [x.lip, Math.max(r.V0, V2) * 0.6 + V2 * 0.4], [2.4, V2], [3.3, V2], [4.2, 0.15 * speedOfSound(T[4])],
        [x.b1, 0.2 * speedOfSound(T[4])], [x.th, speedOfSound(T[4] / 1.2)], [L, V9], [L + DNS, V9]],
    };
  };
  return { id: 'ramjet', engine, parts: P, axis: ['inlet', 'burner', 'nozzle'], L, annulus, tables, rotors: [], tags: K.tags };
}

