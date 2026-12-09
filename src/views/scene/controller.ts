import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ENGINES, type Engine, type EngineId, type Inputs } from '../../content';
import { drawnStages, type CycleResult } from '../../physics';
import { compute, inputsOf, itemOf, useApp, type AppState } from '../../navigator';
import { fq, fv, units } from '../../lib/units';
import { buildRamjet } from './build/ramjet';
import { buildTurbojet } from './build/turbojet';
import { buildTurbofan } from './build/turbofan';
import { buildTurboprop } from './build/turboprop';
import type { Part } from './build/kit';
import { explodeOffsets } from './build/explode';
import { DNS, UPS, type BuiltEngine } from './build/types';
import { readTokens, tempColor, type Tokens } from './tokens';

/**
 * Everything that moves in the 3D view, run once per frame from the requestAnimationFrame loop:
 * it reads the store with getState() and mutates the scene directly, so a slider drag never
 * re-renders React. Motion is frame-rate-independent damping, x += (target − x)·(1 − e^(−r·dt)).
 */

const ISO = new THREE.Vector3(7, 7, 10.5);
const VIEWS = { iso: ISO.clone().normalize(), below: new THREE.Vector3(6, -5, 10).normalize() };
const NPART = 1100, VIS = 0.004; // flow particles; scene units per second per m/s

const interp = (tbl: [number, number][], x: number): number => {
  if (x <= tbl[0]![0]) return tbl[0]![1];
  for (let i = 1; i < tbl.length; i++) {
    const [xb, vb] = tbl[i]!;
    if (x <= xb) { const [xa, va] = tbl[i - 1]!; return va + ((vb - va) * (x - xa)) / (xb - xa); }
  }
  return tbl[tbl.length - 1]![1];
};

/** Turbofan core stages: the compression left after the fan root, πc/πf. */
const coreStagesOf = (i: Inputs) => drawnStages(Math.max(1, (i.pic ?? 1) / (i.pif ?? 1)));
/** The fan's size follows the bypass ratio (the slider's, or the one the mixer sets), in steps of 0.25. */
const turbofanShape = (i: Inputs) => {
  const mix = i.mix === 1, ab = mix && i.ab === 1;
  const a = mix ? (compute(ENGINES.turbofan, i, useApp.getState().cycle).fan?.alpha ?? 1) : (i.alpha ?? 0);
  return { alpha: Math.round(Math.min(12, Math.max(0, a)) * 4) / 4, mix, ab };
};
/** Each engine's model, and the key that changes only when its geometry must be rebuilt. */
const MODELS: Record<EngineId, { build: (i: Inputs) => BuiltEngine; key: (i: Inputs) => string }> = {
  ramjet: { build: () => buildRamjet(), key: () => '' },
  turbojet: { build: (i) => buildTurbojet(drawnStages(i.pic ?? 1), i.ab === 1), key: (i) => `${drawnStages(i.pic ?? 1)}:${i.ab ?? 0}` },
  turboprop: { build: (i) => buildTurboprop(drawnStages(i.pic ?? 1)), key: (i) => `${drawnStages(i.pic ?? 1)}` },
  turbofan: { build: (i) => buildTurbofan(coreStagesOf(i), turbofanShape(i)), key: (i) => { const t = turbofanShape(i); return `${coreStagesOf(i)}:${t.alpha}:${t.mix}:${t.ab}`; } },
};
const build = (id: EngineId, s: AppState): BuiltEngine => MODELS[id].build(inputsOf(s));
const shapeKey = (s: AppState) => `${s.engine}:${MODELS[s.engine].key(inputsOf(s))}`;

/** ms a new model shape must hold before the geometry is rebuilt */
const SETTLE = 140;

interface Label { el: HTMLDivElement; v: HTMLSpanElement; line: SVGPathElement; dot: SVGCircleElement }

export class SceneController {
  private E!: BuiltEngine;
  private C!: Engine;
  private key = '';
  /** a shape change waiting for the sliders to settle: rebuilding costs several frames */
  private pending: { key: string; at: number } | null = null;
  private tok!: Tokens;
  private dark = false;
  private controls: OrbitControls;
  private explode = 0;
  private frameSpan = 4;
  private camTarget = new THREE.Vector3();
  private camGoal: THREE.Vector3 | null = VIEWS.iso;
  private pan = new THREE.Vector3();
  private dragging = false;
  private recenterSeen = -1;
  private results: CycleResult | null = null;
  /** the unit system the labels were written in */
  private sys = units.sys;
  private pickables: THREE.Mesh[] = [];
  private litTag: string | null = null;
  private HI = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  private HIedge = new THREE.LineBasicMaterial();
  private flow = { pts: null as THREE.Points | null, s: new Float32Array(NPART), th: new Float32Array(NPART), f: new Float32Array(NPART), lut: [] as THREE.Color[], temps: [] as [number, number][], speed: [] as [number, number][], btemps: [] as [number, number][], bspeed: [] as [number, number][] };
  private labels = new Map<string, Label>();
  private size = { w: 1, h: 1 };
  private reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private tmp = new THREE.Vector3();
  private tmpC = new THREE.Color();
  private isoRot: THREE.Matrix4;
  private downAt: [number, number] | null = null;
  private ray = new THREE.Raycaster();
  private disposers: (() => void)[] = [];

  constructor(
    private scene: THREE.Scene,
    private camera: THREE.OrthographicCamera,
    private dom: HTMLElement,
    private overlay: HTMLDivElement,
    private leaders: SVGSVGElement,
  ) {
    camera.position.copy(ISO);
    camera.near = 0.1;
    camera.far = 200;
    const c = new OrbitControls(camera, dom);
    c.enablePan = true; c.screenSpacePanning = true; c.enableDamping = true; c.dampingFactor = 0.08; c.minZoom = 0.6; c.maxZoom = 4;
    // touch: vertical swipes scroll the page (the stage is most of a phone screen); sideways swipes orbit, two fingers zoom
    if (matchMedia('(pointer: coarse)').matches) dom.style.touchAction = 'pan-y';
    this.controls = c;
    const off = new THREE.Vector3();
    const onStart = () => { this.camGoal = null; this.dragging = true; };
    const onEnd = () => { this.dragging = false; this.pan.add(off.copy(c.target).sub(this.camTarget)); };
    c.addEventListener('start', onStart);
    c.addEventListener('end', onEnd);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x9a907f, 2.0));
    const sun = new THREE.DirectionalLight(0xffffff, 1.5); sun.position.set(3, 9, 7); scene.add(sun);
    const fill = new THREE.DirectionalLight(0xffffff, 0.5); fill.position.set(-6, -2, 4); scene.add(fill);
    // frame in a fixed iso view, so the auto-fit doesn't change while the user orbits
    const isoCam = new THREE.OrthographicCamera();
    isoCam.position.copy(ISO); isoCam.lookAt(0, 0, 0); isoCam.updateMatrixWorld();
    this.isoRot = isoCam.matrixWorldInverse.clone().setPosition(0, 0, 0);
    const down = (e: PointerEvent) => { this.downAt = [e.clientX, e.clientY]; };
    const up = (e: PointerEvent) => this.pick(e);
    dom.addEventListener('pointerdown', down);
    dom.addEventListener('pointerup', up);
    this.disposers.push(() => { dom.removeEventListener('pointerdown', down); dom.removeEventListener('pointerup', up); c.removeEventListener('start', onStart); c.removeEventListener('end', onEnd); c.dispose(); });
    this.setTheme(document.documentElement.dataset.theme === 'dark');
  }

  setTheme(dark: boolean): void {
    this.dark = dark;
    this.tok = readTokens(dark);
    this.HI.color.copy(this.tok['m-static']).lerp(this.tok.signal, 0.7);
    this.HIedge.color.copy(this.tok.signal);
    this.flow.lut = Array.from({ length: 65 }, (_, i) => tempColor(this.tok, 200 + (1800 * i) / 64));
    if (this.results) this.applyResults(this.results);
  }

  get isDark(): boolean { return this.dark; }

  resize(w: number, h: number): void {
    this.size = { w, h };
    this.updateFrustum();
  }

  private updateFrustum() {
    const { w, h } = this.size, a = w / h || 1.6, s = this.frameSpan;
    Object.assign(this.camera, { left: -s * a, right: s * a, top: s, bottom: -s });
    this.camera.updateProjectionMatrix();
  }

  /* ---------- engine (re)build: only when the shape changes ---------- */
  private ensureEngine(s: AppState) {
    const key = shapeKey(s);
    if (key === this.key) { this.pending = null; return; }
    // a new engine builds at once; a new shape of the same engine waits until the key holds for
    // SETTLE ms, so dragging a slider never rebuilds the model on every step
    const now = performance.now();
    if (this.E && this.E.id === s.engine) {
      if (this.pending?.key !== key) { this.pending = { key, at: now }; return; }
      if (now - this.pending.at < SETTLE) return;
    }
    this.pending = null;
    this.key = key;
    if (this.E) {
      this.scene.remove(this.E.engine);
      this.E.engine.traverse((o) => { (o as THREE.Mesh).geometry?.dispose(); });
    }
    this.litTag = null;
    this.C = ENGINES[s.engine];
    this.E = build(s.engine, s);
    this.scene.add(this.E.engine);
    this.pickables = [];
    this.E.engine.traverse((o) => { if ((o as THREE.Mesh).isMesh && o.userData.part) this.pickables.push(o as THREE.Mesh); });
    this.buildFlow();
    this.buildLabels();
    this.results = null;
  }

  private buildFlow() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NPART * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(NPART * 3), 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 2.5, sizeAttenuation: false, vertexColors: true, transparent: true }));
    const f = this.flow;
    for (let i = 0; i < NPART; i++) {
      f.s[i] = -UPS + Math.random() * (this.E.L + UPS + DNS);
      f.th[i] = 0.08 + Math.random() * (Math.PI / 2 - 0.16);
      f.f[i] = 0.12 + Math.random() * 0.76;
    }
    f.pts = pts;
    this.E.engine.add(pts);
  }

  /** language change: callout names and values */
  relabel(): void {
    if (!this.E) return;
    for (const [id, l] of this.labels) l.el.querySelector('.k')!.textContent = (this.C.parts[id]?.short ?? id).toUpperCase();
    if (this.results) this.applyResults(this.results);
  }

  private buildLabels() {
    this.overlay.querySelectorAll('.label').forEach((l) => l.remove());
    this.leaders.innerHTML = '';
    this.labels.clear();
    const NS = 'http://www.w3.org/2000/svg';
    for (const id of Object.keys(this.E.parts)) {
      const info = this.C.parts[id];
      const el = document.createElement('div');
      el.className = 'label';
      const k = document.createElement('span'); k.className = 'k'; k.textContent = (info?.short ?? id).toUpperCase();
      const v = document.createElement('span'); v.className = 'v';
      el.append(k, v);
      this.overlay.appendChild(el);
      const line = document.createElementNS(NS, 'path'); line.setAttribute('class', 'leader');
      const dot = document.createElementNS(NS, 'circle'); dot.setAttribute('r', '2.5'); dot.setAttribute('class', 'dot');
      this.leaders.append(line, dot);
      this.labels.set(id, { el, v, line, dot });
    }
  }

  /** new results: flow tables and the temperatures on the labels */
  private applyResults(r: CycleResult) {
    this.results = r;
    this.sys = units.sys;
    Object.assign(this.flow, this.E.tables(r));
    if (this.E.bypass) { const b = this.E.bypass.tables(r); this.flow.btemps = b.temps; this.flow.bspeed = b.speed; }
    for (const [id, l] of this.labels) {
      const st = this.C.parts[id]?.stations;
      l.v.textContent = st ? `${fv('T', r.T[st[0]] ?? 0)} → ${fq('T', r.T[st[1]] ?? 0)}` : '';
      l.v.hidden = !st;
    }
  }

  private offsets(e: number) {
    return explodeOffsets(this.E.parts, this.E.axis, e);
  }

  private shown(id: string, s: AppState) {
    return id !== 'casing' || (s.view.casing && !(itemOf(s).scene.hide ?? []).includes(id));
  }

  private fit(ids: string[], o: Record<string, [number, number]>) {
    const pts: THREE.Vector3[] = [];
    const L2 = this.E.L / 2;
    for (const id of ids) {
      const b = this.E.parts[id]!.box, [ox, oy] = o[id] ?? [0, 0];
      for (let c = 0; c < 8; c++) pts.push(new THREE.Vector3(c & 1 ? b.max.x : b.min.x, c & 2 ? b.max.y : b.min.y, c & 4 ? b.max.z : b.min.z).add(new THREE.Vector3(ox - L2, oy, 0)));
    }
    const center = new THREE.Box3().setFromPoints(pts).getCenter(new THREE.Vector3());
    let hx = 0, hy = 0;
    for (const q of pts) { const d = q.sub(center).applyMatrix4(this.isoRot); hx = Math.max(hx, Math.abs(d.x)); hy = Math.max(hy, Math.abs(d.y)); }
    const a = this.size.w / this.size.h || 1.6;
    return { center, span: Math.max(hy + 0.5, hx / a) * 1.12 }; // +0.5 leaves room for the labels above
  }

  private layout(s: AppState, target: number) {
    const o = this.offsets(target), sc = itemOf(s).scene;
    const id = target > 0 || s.picked ? (s.picked ?? sc.focus ?? null) : null;
    const visible = Object.keys(this.E.parts).filter((p) => this.shown(p, s));
    const AX = this.E.axis, i = id ? AX.indexOf(id) : -1;
    const f = this.fit(id ? (i < 0 ? visible : AX.slice(Math.max(0, i - 1), i + 2)) : visible, o);
    // module items center on the module; shaft and casing frame the whole set
    if (id && i >= 0) {
      const [ox, oy] = o[id]!;
      this.E.parts[id]!.box.getCenter(f.center).add(new THREE.Vector3(ox - this.E.L / 2, oy, 0));
      f.center.z = 0;
    }
    return f;
  }

  /* ---------- per-part colors: dimmed parts fade toward paper, never transparent ---------- */
  private paint(p: Part, active: string | null) {
    const tok = this.tok, st = this.C.parts[p.id]?.stations, r = this.results!;
    const T = st ? ((r.T[st[0]] ?? 0) + (r.T[st[1]] ?? 0)) / 2 : null;
    const hi = active === p.id && !this.litTag;
    for (const m of p.mats) {
      const { base, tint } = m.userData as { base: 'static' | 'stator' | 'rotor' | 'dark'; tint: number };
      m.color.copy(tok[`m-${base}`]);
      if (tint && T) m.color.lerp(tempColor(tok, T, this.tmpC), tint);
      if (hi) m.color.lerp(tok.signal, 0.12);
      m.color.lerp(tok.paper, p.dim * 0.8);
    }
    p.edge.color.copy(hi ? tok.signal : tok.ink).lerp(tok['line-2'], p.dim * 0.85);
    if (p.hatch) {
      p.hatch.uniforms.uFill!.value.copy(tok['m-static']).lerp(tok.paper, p.dim * 0.8);
      p.hatch.uniforms.uInk!.value.copy(hi ? tok.signal : tok['ink-3']).lerp(tok.line, p.dim * 0.85);
    }
  }

  /** tagged meshes swap to the signal material while their glossary term is active */
  private lightTag(tag: string | null) {
    if (tag === this.litTag) return;
    for (const m of this.pickables) {
      const on = !!tag && m.userData.tag === tag;
      if (on && !m.userData.mat0) {
        m.userData.mat0 = m.material; m.material = this.HI;
        m.children.forEach((c) => { c.userData.e0 = (c as THREE.LineSegments).material; (c as THREE.LineSegments).material = this.HIedge; });
      }
      if (!on && m.userData.mat0) {
        m.material = m.userData.mat0; m.userData.mat0 = null;
        m.children.forEach((c) => { (c as THREE.LineSegments).material = c.userData.e0; });
      }
    }
    this.litTag = tag;
  }

  private updateFlow(dt: number, opacity: number) {
    const f = this.flow, pts = f.pts!;
    (pts.material as THREE.PointsMaterial).opacity = opacity;
    pts.visible = opacity > 0.02;
    if (!pts.visible) return;
    const pos = pts.geometry.attributes.position as THREE.BufferAttribute, col = pts.geometry.attributes.color as THREE.BufferAttribute;
    const L = this.E.L, r0 = this.E.annulus(0)[1], rJ = this.E.annulus(L)[1], B = this.E.bypass;
    // particle fractions run 0.12 … 0.88: the top `share` of that range takes the bypass stream
    const cut = B ? 0.88 - 0.76 * B.share : 2;
    for (let i = 0; i < NPART; i++) {
      const bp = f.f[i]! > cut;
      if (!this.reduce) { f.s[i]! += interp(bp ? f.bspeed : f.speed, f.s[i]!) * VIS * dt; if (f.s[i]! > L + DNS) f.s[i] = -UPS; }
      const x = f.s[i]!, th = f.th[i]!;
      let r: number;
      if (bp) { const [h, t] = B!.annulus(x); r = h + ((t - h) * (f.f[i]! - cut)) / (0.88 - cut); }
      else {
        const u = B ? 0.12 + ((f.f[i]! - 0.12) * 0.76) / (cut - 0.12) : f.f[i]!;
        if (x < 0) r = r0 * u;
        else if (x > L) r = rJ * u;
        else { const [h, t] = this.E.annulus(x); r = h + (t - h) * u; }
      }
      pos.setXYZ(i, x, r * Math.cos(th), r * Math.sin(th));
      const c = f.lut[Math.max(0, Math.min(64, Math.round(((interp(bp ? f.btemps : f.temps, x) - 200) / 1800) * 64)))]!;
      col.setXYZ(i, c.r, c.g, c.b);
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
  }

  private placeLabels(active: string | null, all: boolean) {
    const { w, h } = this.size, placed: { x: number; y: number; w: number }[] = [];
    const order = Object.values(this.E.parts).sort((A, B) => A.anchor[0] - B.anchor[0]);
    for (const p of order) {
      const l = this.labels.get(p.id)!;
      p.group.updateMatrixWorld();
      const v = this.tmp.set(...p.anchor).applyMatrix4(p.group.matrixWorld).project(this.camera);
      const x = ((v.x + 1) / 2) * w, y = ((1 - v.y) / 2) * h;
      const off = (!all && p.id !== active) || !p.group.visible || x < 20 || x > w - 20 || y < 60 || y > h - 20;
      for (const el of [l.el, l.line, l.dot]) el.style.display = off ? 'none' : '';
      if (off) continue;
      const lw = l.el.offsetWidth + 8, lh = l.el.offsetHeight + 6;
      let ly = Math.max(64, y - 70);
      const cx = Math.min(w - lw / 2 - 8, Math.max(lw / 2 + 8, x));
      for (let k = 0; k < 10; k++) { const hit = placed.find((q) => Math.abs(q.x - cx) < (q.w + lw) / 2 && Math.abs(q.y - ly) < lh); if (!hit) break; ly = hit.y - lh; }
      if (ly < 64) ly = Math.min(h - 30, y + 70 + lh); // no room above: hang the label below its part
      // keep the whole label inside the stage; the leader bends to reach it
      const lx = Math.min(w - lw / 2 - 8, Math.max(lw / 2 + 8, x));
      placed.push({ x: lx, y: ly, w: lw });
      l.el.style.left = `${lx}px`; l.el.style.top = `${ly}px`;
      l.line.setAttribute('d', lx === x ? `M${x} ${y} L${x} ${ly}` : `M${x} ${y} L${x} ${ly + 10} L${lx} ${ly}`);
      l.dot.setAttribute('cx', String(x)); l.dot.setAttribute('cy', String(y));
      const dim = !!active && active !== p.id;
      l.el.classList.toggle('dim', dim); l.line.classList.toggle('dim', dim); l.dot.classList.toggle('dim', dim);
    }
  }

  private pick(e: PointerEvent) {
    const d = this.downAt;
    if (!d || Math.hypot(e.clientX - d[0], e.clientY - d[1]) > 4) return;
    const r = this.dom.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, (-(e.clientY - r.top) / r.height) * 2 + 1), this.camera);
    const hit = this.ray.intersectObjects(this.pickables, false).find((h) => { let o: THREE.Object3D | null = h.object; while (o) { if (!o.visible) return false; o = o.parent; } return true; });
    useApp.getState().pickPart(hit ? (hit.object.userData.part as string) : null, (hit?.object.userData.tag as string | null) ?? null);
  }

  /** one frame */
  frame(dt: number): void {
    const s = useApp.getState();
    if (s.mode !== 'engine') return;
    dt = Math.min(dt, 0.05);
    const ease = (r: number) => 1 - Math.exp(-dt * r);
    this.ensureEngine(s);
    if (s.results !== this.results || units.sys !== this.sys) this.applyResults(s.results);
    const sc = itemOf(s).scene;
    if (s.recenter !== this.recenterSeen) {
      // a new item, or Recenter: back to the framed view of that item
      const first = this.recenterSeen < 0;
      this.recenterSeen = s.recenter;
      this.camGoal = VIEWS[sc.view ?? 'iso'];
      this.pan.set(0, 0, 0);
      this.resetZoom();
      if (first || this.reduce) this.explode = s.view.explode;
      if (first) { const f = this.layout(s, s.view.explode); this.frameSpan = f.span; this.updateFrustum(); this.controls.target.copy(f.center); this.camera.position.copy(f.center).add(ISO); }
    }
    this.explode += (s.view.explode - this.explode) * ease(8);
    const o = this.offsets(this.explode), active = s.picked ?? sc.focus ?? null;
    for (const p of Object.values(this.E.parts)) {
      const [ox, oy] = o[p.id] ?? [0, 0];
      p.group.position.set(ox, oy, 0);
      p.group.visible = this.shown(p.id, s);
      p.dim += ((active && active !== p.id ? 1 : 0) - p.dim) * ease(10);
      this.paint(p, active);
    }
    if (s.view.spin && !this.reduce) for (const r of this.E.rotors) r.rotation.x += dt * 1.6;
    this.updateFlow(dt, s.view.flow ? Math.max(0, 1 - this.explode * 3) * (active ? 0.35 : 1) : 0);
    // camera: follow the framed center (plus the user's pan), ease the zoom span and the view direction
    const Lf = this.layout(s, s.view.explode);
    this.camTarget.copy(Lf.center).add(this.pan);
    if (Math.abs(Lf.span - this.frameSpan) > 0.002) { this.frameSpan += (Lf.span - this.frameSpan) * ease(6); this.updateFrustum(); }
    const prev = this.tmp.copy(this.controls.target);
    if (!this.dragging) this.controls.target.lerp(this.camTarget, ease(5));
    this.camera.position.add(prev.sub(this.controls.target).negate());
    if (this.camGoal) {
      const off = this.camera.position.clone().sub(this.controls.target), len = off.length();
      off.normalize();
      if (off.angleTo(this.camGoal) < 0.002) this.camGoal = null;
      else { off.lerp(this.camGoal, ease(5)).normalize().multiplyScalar(len); this.camera.position.copy(this.controls.target).add(off); }
    }
    this.lightTag(s.hoverTag ?? s.pickedTag);
    this.controls.update();
    this.placeLabels(active, s.view.labels);
  }

  /** Recenter also resets zoom (the toolbar button). */
  resetZoom(): void {
    this.camera.zoom = 1;
    this.camera.updateProjectionMatrix();
  }

  dispose(): void {
    for (const d of this.disposers) d();
    if (this.E) this.E.engine.traverse((o) => { (o as THREE.Mesh).geometry?.dispose(); });
    this.overlay.querySelectorAll('.label').forEach((l) => l.remove());
    this.leaders.innerHTML = '';
  }
}
