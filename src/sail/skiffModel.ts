import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Rope } from './rope';
import type { Hull } from './hull';

// The Aurelle skiff (docs/design/sailing.md §4): a five-metre clinker boat, seven
// strakes a side, a gaff sail on a short mast, a tiller, two oars. y = 0 is her
// waterline. The hull is one mesh; the sail is cloth, shaped each frame by what
// the wind is really doing to it.

const L = 5, AFT = -2.4, W = 0.95, STRAKES = 7, STATIONS = 22;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
type V = THREE.Vector3;
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

// ---- lines: half-breadth, sheer and keel along her length (t: 0 transom .. 1 stem) ----
const half = (t: number) => W * (t < 0.44 ? mix(0.7, 1, Math.sin((t / 0.44) * Math.PI / 2)) : Math.pow(Math.max(0, 1 - Math.pow((t - 0.44) / 0.56, 2.25)), 0.86));
const sheer = (t: number) => 0.44 + 0.13 * Math.pow(Math.max(0, (0.34 - t) / 0.34), 2) + 0.4 * Math.pow(Math.max(0, (t - 0.34) / 0.66), 2.1);
const keel = (t: number) => mix(-0.1, -0.27, smooth(0, 0.3, t)) + 1.0 * Math.pow(Math.max(0, (t - 0.72) / 0.28), 2.6);
const zAt = (t: number) => AFT + t * L;
/** A point on the skin: `s` 0 keel .. 1 gunwale, on side ±1, set in by `inset`. */
function skin(t: number, s: number, side: number, inset = 0) {
  const w = half(t), top = sheer(t), bot = Math.min(keel(t), top - 0.02);
  const full = mix(1.55, 2.3, smooth(0.95, 0.4, t)); // fine forward, round amidships
  const x = w * Math.pow(1 - Math.pow(1 - s, full), 0.72), y = mix(bot, top, Math.pow(s, mix(1.02, 1.34, smooth(1, 0.5, t))));
  return v3(side * Math.max(0.012, x - inset), y + inset * 0.5 * (1 - s), zAt(t) - (t > 0.98 ? inset : 0));
}

/** Room inside her at a height. */
const widthAt = (t: number, y: number) => { let w = 0; for (let k = 0; k <= 40; k++) { const q = skin(t, k / 40, 1, 0.045); if (q.y <= y) w = q.x; } return w; };

class Build {
  private p: number[] = []; private c: number[] = []; private u: number[] = [];
  private col = new THREE.Color();
  quad(a: V, b: V, c: V, d: V, tint: THREE.Color, uv = [0, 0, 1, 1], shade = 1) {
    this.col.copy(tint).multiplyScalar(shade);
    for (const [q, i, j] of [[a, 0, 1], [b, 2, 1], [c, 2, 3], [a, 0, 1], [c, 2, 3], [d, 0, 3]] as [V, number, number][]) {
      this.p.push(q.x, q.y, q.z); this.c.push(this.col.r, this.col.g, this.col.b); this.u.push(uv[i], uv[j]);
    }
  }
  /** A plank or spar with square edges: centre, size, tilt. */
  box(w: number, h: number, d: number, at: V, tint: THREE.Color, rot = new THREE.Euler()) {
    this.geo(new THREE.BoxGeometry(w, h, d), new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromEuler(rot), v3(1, 1, 1)), tint);
  }
  rod(r0: number, r1: number, a: V, b: V, tint: THREE.Color, sides = 8) {
    const d = b.clone().sub(a), q = new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), d.clone().normalize());
    this.geo(new THREE.CylinderGeometry(r1, r0, d.length(), sides, 1), new THREE.Matrix4().compose(a.clone().addScaledVector(d, 0.5), q, v3(1, 1, 1)), tint, d.length());
  }
  geo(g: THREE.BufferGeometry, m: THREE.Matrix4, tint: THREE.Color, long = 1) {
    const n = g.index ? g.toNonIndexed() : g; n.applyMatrix4(m);
    const p = n.attributes.position, u = n.attributes.uv;
    for (let i = 0; i < p.count; i++) { this.p.push(p.getX(i), p.getY(i), p.getZ(i)); this.c.push(tint.r, tint.g, tint.b); this.u.push((u?.getY(i) ?? 0) * long, (u?.getX(i) ?? 0) * 0.3); }
    g.dispose();
  }
  done(smoothed = false) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.computeVertexNormals();
    if (smoothed) smoothRuns(g);
    return g;
  }
}
/** Average normals of near-parallel faces that share a corner: planks bend sweetly, but their edges stay crisp. */
function smoothRuns(g: THREE.BufferGeometry) {
  const p = g.attributes.position, n = g.attributes.normal, at = new Map<string, number[]>();
  for (let i = 0; i < p.count; i++) { const k = `${Math.round(p.getX(i) * 400)},${Math.round(p.getY(i) * 400)},${Math.round(p.getZ(i) * 400)}`; (at.get(k) ?? at.set(k, []).get(k)!).push(i); }
  const src = (n.array as Float32Array).slice(), a = v3(0, 0, 0), b = v3(0, 0, 0), s = v3(0, 0, 0);
  for (const l of at.values()) for (const i of l) {
    a.fromArray(src, i * 3); s.set(0, 0, 0);
    for (const j of l) if (b.fromArray(src, j * 3).dot(a) > 0.86) s.add(b);
    s.normalize(); n.setXYZ(i, s.x, s.y, s.z);
  }
}

let grain: THREE.Texture | null = null;
function woodGrain() {
  if (grain) return grain;
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const g = c.getContext('2d')!; g.fillStyle = '#e9e2d8'; g.fillRect(0, 0, 512, 128);
  let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 260; i++) {
    const y = r() * 128, x = r() * 512, w = 60 + r() * 300, d = r() < 0.6;
    g.strokeStyle = d ? `rgba(88,58,34,${0.05 + r() * 0.13})` : `rgba(255,250,236,${0.08 + r() * 0.16})`; g.lineWidth = 0.6 + r() * 1.6;
    for (const o of [0, -512]) { g.beginPath(); g.moveTo(x + o, y); g.bezierCurveTo(x + o + w * 0.3, y + r() * 5 - 2.5, x + o + w * 0.7, y + r() * 5 - 2.5, x + o + w, y); g.stroke(); }
  }
  grain = new THREE.CanvasTexture(c); grain.wrapS = grain.wrapT = THREE.RepeatWrapping; grain.colorSpace = THREE.SRGBColorSpace; grain.anisotropy = 4;
  return grain;
}

/** Sailcloth: six sewn cloths, a band in the boat's colour, reef points. */
function canvasCloth(sail: number, band: number) {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d')!, hex = (n: number) => '#' + new THREE.Color(n).getHexString();
  g.fillStyle = hex(sail); g.fillRect(0, 0, 512, 512);
  let s = 11; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '120,92,58' : '255,252,240'},${r() * 0.045})`; const w = 10 + r() * 90; g.fillRect(r() * 512, r() * 512, w, 2 + r() * 20); }
  // The band, a third of the way up; a stitched star of Aurelle above it.
  g.globalAlpha = 0.88; g.fillStyle = hex(band); g.fillRect(0, 316, 512, 40); g.fillRect(0, 366, 512, 9);
  g.beginPath();
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2 - Math.PI / 2, q = i % 2 ? 15 : i % 4 ? 38 : 60; g.lineTo(268 + Math.cos(a) * q, 206 + Math.sin(a) * q); }
  g.closePath(); g.fill(); g.globalAlpha = 1;
  for (let i = 1; i < 6; i++) {
    const x = (i / 6) * 512; g.strokeStyle = 'rgba(94,72,48,.42)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke();
    g.strokeStyle = 'rgba(255,250,235,.5)'; g.lineWidth = 1; g.setLineDash([5, 4]); g.beginPath(); g.moveTo(x + 4, 0); g.lineTo(x + 4, 512); g.stroke(); g.setLineDash([]);
  }
  g.strokeStyle = 'rgba(96,74,50,.55)'; g.lineWidth = 9; g.strokeRect(0, 0, 512, 512);
  for (let i = 0; i < 9; i++) { g.strokeStyle = 'rgba(120,92,60,.85)'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(40 + i * 54, 404); g.lineTo(37 + i * 54, 432); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

export interface SkiffLook { hull: number; trim: number; sail?: number; flag?: number }
export const TILLER_SEAT = v3(0, 0.3, -1.05);
const MAST_Z = 0.98, MAST_TOP = 4.75, TACK = 0.98, THROAT = 3.55, BOOM = 2.75, GAFF = 2.05, RISE = 1.02;
const CU = 12, CV = 12;

export class SkiffModel {
  readonly group = new THREE.Group();
  /** where the hands go (boat's frame) */
  readonly tillerEnd = v3(0, 0.62, -1.42);
  readonly sheetHand = v3(0, 0.5, -0.5);
  readonly oarHands = [v3(0, 0, 0), v3(0, 0, 0)];
  readonly boomTip = v3(0, 0, 0);
  private boom = new THREE.Group(); private gaff = new THREE.Group(); private rudder = new THREE.Group();
  private oars: THREE.Group[] = []; private fenders = new THREE.Group();
  private sail: THREE.Mesh; private cloth: THREE.BufferAttribute;
  private pennant: THREE.Mesh; private flag: THREE.BufferAttribute;
  private sheetA: Rope; private sheetB: Rope;
  private bilge: THREE.Mesh;
  private t = 0; private stroke = 0; private rowing = 0; private pull = 0;
  private flagYaw = 0; private flagLift = 0;
  private trash: { dispose(): void }[] = [];

  private ropeMat: THREE.Material; private moor: Rope[] = [];

  constructor(look: SkiffLook) {
    const wood = new THREE.MeshStandardMaterial({ map: woodGrain(), vertexColors: true, roughness: 0.62, metalness: 0, side: THREE.DoubleSide });
    const rope = new THREE.MeshStandardMaterial({ color: 0xcbb084, roughness: 0.95 });
    this.trash.push(wood, rope); this.ropeMat = rope;
    const hullGeo = this.hull(look), hull = new THREE.Mesh(hullGeo, wood);
    this.group.add(hull);
    this.rigging(rope);

    const spar = new THREE.Color(0xb98a54);
    const part = (g: THREE.Group, f: (b: Build) => void) => { const b = new Build(); f(b); const m = new THREE.Mesh(b.done(true), wood); g.add(m); return g; };
    part(this.boom, (b) => { b.rod(0.036, 0.03, v3(0, 0, 0.02), v3(0, 0, -BOOM - 0.1), spar); b.rod(0.05, 0.05, v3(0, 0, -0.02), v3(0, 0, -0.14), new THREE.Color(0x6b4a2c)); });
    this.boom.position.set(0, TACK, MAST_Z - 0.05);
    part(this.gaff, (b) => { b.rod(0.036, 0.022, v3(0, 0, 0.04), v3(0, RISE, -GAFF).multiplyScalar(1.05), spar); });
    part(this.rudder, (b) => {
      const w = new THREE.Color(look.trim).lerp(new THREE.Color(0x8a5c34), 0.25), h = new THREE.Color(0x9a6c40);
      b.box(0.045, 0.62, 0.3, v3(0, 0.13, -0.17), w); b.box(0.04, 0.42, 0.36, v3(0, -0.3, -0.2), w);
      b.rod(0.028, 0.02, v3(0, 0.5, -0.05), v3(0, 0.62, 1.0), h); b.rod(0.03, 0.03, v3(0, 0.615, 0.94), v3(0, 0.625, 1.04), new THREE.Color(0x3a2a1c));
    });
    this.rudder.position.set(0, 0, AFT - 0.02);
    for (const s of [1, -1]) {
      const o = new THREE.Group();
      part(o, (b) => { const w = new THREE.Color(0xc39a63); b.rod(0.024, 0.024, v3(-s * 0.72, 0, 0), v3(s * 1.55, 0, 0), w, 6); b.box(0.62, 0.022, 0.15, v3(s * 1.82, 0, 0), new THREE.Color(look.trim)); });
      this.oars.push(o); this.group.add(o);
      part(this.fenders, (b) => { for (const z of [0.8, -1.1]) { const t = (z - AFT) / L, x = half(t) + 0.07; b.rod(0.075, 0.075, v3(s * x, sheer(t) - 0.42, z), v3(s * x, sheer(t) - 0.1, z), new THREE.Color(0xb59a6a), 7); b.rod(0.012, 0.012, v3(s * x, sheer(t) - 0.1, z), v3(s * (x - 0.1), sheer(t) + 0.03, z), new THREE.Color(0xcbb084), 4); } });
    }
    this.fenders.visible = false;
    this.group.add(this.boom, this.gaff, this.rudder, this.fenders);

    // The sail: a grid of cloth, shaped in `shape`.
    const g = new THREE.BufferGeometry(), n = (CU + 1) * (CV + 1), uv = new Float32Array(n * 2), idx: number[] = [];
    this.cloth = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    for (let j = 0; j <= CV; j++) for (let i = 0; i <= CU; i++) { uv[(j * (CU + 1) + i) * 2] = i / CU; uv[(j * (CU + 1) + i) * 2 + 1] = j / CV; if (i < CU && j < CV) { const a = j * (CU + 1) + i; idx.push(a, a + 1, a + CU + 1, a + 1, a + CU + 2, a + CU + 1); } }
    g.setAttribute('position', this.cloth); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
    const tex = canvasCloth(look.sail ?? 0xf1e5c8, look.trim);
    const canvas = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, side: THREE.DoubleSide, emissive: 0xffe9c4, emissiveMap: tex, emissiveIntensity: 0.1 });
    this.sail = new THREE.Mesh(g, canvas); this.sail.frustumCulled = false;
    this.group.add(this.sail); this.trash.push(tex, canvas);

    // Masthead pennant.
    const pg = new THREE.BufferGeometry(), pi: number[] = [];
    this.flag = new THREE.BufferAttribute(new Float32Array(22 * 3), 3).setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < 10; i++) pi.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    pg.setAttribute('position', this.flag); pg.setIndex(pi);
    const flagMat = new THREE.MeshStandardMaterial({ color: look.flag ?? 0xb8402e, roughness: 0.9, side: THREE.DoubleSide });
    this.pennant = new THREE.Mesh(pg, flagMat); this.pennant.frustumCulled = false; this.trash.push(flagMat);
    this.group.add(this.pennant);

    this.sheetA = new Rope(0.014, rope, 8); this.sheetB = new Rope(0.014, rope, 8);
    this.group.add(this.sheetA.mesh, this.sheetB.mesh);

    // Nothing of the sea shows inside an open boat: a lid at the gunwale that only writes depth.
    const lid = new THREE.Mesh(this.lidGeometry(0.03), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true, transparent: true, side: THREE.DoubleSide }));
    lid.renderOrder = 0.5; lid.userData.lid = true;
    this.group.add(lid); this.trash.push(lid.material as THREE.Material, lid.geometry);
    // What she's shipped slops about in the bottom.
    this.bilge = new THREE.Mesh(this.lidGeometry(0.34, 0), new THREE.MeshStandardMaterial({ color: 0x2f5a58, roughness: 0.12, transparent: true, opacity: 0.8 }));
    this.bilge.visible = false; this.group.add(this.bilge); this.trash.push(this.bilge.material as THREE.Material, this.bilge.geometry);
    this.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !m.userData.lid && m !== this.bilge) m.castShadow = m.receiveShadow = true; });
    this.shape(0, 0, 0, 1, 0, 0);
  }

  private hull(look: SkiffLook) {
    const b = new Build(), paint = new THREE.Color(look.hull), trim = new THREE.Color(look.trim), inner = new THREE.Color(0xc09a68), oak = new THREE.Color(0x8d5f36), dark = new THREE.Color(0x5b3c22);
    const under = new THREE.Color(0x6d3a2a).lerp(paint, 0.2); // red-brown below the waterline
    const top = trim.clone(), at = (s: number) => Math.pow(s / STRAKES, 0.92);
    for (const side of [1, -1]) for (let k = 0; k < STRAKES; k++) {
      const s0 = at(k), s1 = at(k + 1), lap = 0.016;
      for (let i = 0; i < STATIONS; i++) {
        const t0 = i / STATIONS, t1 = (i + 1) / STATIONS;
        // Each strake stands proud of the one below by a lap: that shadow line is the whole look of her.
        const a = skin(t0, Math.max(0, s0 - 0.012), side, -lap), c = skin(t1, Math.max(0, s0 - 0.012), side, -lap), d = skin(t1, s1, side), e = skin(t0, s1, side);
        const base = k === STRAKES - 1 ? top : k < 2 ? under : paint, shade = 0.94 + ((k * 5 + 3) % 4) * 0.035;
        const uv = [t0 * 3.4 + k * 0.31, k * 0.27, t1 * 3.4 + k * 0.31, k * 0.27 + 0.2];
        b.quad(a, c, d, e, base, uv, shade);
        if (k) b.quad(skin(t0, s0 - 0.012, side), skin(t1, s0 - 0.012, side), c, a, base, uv, shade * 0.55);
        // Inside, bare and oiled.
        b.quad(skin(t0, s0, side, 0.03), skin(t1, s0, side, 0.03), skin(t1, s1, side, 0.03), skin(t0, s1, side, 0.03), inner, uv, 0.8 + 0.2 * s1 + ((k * 3) % 4) * 0.03);
      }
    }
    // Ribs.
    for (let i = 2; i < 18; i += 2) for (const side of [1, -1]) for (let k = 0; k < 8; k++) {
      const t = (i + 0.5) / STATIONS, a = skin(t, k / 8 * 0.97, side, 0.05), c = skin(t, (k + 1) / 8 * 0.97, side, 0.05), z = v3(0, 0, 0.022);
      b.quad(a.clone().sub(z), a.clone().add(z), c.clone().add(z), c.clone().sub(z), oak, [0, 0, 0.1, 0.2]);
    }
    // Gunwale: a capping rail round both sides, and a rubbing strake below it.
    for (const side of [1, -1]) for (let i = 0; i < STATIONS; i++) {
      const p = [i, i + 1].map((j) => skin(j / STATIONS, 1, side)), o = side * 0.035;
      const q = p.map((r) => [v3(r.x + o, r.y - 0.025, r.z), v3(r.x + o, r.y + 0.03, r.z), v3(r.x - o * 1.4, r.y + 0.03, r.z), v3(r.x - o * 1.4, r.y - 0.03, r.z)]);
      for (let k = 0; k < 4; k++) b.quad(q[0][k], q[1][k], q[1][(k + 1) % 4], q[0][(k + 1) % 4], oak, [i * 0.16, 0, i * 0.16 + 0.16, 0.12], k === 1 ? 1.12 : 0.92);
    }
    // Transom, keel, stem.
    const ts: V[] = []; for (let k = 0; k <= 10; k++) ts.push(skin(0, k / 10, 1)); for (let k = 10; k >= 0; k--) ts.push(skin(0, k / 10, -1));
    const mid = v3(0, 0.3, AFT); for (let k = 0; k < ts.length - 1; k++) for (const z of [-0.02, 0.03]) b.quad(mid.clone().setZ(AFT + z), ts[k].clone().setZ(AFT + z), ts[k + 1].clone().setZ(AFT + z), mid.clone().setZ(AFT + z), z < 0 ? top : inner, [0, 0, 0.5, 0.4]);
    b.box(1.34, 0.05, 0.09, v3(0, sheer(0) + 0.02, AFT), oak);
    for (let i = 0; i < STATIONS + 3; i++) {
      const f = (j: number) => { const t = Math.min(1, j / STATIONS), over = Math.max(0, j / STATIONS - 1); return v3(0, t < 1 ? keel(t) : keel(1) + 0 * over, zAt(t)); };
      if (i >= STATIONS) continue;
      const a = f(i), c = f(i + 1), w = 0.03, d = 0.075, dir = c.clone().sub(a).normalize(), nrm = v3(0, -dir.z, dir.y);
      const ring = (q: V) => [q.clone().add(v3(w, 0, 0)), q.clone().addScaledVector(nrm, d).add(v3(w * 0.7, 0, 0)), q.clone().addScaledVector(nrm, d).add(v3(-w * 0.7, 0, 0)), q.clone().add(v3(-w, 0, 0))];
      const p = ring(a), q = ring(c); for (let k = 0; k < 3; k++) b.quad(p[k], q[k], q[k + 1], p[k + 1], dark, [i * 0.2, 0, i * 0.2 + 0.2, 0.1]);
    }
    const bow = zAt(1); b.rod(0.045, 0.04, v3(0, keel(1) - 0.16, bow - 0.02), v3(0, sheer(1) + 0.16, bow + 0.05), dark, 6);
    // Floorboards, thwarts, side benches aft, a little foredeck.
    for (let i = -3; i <= 3; i++) b.box(0.13, 0.024, 2.9 - Math.abs(i) * 0.24, v3(i * 0.145, -0.055 + Math.abs(i) * 0.012, -0.35), inner.clone().multiplyScalar(0.8 + ((i + 9) % 3) * 0.09));
    for (const [z, d] of [[0.98, 0.3], [-0.3, 0.27]] as const) { const t = (z - AFT) / L; b.box(widthAt(t, 0.23) * 2, 0.04, d, v3(0, 0.25, z), inner.clone().multiplyScalar(1.06)); for (const s of [1, -1]) b.box(0.05, 0.17, 0.2, v3(s * (widthAt(t, 0.3) - 0.03), 0.33, z), oak); }
    for (const s of [1, -1]) for (let k = 0; k < 3; k++) b.box(0.1, 0.03, 1.5, v3(s * (0.42 + k * 0.105), 0.25, -1.5), inner.clone().multiplyScalar(0.96 + k * 0.04), new THREE.Euler(0, -s * 0.07, 0));
    b.box(1.2, 0.03, 0.3, v3(0, 0.25, -2.2), inner);
    for (let i = 14; i < STATIONS; i++) { const t0 = i / STATIONS, t1 = (i + 1) / STATIONS; if (zAt(t0) < 1.45) continue; const p = [skin(t0, 1, 1, 0.03), skin(t1, 1, 1, 0.03), skin(t1, 1, -1, 0.03), skin(t0, 1, -1, 0.03)]; for (const q of p) q.y += 0.012; const m = (a: V, c: V) => a.clone().add(c).multiplyScalar(0.5).add(v3(0, 0.03, 0)); const m0 = m(p[0], p[3]), m1 = m(p[1], p[2]); b.quad(p[0], p[1], m1, m0, inner, [t0 * 3, 0, t1 * 3, 0.5], 1.02); b.quad(m0, m1, p[2], p[3], inner, [t0 * 3, 0.5, t1 * 3, 1], 1.02); }
    b.box(1.25, 0.07, 0.05, v3(0, sheer(0.79) + 0.03, 1.47), oak);
    // Centreboard case, mast and its partner, cleats, bailer.
    b.box(0.09, 0.34, 0.95, v3(0, 0.1, 0.25), oak); b.box(0.13, 0.03, 1.0, v3(0, 0.285, 0.25), dark);
    b.rod(0.062, 0.038, v3(0, -0.12, MAST_Z), v3(0, MAST_TOP, MAST_Z - 0.1), new THREE.Color(0xc2935a), 10); b.rod(0.05, 0.05, v3(0, MAST_TOP, MAST_Z - 0.1), v3(0, MAST_TOP + 0.05, MAST_Z - 0.1), dark, 8);
    for (const y of [THROAT + 0.24, TACK - 0.1]) b.rod(0.066, 0.066, v3(0, y - 0.03, MAST_Z - 0.06), v3(0, y + 0.03, MAST_Z - 0.06), dark, 10);
    for (const [x, z] of [[0, 2.1], [0.55, -2.2], [-0.55, -2.2]]) { const y = z > 0 ? sheer(0.9) + 0.03 : sheer(0.04) + 0.04; b.box(0.035, 0.04, 0.17, v3(x, y + 0.045, z), dark); b.box(0.03, 0.05, 0.05, v3(x, y + 0.01, z), dark); }
    b.rod(0.09, 0.12, v3(0.3, -0.03, -0.75), v3(0.3, 0.16, -0.75), new THREE.Color(0x9a7344), 9);
    for (let k = 0; k < 3; k++) b.geo(new THREE.TorusGeometry(0.15 - k * 0.012, 0.018, 5, 16), new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, sheer(0.84) + 0.055 + k * 0.03, 1.72), new THREE.Color(0xcbb084));
    // Rowlocks.
    for (const s of [1, -1]) { const p = skin(0.44, 1, s); b.box(0.05, 0.1, 0.05, v3(p.x, p.y + 0.06, -0.2 + 0.05), dark); b.box(0.05, 0.1, 0.05, v3(p.x, p.y + 0.06, -0.2 - 0.05), dark); }
    return b.done(true);
  }

  private rigging(mat: THREE.Material) {
    const line = (a: V, c: V, r = 0.011) => { const d = c.clone().sub(a); const g = new THREE.CylinderGeometry(r, r, d.length(), 5, 1, true); g.applyMatrix4(new THREE.Matrix4().compose(a.clone().addScaledVector(d, 0.5), new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), d.normalize()), v3(1, 1, 1))); return g; };
    const head = v3(0, MAST_TOP - 0.35, MAST_Z - 0.09);
    const g = mergeGeometries([line(head, v3(0, sheer(1) + 0.1, zAt(1) - 0.05)), ...[1, -1].map((s) => line(head, skin(0.6, 1, s))), line(v3(0.03, 0.5, MAST_Z - 0.07), v3(0.03, MAST_TOP - 0.1, MAST_Z - 0.13), 0.008), line(v3(-0.03, 0.5, MAST_Z - 0.07), v3(-0.03, MAST_TOP - 0.1, MAST_Z - 0.13), 0.008)]);
    const m = new THREE.Mesh(g, mat); this.group.add(m);
  }

  private lidGeometry(drop: number, y?: number) {
    const p: number[] = [], pt = (t: number, s: number) => { const q = skin(t, 1, s, 0.02 + drop * 0.35); return [q.x, y ?? q.y - drop, q.z]; };
    for (let i = 0; i < STATIONS; i++) { const a = pt(i / STATIONS, 1), b = pt((i + 1) / STATIONS, 1), c = pt((i + 1) / STATIONS, -1), d = pt(i / STATIONS, -1); p.push(...a, ...b, ...c, ...a, ...c, ...d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g;
  }

  /** Bend the sail: how high it's hoisted, how full, how much it flogs, which way, how the reef lies. */
  private shape(boom: number, hoist: number, fill: number, lee: number, flog: number, reef: number) {
    const h = smooth(0, 1, hoist), t = this.t, up = mix(0.1, 1, h), short = 1 - reef * 0.26;
    const throat = TACK + (THROAT - TACK) * up * short, peakRise = RISE * mix(0.06, 1, h), gaffYaw = boom * mix(1, 0.86, h) - lee * fill * 0.1 * h;
    // The gaff rides the mast; its peak sags off to leeward a little.
    this.gaff.position.set(0, throat, MAST_Z - 0.06); this.gaff.rotation.set(-(1 - peakRise / RISE) * 0.44, gaffYaw, 0, 'YXZ');
    this.boom.rotation.set(0, boom, 0);
    const cb = Math.cos(boom), sb = Math.sin(boom), cg = Math.cos(gaffYaw), sg = Math.sin(gaffYaw), slack = 1 - h;
    let k = 0;
    for (let j = 0; j <= CV; j++) {
      const v = j / CV;
      for (let i = 0; i <= CU; i++, k++) {
        const u = i / CU, foot = BOOM * u, head = GAFF * u;
        // Corners: boom below, gaff above; the leech and the luff run straight between.
        const bx = -sb * foot, bz = -cb * foot, gx = -sg * head, gz = -cg * head;
        const y0 = TACK + 0.05 - 0.1 * Math.sin(u * Math.PI) * h, y1 = throat - 0.03 + peakRise * u;
        // Deepest a third back from the mast and a bit above halfway.
        const deep = Math.pow(Math.sin(Math.PI * Math.pow(u, 0.72)), 0.9) * Math.pow(Math.sin(Math.PI * mix(0.09, 0.96, v)), 0.7);
        const belly = lee * deep * (0.1 + 0.36 * fill) * h;
        // Flogging: waves run back along the cloth, worst at the free edge.
        const lash = flog * h * (0.05 + 0.3 * u * u) * Math.sin(Math.PI * mix(0.1, 0.92, v)) * (Math.sin(t * 17 - u * 7 + v * 2.2) * 0.7 + Math.sin(t * 27 - u * 12 - v * 4) * 0.4);
        // Coming down, it bunches in folds over the boom.
        const fold = slack * Math.sin(v * 19 + u * 3) * 0.13 * Math.sin(Math.PI * Math.min(1, v * 1.1)) + slack * Math.sin(u * 9 + v * 5) * 0.05;
        const out = belly + lash + fold;
        const nx = mix(cb, cg, v), nz = mix(-sb, -sg, v);
        this.cloth.setXYZ(k, mix(bx, gx, v) + nx * out, mix(y0, y1, v) - slack * 0.1 * Math.sin(Math.PI * v), MAST_Z - 0.07 + mix(bz, gz, v) + nz * out);
      }
    }
    this.cloth.needsUpdate = true;
    this.sail.geometry.computeVertexNormals();
  }

  /** where the oars are in their stroke (rad) */
  get strokeAt() { return this.stroke; }

  /** Mooring lines: fast to the quay, or flying through the air toward it. */
  ropes(flying: { ends: THREE.Vector3[]; side: number; toss: number } | null, b: Hull) {
    const n = flying ? flying.ends.length : b.lines.length;
    if (!n && !this.moor.length) return;
    while (this.moor.length < n) { const r = new Rope(0.02, this.ropeMat, 12); this.group.add(r.mesh); this.moor.push(r); }
    const back = C.copy(b.quat).invert();
    this.moor.forEach((r, i) => {
      r.mesh.visible = i < n;
      if (i >= n) return;
      const from = flying ? A.set(flying.side * W * (i ? 0.66 : 0.48), i ? 0.5 : 0.66, i ? -2.15 : 1.75) : A.copy(b.lines[i].from);
      const to = B.copy(flying ? flying.ends[i] : b.lines[i].to).sub(b.pos).applyQuaternion(back);
      if (flying) { const t = flying.toss; to.lerpVectors(from, B.clone(), t); to.y += Math.sin(t * Math.PI) * 1.5; r.lay(from, to, 0.25 * Math.sin(t * Math.PI)); }
      else r.lay(from, to, Math.max(0.03, 0.16 - b.lines[i].tension * 0.1));
    });
  }

  update(dt: number, b: Hull, helm: { tiller: number; oar: number; reef: boolean }, wind: { x: number; z: number }, moored: boolean) {
    this.t += dt;
    const flog = b.hoist * (1 - b.fill) * Math.min(1, b.airSpeed / 6);
    this.shape(-b.boom, b.hoist, b.fill * Math.min(1, 0.45 + b.airSpeed / 14), b.lee, flog, helm.reef ? 1 : 0);
    this.rudder.rotation.y += (helm.tiller * 0.52 - this.rudder.rotation.y) * Math.min(1, dt * 10);
    this.tillerEnd.set(0, 0.62, 1.0).applyEuler(this.rudder.rotation).add(this.rudder.position);
    this.fenders.visible = moored;
    this.bilge.visible = b.flooded > 0.04; this.bilge.position.y = -0.1 + b.flooded * 0.42;

    // Sheet: boom end down to the transom horse, and forward to the hand.
    const tip = this.boomTip.set(Math.sin(b.boom) * (BOOM - 0.2), TACK - 0.03, MAST_Z - 0.05 - Math.cos(b.boom) * (BOOM - 0.2));
    const horse = A.set(Math.max(-0.4, Math.min(0.4, tip.x * 0.4)), sheer(0) + 0.06, AFT + 0.02), slack = (1 - b.fill) * 0.22;
    this.sheetA.lay(tip, horse, slack * (1 + Math.sin(this.t * 13) * 0.3));
    this.sheetB.lay(horse, this.sheetHand, 0.08 + slack * 0.3);

    // Oars: shipped along the thwarts, or pulling.
    this.rowing += ((helm.oar ? 1 : 0) - this.rowing) * Math.min(1, dt * 5);
    if (helm.oar) this.stroke += dt * 4.4 * helm.oar;
    this.pull = Math.cos(this.stroke);
    this.oars.forEach((o, i) => {
      const s = i ? -1 : 1, w = this.rowing, p = skin(0.44, 1, s);
      // (Shipped: inboard, blades aft along the side benches.)
      o.position.set(mix(s * 0.3, p.x, w), mix(0.33, p.y + 0.1, w), mix(0.35, -0.2, w));
      const sweep = Math.sin(this.stroke) * 0.62, dip = -0.2 - this.pull * 0.17;
      o.rotation.set(0, mix(-s * -1.5, s * sweep, w), mix(0, s * dip, w), 'YXZ');
      this.oarHands[i].set(-s * 0.68, 0, 0).applyEuler(o.rotation).add(o.position);
    });

    // The pennant streams down the wind the boat feels.
    const rel = B.set(wind.x - b.vel.x, 0, wind.z - b.vel.z).applyQuaternion(C.copy(b.quat).invert()), air = Math.hypot(rel.x, rel.z);
    let d = Math.atan2(rel.x, rel.z) - this.flagYaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    this.flagYaw += d * Math.min(1, dt * 7); this.flagLift += (Math.min(1, air / 5) - this.flagLift) * Math.min(1, dt * 3);
    const fx = Math.sin(this.flagYaw), fz = Math.cos(this.flagYaw);
    for (let i = 0; i <= 10; i++) {
      const u = i / 10, wave = Math.sin(this.t * (7 + air) - u * 7) * 0.09 * u * (0.4 + this.flagLift), r = u * 0.95 * mix(0.25, 1, this.flagLift), y = MAST_TOP - 0.05 - u * 0.75 * (1 - this.flagLift), w = 0.11 * (1 - u * 0.92);
      this.flag.setXYZ(i * 2, fx * r + fz * wave, y + w, MAST_Z - 0.1 + fz * r - fx * wave); this.flag.setXYZ(i * 2 + 1, fx * r + fz * wave, y - w, MAST_Z - 0.1 + fz * r - fx * wave);
    }
    this.flag.needsUpdate = true; this.pennant.geometry.computeVertexNormals();
  }

  dispose() {
    this.group.traverse((o) => (o as THREE.Mesh).isMesh && (o as THREE.Mesh).geometry.dispose());
    for (const d of this.trash) d.dispose();
  }
}
const A = v3(0, 0, 0), B = v3(0, 0, 0), C = new THREE.Quaternion();
