import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Geometry kit for the engine models: revolved solids with a 90° cutaway and hatched cut faces,
 * airfoil blade rows, rings of small hardware. Pure functions of their arguments; no React.
 * Style (ARCHITECTURE decision 2026-11-28): opaque technical illustration, flat shading, ink edges,
 * section hatching on cut faces, no transparency.
 */

export type MatBase = 'static' | 'stator' | 'rotor' | 'dark';

export interface Part {
  id: string;
  /** callout anchor in engine space */
  anchor: [number, number, number];
  group: THREE.Group;
  mats: THREE.MeshLambertMaterial[];
  hatch: THREE.ShaderMaterial | null;
  edge: THREE.LineBasicMaterial;
  meshes: THREE.Mesh[];
  /** bounding box in engine space, for the exploded layout */
  box: THREE.Box3;
  /** 0 … 1, how much the part has faded toward the paper (animated) */
  dim: number;
  rotor?: THREE.Group;
}

export const CUT_LEN = Math.PI * 1.5;
/** blade direction (y, z) = (cos, sin): inside the removed quadrant */
export const inCut = (th: number) => Math.cos(th) > 0.03 && Math.sin(th) > 0.03;
/** lathe angle convention: φ = π/2 points to −y (below) */
export const polar = (x: number, r: number, phi: number) => new THREE.Vector3(x, -r * Math.sin(phi), r * Math.cos(phi));
export const radialAt = (x: number, r: number, th: number) =>
  new THREE.Matrix4().makeTranslation(x, 0, 0).multiply(new THREE.Matrix4().makeRotationX(th)).multiply(new THREE.Matrix4().makeTranslation(0, r, 0));
export const tube = (points: THREE.Vector3[], radius: number) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), Math.max(16, points.length * 10), radius, 8, false);

function hatchMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uFill: { value: new THREE.Color() }, uInk: { value: new THREE.Color() } },
    vertexShader: 'attribute vec2 aH; varying vec2 vH; void main(){ vH = aH; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `
      uniform vec3 uFill; uniform vec3 uInk; varying vec2 vH;
      void main(){
        float s = (vH.x + vH.y) * 22.0;
        float w = fwidth(s);
        float l = 1.0 - smoothstep(0.08, 0.08 + w * 1.5, abs(fract(s) - 0.5));
        gl_FragColor = vec4(mix(uFill, uInk, l * 0.75), 1.0);
      }`,
  });
}

/** Builder context: carries the sub-part tag of the meshes being made (links glossary terms to geometry). */
export class Kit {
  tag: string | null = null;
  readonly tags = new Set<string>();

  part(id: string, anchor: [number, number, number]): Part {
    return { id, anchor, group: new THREE.Group(), mats: [], hatch: null, edge: new THREE.LineBasicMaterial(), meshes: [], box: new THREE.Box3(), dim: 0 };
  }

  /** A material owned by the part, so the part can dim or highlight as a unit. tint = share of temperature color. */
  mat(part: Part, base: MatBase, tint = 0): THREE.MeshLambertMaterial {
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    m.userData = { base, tint };
    part.mats.push(m);
    return m;
  }

  private own(part: Part, mesh: THREE.Mesh, parent: THREE.Object3D) {
    mesh.userData.part = part.id;
    mesh.userData.tag = this.tag;
    if (this.tag) this.tags.add(this.tag);
    parent.add(mesh);
    part.meshes.push(mesh);
  }

  mesh(part: Part, geom: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D = part.group, edges = 28): THREE.Mesh {
    const mesh = new THREE.Mesh(geom, mat);
    this.own(part, mesh, parent);
    if (edges) mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geom, edges), part.edge));
    return mesh;
  }

  /** Revolved solid from a closed profile [[r, x], …]. cut = 270° plus hatched caps on both cut faces. */
  solid(part: Part, profile: [number, number][], mat: THREE.Material, { cut = true, seg = 72, parent = part.group }: { cut?: boolean; seg?: number; parent?: THREE.Object3D } = {}): THREE.Mesh {
    const g = new THREE.LatheGeometry(profile.map(([r, x]) => new THREE.Vector2(r, x)), seg, 0, cut ? CUT_LEN : Math.PI * 2);
    g.rotateZ(-Math.PI / 2);
    const mesh = this.mesh(part, g, mat, parent);
    if (cut) {
      const sg = new THREE.ShapeGeometry(new THREE.Shape(profile.map(([r, x]) => new THREE.Vector2(x, r))));
      const pos = sg.attributes.position!;
      const hA = new Float32Array(pos.count * 2);
      for (let i = 0; i < pos.count; i++) { hA[i * 2] = pos.getX(i); hA[i * 2 + 1] = pos.getY(i); }
      const capA = sg.clone(), capB = sg.clone();
      for (let i = 0; i < pos.count; i++) {
        const X = pos.getX(i), Rr = pos.getY(i);
        capA.attributes.position!.setXYZ(i, X, 0, Rr); // face at angle 0
        capB.attributes.position!.setXYZ(i, X, Rr, 0); // face at angle 270°
      }
      part.hatch ??= hatchMaterial();
      for (const c of [capA, capB]) {
        c.setAttribute('aH', new THREE.BufferAttribute(hA, 2));
        this.own(part, new THREE.Mesh(c, part.hatch), parent);
      }
      sg.dispose();
    }
    return mesh;
  }

  /** A row of airfoil blades merged into one mesh (one draw call); fixed rows skip the cut quadrant. */
  bladeRow(part: Part, parent: THREE.Object3D, x: number, n: number, spec: BladeSpec, mat: THREE.Material, fixed: boolean): void {
    const one = bladeGeom(spec), oneEdges = new THREE.EdgesGeometry(one, 35);
    const gs: THREE.BufferGeometry[] = [], es: THREE.BufferGeometry[] = [], m4 = new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      const th = (i / n) * Math.PI * 2 + 0.11;
      if (fixed && inCut(th)) continue;
      m4.makeTranslation(x, 0, 0).multiply(new THREE.Matrix4().makeRotationX(th));
      gs.push(one.clone().applyMatrix4(m4));
      es.push(oneEdges.clone().applyMatrix4(m4));
    }
    const mesh = new THREE.Mesh(mergeGeometries(gs), mat);
    this.own(part, mesh, parent);
    mesh.add(new THREE.LineSegments(mergeGeometries(es), part.edge));
    one.dispose(); oneEdges.dispose();
    for (const g of [...gs, ...es]) g.dispose();
  }

  /** Small repeated hardware around the axis (bolts, swirlers, holes), merged. */
  ringOf(part: Part, parent: THREE.Object3D, geom: THREE.BufferGeometry, count: number, place: (th: number) => THREE.Matrix4, mat: THREE.Material, { skipCut = true, edges = 40, phase = 0 } = {}): void {
    const gs: THREE.BufferGeometry[] = [], es: THREE.BufferGeometry[] = [], eg = edges ? new THREE.EdgesGeometry(geom, edges) : null;
    for (let i = 0; i < count; i++) {
      const th = (i / count) * Math.PI * 2 + phase;
      if (skipCut && inCut(th)) continue;
      const m4 = place(th);
      gs.push(geom.clone().applyMatrix4(m4));
      if (eg) es.push(eg.clone().applyMatrix4(m4));
    }
    const mesh = new THREE.Mesh(mergeGeometries(gs), mat);
    this.own(part, mesh, parent);
    if (eg) mesh.add(new THREE.LineSegments(mergeGeometries(es), part.edge));
  }
}

export interface BladeSpec { hub: number; tip: number; cH: number; cT: number; bH: number; bT: number; camber?: number; t?: number }

/** Airfoil blade: NACA-like thickness, parabolic camber, stagger twisting from hub to tip. */
export function bladeGeom({ hub, tip, cH, cT, bH, bT, camber = 0.05, t = 0.1 }: BladeSpec): THREE.BufferGeometry {
  const S = 4, N = 8, xs: number[] = [];
  for (let i = 0; i <= N; i++) xs.push(0.5 - 0.5 * Math.cos((Math.PI * i) / N));
  const ring: [number, number][] = [...xs.map((x): [number, number] => [x, 1]), ...xs.slice(1, N).reverse().map((x): [number, number] => [x, -1])];
  const Mn = ring.length, pos: number[] = [], idx: number[] = [];
  for (let j = 0; j <= S; j++) {
    const k = j / S, r = hub + (tip - hub) * k, c = cH + (cT - cH) * k, b = bH + (bT - bH) * k;
    for (const [x, side] of ring) {
      const yt = 5 * t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1015 * x ** 4);
      const s = (x - 0.5) * c, n = (camber * 4 * x * (1 - x) + side * yt) * c;
      pos.push(s * Math.cos(b) - n * Math.sin(b), r, s * Math.sin(b) + n * Math.cos(b));
    }
  }
  for (let j = 0; j < S; j++) for (let i = 0; i < Mn; i++) {
    const a = j * Mn + i, b2 = j * Mn + ((i + 1) % Mn), c2 = a + Mn, d = b2 + Mn;
    idx.push(a, b2, d, a, d, c2);
  }
  const top = S * Mn;
  pos.push(0, tip, 0);
  const ci = pos.length / 3 - 1;
  for (let i = 0; i < Mn; i++) idx.push(top + i, top + ((i + 1) % Mn), ci);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Linear interpolation in a table [[x, a, b], …] of the gas path: returns [hub, tip]. */
export function annulusOf(GP: [number, number, number][]): (x: number) => [number, number] {
  return (xx) => {
    const first = GP[0]!, last = GP[GP.length - 1]!;
    if (xx <= first[0]) return [first[1], first[2]];
    for (let i = 1; i < GP.length; i++) {
      const [xb, hb, tb] = GP[i]!;
      if (xx <= xb) {
        const [xa, ha, ta] = GP[i - 1]!, k = (xx - xa) / (xb - xa);
        return [ha + (hb - ha) * k, ta + (tb - ta) * k];
      }
    }
    return [last[1], last[2]];
  };
}
