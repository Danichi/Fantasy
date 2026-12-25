import * as THREE from 'three';
import { Build, canvasCloth, woodGrain } from './build';
import { Rope } from './rope';
import type { Hull } from './hull';
import { deckAt, gunwale, halfAt, keelAt, skinAt, stationAt, type Mast, type SailPlan, type ShipPlan, type P3 } from './plan';
import { restAngle, snapAt, Wounds } from './wounds';

// The decked ships (docs/design/sailing.md §7), sloop to galleon, all built from
// their drawings in plan.ts: strakes lofted one by one, decks you can walk, a rig
// whose yards brace round and whose sails are cloth, set and furled one at a time.

type V = THREE.Vector3;
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const at = (p: P3) => v3(p[0], p[1], p[2]);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const ease = (t: number) => t * t * (3 - 2 * t);
const col = (h: number) => new THREE.Color(h);
const STATIONS = 34;
/** Stations along her, closer together where the bow rounds in. */
const T = (i: number) => { const u = i / STATIONS; return u < 0.55 ? u * 1.2 : 0.66 + 0.34 * (1 - Math.pow(1 - (u - 0.55) / 0.45, 1.9)); };
const OAK = col(0x8d5f36), DARK = col(0x4b3220), DECK = col(0xc7a473), SPAR = col(0xb98a54), IRON = col(0x2b2c30), GOLD = col(0xe0ab4a);

export interface ShipLook { hull: number; trim: number; sail?: number; flag?: number }

/** Thin rope and tackle: one instanced cylinder, re-laid as the yards swing. */
class Lines {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  constructor(private max: number, mat: THREE.Material) {
    const g = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true);
    this.mesh = new THREE.InstancedMesh(g, mat, max); this.mesh.frustumCulled = false; this.mesh.count = 0;
  }
  start() { this.n = 0; }
  add(a: V, b: V, r = 0.022) {
    if (this.n >= this.max) return;
    D.subVectors(b, a); const l = D.length(); if (l < 1e-4) return;
    M.compose(E.addVectors(a, b).multiplyScalar(0.5), Q.setFromUnitVectors(UP, D.divideScalar(l)), S.set(r, l, r));
    this.mesh.setMatrixAt(this.n++, M);
  }
  end() { this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = true; }
}

/** One sail: a grid of cloth hung between four moving corners. */
class Cloth {
  readonly mesh: THREE.Mesh;
  private p: THREE.BufferAttribute;
  constructor(mat: THREE.Material, readonly u = 10, readonly v = 8) {
    const g = new THREE.BufferGeometry(), n = (u + 1) * (v + 1), uv = new Float32Array(n * 2), idx: number[] = [];
    this.p = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    for (let j = 0; j <= v; j++) for (let i = 0; i <= u; i++) { const k = j * (u + 1) + i; uv[k * 2] = i / u; uv[k * 2 + 1] = j / v; if (i < u && j < v) idx.push(k, k + 1, k + u + 1, k + 1, k + u + 2, k + u + 1); }
    g.setAttribute('position', this.p); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true;
  }
  /** a b along the foot, d c along the head; `n` the way it bellies, `deep` how far (m); `flog` 0..1; `loose` how bunched. */
  hang(a: V, b: V, c: V, d: V, n: V, deep: number, t: number, flog: number, loose: number, roach = 0) {
    const { u: U, v: W, p } = this; let k = 0;
    for (let j = 0; j <= W; j++) for (let i = 0; i <= U; i++, k++) {
      const u = i / U, v = j / W, w0 = (1 - u) * (1 - v), w1 = u * (1 - v), w2 = u * v, w3 = (1 - u) * v;
      const round = Math.pow(Math.sin(Math.PI * u), 0.8) * Math.pow(Math.sin(Math.PI * mix(0.12, 0.97, v)), 0.75);
      const lash = flog * (0.25 + 0.75 * (1 - v)) * (Math.sin(t * 13 - v * 7 + u * 5) * 0.6 + Math.sin(t * 21 + v * 5 - u * 9) * 0.4);
      const fold = loose * Math.sin(v * 17 + u * 2.5) * 0.35 * Math.sin(Math.PI * Math.min(1, v * 1.05)) + loose * Math.sin(u * 23) * 0.12;
      const out = deep * (round + lash * 0.55) + fold, arch = roach * Math.sin(Math.PI * u) * (1 - v) * (1 - v);
      p.setXYZ(k, a.x * w0 + b.x * w1 + c.x * w2 + d.x * w3 + n.x * out, a.y * w0 + b.y * w1 + c.y * w2 + d.y * w3 + n.y * out + arch, a.z * w0 + b.z * w1 + c.z * w2 + d.z * w3 + n.z * out);
    }
    p.needsUpdate = true; this.mesh.geometry.computeVertexNormals();
  }
}

interface Rigged { plan: SailPlan; mast: Mast; /** which mast it hangs on */ i: number; /** the scrap set on a jury mast */ jury?: boolean; cloth: Cloth; yard?: THREE.Group; boom?: THREE.Group; gaff?: THREE.Group; set: number }
/** A mast and all that goes with it when it falls: everything in the ship's frame, turned about where it snaps. */
interface Pole { g: THREE.Group; m: Mast; snap: number; /** stays to the next mast ahead: they part when either goes */ link: THREE.Object3D | null; spare: THREE.Group; /** seconds since it was cut loose, and which way it slid off */ adrift: number; off: V }
interface Gun { g: THREE.Group; /** all that runs in and out, and the barrel on it */ body: THREE.Group; barrel: THREE.Object3D; out: number; /** seconds until it's loaded, 0 run out */ wait: number; since: number; train: number; pitch: number }

export class ShipModel {
  readonly group = new THREE.Group();
  /** the wheel turns with the helm; hands go on its rim */
  private wheel = new THREE.Group(); private rudder = new THREE.Group(); private capstan = new THREE.Group(); private pumpArm = new THREE.Group();
  private rig: Rigged[] = []; private tops = 1;
  private running: Lines; private guns: Gun[] = []; private poles: Pole[] = [];
  private gashes: THREE.InstancedMesh; private planks: THREE.InstancedMesh; private seen = -1;
  private canvas: { plain: THREE.MeshStandardMaterial; dressed: THREE.MeshStandardMaterial }; private torn = 0;
  private pennant: THREE.Mesh; private flag: THREE.BufferAttribute; private flagYaw = 0; private flagLift = 0; private flagAt = v3();
  private wood: THREE.MeshStandardMaterial; private ropeMat: THREE.MeshStandardMaterial;
  private moor: Rope[] = []; private plank = new THREE.Group(); private gates: THREE.Object3D[] = [];
  private anchor = new THREE.Group(); private cable: Rope;
  private trash: { dispose(): void }[] = [];
  private t = Math.random() * 20; private spin = 0; private pumping = 0;
  /** how the ropes are being worked, for the hands on them: 0..1 round each heave */
  heave = 0;
  /** where the gangplank lands (ship's frame), or null while it's stowed */
  ashore: { side: number; to: V } | null = null;

  constructor(readonly plan: ShipPlan, private look: ShipLook, private wounds: Wounds | null = null) {
    this.wood = new THREE.MeshStandardMaterial({ map: woodGrain(), vertexColors: true, roughness: 0.66, side: THREE.DoubleSide });
    this.ropeMat = new THREE.MeshStandardMaterial({ color: 0xb89c70, roughness: 0.95 });
    const tar = new THREE.MeshStandardMaterial({ color: 0x3d3226, roughness: 0.9 }), glass = new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xffb455, emissiveIntensity: 0.9, roughness: 0.3 });
    this.trash.push(this.wood, this.ropeMat, tar, glass);
    const lit = new Build(), b = new Build();
    this.poles = plan.masts.map((m) => ({ g: new THREE.Group(), m, snap: snapAt(plan, m), link: null, spare: new THREE.Group(), adrift: 0, off: v3() }));
    for (const q of this.poles) { q.spare.visible = false; this.group.add(q.g, q.spare); }
    this.hull(b, look); this.decks(b, look); this.furniture(b, look, lit); this.spars(b);
    this.add(b.done(true), this.wood); this.add(lit.done(), glass, false);
    this.fittings(look); this.standing(tar);
    this.running = new Lines(140, this.ropeMat); this.group.add(this.running.mesh);
    this.canvas = this.cloths(0); this.sails();
    // Where she's been shot through, and where it's been planked over.
    const hole = gash(), patch = planking(); this.gashes = new THREE.InstancedMesh(hole, this.wood, 16); this.planks = new THREE.InstancedMesh(patch, this.wood, 16);
    for (const o of [this.gashes, this.planks]) { o.count = 0; o.frustumCulled = false; o.castShadow = false; o.receiveShadow = true; this.group.add(o); }
    // Masthead pennant.
    const pg = new THREE.BufferGeometry(), pi: number[] = [];
    this.flag = new THREE.BufferAttribute(new Float32Array(26 * 3), 3).setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < 12; i++) pi.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    pg.setAttribute('position', this.flag); pg.setIndex(pi);
    const fm = new THREE.MeshStandardMaterial({ color: look.flag ?? 0xb8402e, roughness: 0.9, side: THREE.DoubleSide }); this.trash.push(fm);
    this.pennant = new THREE.Mesh(pg, fm); this.pennant.frustumCulled = false; this.pennant.castShadow = true;
    const high = plan.masts.reduce((a, m) => (m.top > a.top ? m : a)); this.poles[plan.masts.indexOf(high)].g.add(this.pennant); this.flagAt.set(0, high.top - 0.15, high.z - 0.35);
    // The anchor and its cable.
    this.cable = new Rope(0.03 + plan.L * 0.0014, this.ropeMat, 14); this.group.add(this.anchor, this.cable.mesh);
    // No sea inside her: a lid at the rail that only writes depth.
    const lid = new THREE.Mesh(this.lid(), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true, transparent: true, side: THREE.DoubleSide }));
    lid.renderOrder = 0.5; lid.userData.lid = true; this.group.add(lid); this.trash.push(lid.material as THREE.Material);
  }
  private add(g: THREE.BufferGeometry, m: THREE.Material, shadow = true, to: THREE.Object3D = this.group) { const o = new THREE.Mesh(g, m); o.castShadow = shadow; o.receiveShadow = true; to.add(o); return o; }
  private piece(to: THREE.Object3D, f: (b: Build) => void) { const b = new Build(); f(b); return this.add(b.done(true), this.wood, true, to); }

  // ---- the hull --------------------------------------------------------------------------------

  private hull(b: Build, look: ShipLook) {
    const p = this.plan, n = p.strakes, side0 = col(look.hull).multiplyScalar(1.55), trim = col(look.trim).multiplyScalar(1.25), bottom = col(0x5d3a2b), inner = col(0xa87d4f), wale = col(0x33251b).lerp(side0, 0.15);
    const lap = 0.012 + p.L * 0.0006;
    for (const s of [1, -1]) for (let k = 0; k < n; k++) {
      const k0 = k / n, k1 = (k + 1) / n, wide = k === Math.round(n * 0.62) || k === Math.round(n * 0.8);
      for (let i = 0; i < STATIONS; i++) {
        const t0 = T(i), t1 = T(i + 1), out = lap + (wide ? 0.05 : 0);
        const a = skinAt(p, t0, k0, s, out), c = skinAt(p, t1, k0, s, out), d = skinAt(p, t1, k1, s, wide ? 0.05 : 0), e = skinAt(p, t0, k1, s, wide ? 0.05 : 0);
        const y = (a.y + e.y) / 2, base = wide ? wale : y < 0.12 ? bottom : k >= n - 2 ? trim : side0;
        // Planks aren't all of a colour, and butt where they butt.
        const butt = Math.floor((i + k * 7) / 8), shade = 0.9 + (((butt * 5 + k * 3) % 7) / 7) * 0.16, uv = [t0 * p.L * 0.3 + k * 0.37, k * 0.19, t1 * p.L * 0.3 + k * 0.37, k * 0.19 + 0.16];
        b.quad(a, c, d, e, base, uv, shade);
        if (k) b.quad(skinAt(p, t0, k0, s, -0.01), skinAt(p, t1, k0, s, -0.01), c, a, base, uv, shade * 0.45);
        // (The top of a wale stands proud of the strake above it: close the ledge.)
        if (k && (k - 1 === Math.round(n * 0.62) || k - 1 === Math.round(n * 0.8))) { const q0 = skinAt(p, t0, k0, s, 0), q1 = skinAt(p, t1, k0, s, 0), o0 = skinAt(p, t0, k0, s, 0.052), o1 = skinAt(p, t1, k0, s, 0.052); b.quad(q0, q1, o1, o0, wale, uv, shade); b.quad(o0, o1, q1, q0, wale, uv, shade); }
      }
    }
    // Inside the bulwarks: planking and timbers, then the rail over all.
    for (const s of [1, -1]) for (let i = 0; i < STATIONS; i++) {
      const pts = [i, i + 1].map((j) => { const t = T(j), z = (t - 0.5) * p.L, g = gunwale(p, t), floor = Math.min(g - 0.05, deckAt(p, 0, z)), x = (y: number) => s * halfAt(p, z, y), zz = skinAt(p, t, 1, s).z; return [v3(x(floor), floor, zz), v3(x(g), g, zz), skinAt(p, t, 1, s, 0.05)] as const; });
      const [[f0, g0, o0], [f1, g1, o1]] = pts, t = T(i);
      b.quad(f0, f1, g1, g0, inner, [t * p.L * 0.3, 0, T(i + 1) * p.L * 0.3, 0.5], 0.95 + (i % 3) * 0.04);
      if (i % 2 === 0) { const inw = v3(-s * 0.07, 0, 0), w = v3(0, 0, 0.055); b.quad(f0.clone().add(inw).sub(w), f0.clone().add(inw).add(w), g0.clone().add(inw).add(w), g0.clone().add(inw).sub(w), OAK, [0, 0, 0.4, 0.2], 0.8); b.quad(f0.clone().add(inw).add(w), f0.clone().add(w), g0.clone().add(w), g0.clone().add(inw).add(w), OAK, [0, 0, 0.4, 0.2], 0.62); b.quad(f0.clone().add(inw).sub(w), f0.clone().sub(w), g0.clone().sub(w), g0.clone().add(inw).sub(w), OAK, [0, 0, 0.4, 0.2], 0.62); }
      const h = 0.05 + p.L * 0.0013, i0 = g0.clone().add(v3(-s * 0.06)), i1 = g1.clone().add(v3(-s * 0.06)), q = (v: V, dy: number) => v.clone().add(v3(0, dy)), ring0 = [q(o0, -h), q(o0, h), q(i0, h), q(i0, -h)], ring1 = [q(o1, -h), q(o1, h), q(i1, h), q(i1, -h)];
      for (let k = 0; k < 4; k++) b.quad(ring0[k], ring1[k], ring1[(k + 1) % 4], ring0[(k + 1) % 4], this.plan.gilded && k === 0 ? GOLD : OAK, [t * 6, 0, t * 6 + 0.2, 0.15], k === 1 ? 1.2 : 0.95);
    }
    // Transom, sternpost, stem and keel.
    const row = Array.from({ length: n + 1 }, (_, k) => skinAt(p, 0, k / n, 1));
    for (let k = 0; k < n; k++) { const a = row[k], c = row[k + 1], m = (v: V) => v3(-v.x, v.y, v.z); b.quad(m(a), a, c, m(c), a.y < 0.1 ? bottom : k >= n - 2 ? trim : side0, [0, k * 0.2, a.x * 0.4, k * 0.2 + 0.16], 0.92 + (k % 3) * 0.05); }
    const keelW = 0.09 + p.L * 0.006;
    for (let i = 0; i < STATIONS; i++) { const a = skinAt(p, T(i), 0, 1), c = skinAt(p, T(i + 1), 0, 1); a.x = c.x = 0; b.rod(keelW, keelW, a.setY(a.y - keelW * 0.7), c.setY(c.y - keelW * 0.7), DARK, 4); }
    for (let k = 0; k < 8; k++) { const a = skinAt(p, 1, k / 8, 1), c = skinAt(p, 1, (k + 1) / 8, 1); a.x = c.x = 0; b.rod(keelW * 1.05, keelW * 1.05, a, c, DARK, 6); }
    const stemTop = skinAt(p, 1, 1, 1); b.rod(keelW, keelW * 0.7, v3(0, stemTop.y, stemTop.z), v3(0, stemTop.y + p.L * 0.02 + 0.1, stemTop.z + 0.1), DARK, 6);
    // Channels the shrouds spread from.
    for (const m of p.masts) for (const s of [1, -1]) { const g = this.chain(m, s, 0); if (p.L > 12) b.box(0.32, 0.09, m.r * 9 + 1.2, v3(g.x + s * 0.02, g.y - 0.02, g.z - 0.1), DARK); }
  }
  /** Where a shroud meets the ship's side. */
  private chain(m: Mast, side: number, k: number) {
    const spread = 0.5 + m.r * 2.2, z = m.z - 0.5 - (k - 0.6) * spread, t = stationAt(this.plan, z), q = skinAt(this.plan, t, 0.97, side, this.plan.L > 12 ? 0.18 : 0.04);
    return q.setY(gunwale(this.plan, t) - 0.12);
  }

  private lid() {
    const p = this.plan, q: number[] = [], main = p.decks[0], z0 = main.z0, z1 = main.z1, n = 14;
    for (let i = 0; i < n; i++) {
      const c = [i, i + 1].map((j) => { const z = z0 + ((z1 - z0) * j) / n, y = Math.max(main.y + 0.25, gunwale(p, stationAt(p, z)) - 0.06), x = halfAt(p, z, y); return [x, y, z] as const; });
      const [[x0, y0, a], [x1, y1, d]] = c; q.push(x0, y0, a, x1, y1, d, -x1, y1, d, x0, y0, a, -x1, y1, d, -x0, y0, a);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); return g;
  }

  // ---- decks, stairs, rails -----------------------------------------------------------------------

  private decks(b: Build, look: ShipLook) {
    const p = this.plan, trim = col(look.trim);
    p.decks.forEach((d, i) => {
      // Laid planks, fore and aft, each its own shade.
      const w = 0.24, n = Math.ceil(p.B / 2 / w), steps = Math.max(3, Math.round((d.z1 - d.z0) / 1.1));
      for (let k = -n; k < n; k++) for (let j = 0; j < steps; j++) {
        const z0 = d.z0 + ((d.z1 - d.z0) * j) / steps, z1 = d.z0 + ((d.z1 - d.z0) * (j + 1)) / steps, h0 = halfAt(p, z0, d.y) + 0.05, h1 = halfAt(p, z1, d.y) + 0.05, x = (e: number, h: number) => Math.max(-h, Math.min(h, e * w));
        if (x(k, h0) === x(k + 1, h0) && x(k, h1) === x(k + 1, h1)) continue;
        const shade = 0.86 + ((((k + 40) * 7 + Math.floor((j + (k & 3)) / 4) * 5) % 9) / 9) * 0.2;
        b.quad(v3(x(k, h0), d.y, z0), v3(x(k, h1), d.y, z1), v3(x(k + 1, h1) - 0.008, d.y, z1), v3(x(k + 1, h0) - 0.008, d.y, z0), DECK, [z0 * 0.5 + k * 0.31, k * 0.17, z1 * 0.5 + k * 0.31, k * 0.17 + 0.13], shade);
      }
      if (!i) return;
      // Where a raised deck steps down: a panelled bulkhead, a beam, and a balustrade broken by the stairs.
      for (const e of [d.z0, d.z1]) {
        const low = p.decks.find((o) => o !== d && o.y < d.y && Math.abs((e === d.z0 ? o.z1 : o.z0) - e) < 0.05); if (!low) continue;
        const f = e === d.z1 ? 1 : -1, h = Math.min(halfAt(p, e, d.y), halfAt(p, e, low.y)) + 0.06, H = d.y - low.y;
        b.box(h * 2, H, 0.1, v3(0, low.y + H / 2, e - f * 0.06), col(0x9c7044));
        for (let k = 0; k <= 8; k++) b.box(0.07, H, 0.05, v3(-h + (h * 2 * k) / 8, low.y + H / 2, e + f * 0.01), OAK);
        b.box(h * 2, 0.16, 0.2, v3(0, d.y - 0.06, e), trim);
        const cuts = p.stairs.filter((s) => Math.abs(s.z1 - e) < 0.05).map((s) => [s.x - s.w / 2, s.x + s.w / 2]).sort((x, y) => x[0] - y[0]);
        let x0 = -h; for (const [c0, c1] of [...cuts, [h, h]]) { if (c0 - x0 > 0.3) this.balustrade(b, x0, c0, d.y, e - f * 0.12, trim); x0 = c1; }
      }
    });
    for (const s of p.stairs) {
      const n = Math.max(3, Math.round((s.y1 - s.y0) / 0.24)), dz = (s.z1 - s.z0) / n, dy = (s.y1 - s.y0) / n;
      for (let k = 0; k < n; k++) b.box(s.w, 0.05, Math.abs(dz) + 0.05, v3(s.x, s.y0 + dy * (k + 1) - 0.025, s.z0 + dz * (k + 0.5)), DECK.clone().multiplyScalar(0.9 + (k % 3) * 0.07));
      const len = Math.hypot(s.z1 - s.z0, s.y1 - s.y0), a = Math.atan2(s.y1 - s.y0, Math.abs(s.z1 - s.z0)) * -Math.sign(s.z1 - s.z0);
      for (const o of [-1, 1]) {
        b.box(0.06, 0.26, len, v3(s.x + (o * s.w) / 2, (s.y0 + s.y1) / 2, (s.z0 + s.z1) / 2), OAK, new THREE.Euler(a, 0, 0));
        const x = s.x + (o * s.w) / 2; b.rod(0.028, 0.028, v3(x, s.y0 + 0.95, s.z0), v3(x, s.y1 + 0.95, s.z1), trim, 6);
        for (const k of [0.02, 0.5]) b.rod(0.025, 0.025, v3(x, s.y0 + (s.y1 - s.y0) * k, s.z0 + (s.z1 - s.z0) * k), v3(x, s.y0 + (s.y1 - s.y0) * k + 0.95, s.z0 + (s.z1 - s.z0) * k), OAK, 5);
      }
    }
  }
  private balustrade(b: Build, x0: number, x1: number, y: number, z: number, trim: THREE.Color) {
    const n = Math.max(1, Math.round((x1 - x0) / 0.34));
    for (let k = 0; k <= n; k++) { const x = x0 + ((x1 - x0) * k) / n; b.rod(0.03, 0.045, v3(x, y, z), v3(x, y + 0.42, z), DECK, 6); b.rod(0.045, 0.028, v3(x, y + 0.42, z), v3(x, y + 0.86, z), DECK, 6); }
    b.box(x1 - x0 + 0.08, 0.08, 0.13, v3((x0 + x1) / 2, y + 0.9, z), trim);
  }

  private furniture(b: Build, look: ShipLook, lit: Build) {
    const p = this.plan, trim = col(look.trim), wall = col(0xa67a4b);
    for (const f of p.blocks) {
      const c = v3(f.x, f.y + f.h / 2, f.z);
      if (f.kind === 'cabin') {
        b.box(f.w, f.h, f.d, c, wall); b.box(f.w + 0.14, 0.07, f.d + 0.14, v3(f.x, f.y + f.h + 0.02, f.z), DECK); b.box(f.w + 0.04, 0.09, f.d + 0.04, v3(f.x, f.y + 0.045, f.z), trim);
        for (const s of [1, -1]) for (const z of f.d > 2 ? [-0.7, 0, 0.7] : [0]) { lit.box(0.02, 0.2, 0.3, v3(f.x + s * (f.w / 2 + 0.012), f.y + f.h * 0.62, f.z + z), col(0xffffff)); b.box(0.03, 0.27, 0.37, v3(f.x + s * (f.w / 2 + 0.002), f.y + f.h * 0.62, f.z + z), DARK); }
      } else if (f.kind === 'chest') { b.box(f.w, f.h * 0.72, f.d, v3(f.x, f.y + f.h * 0.36, f.z), OAK); b.box(f.w + 0.05, f.h * 0.28, f.d + 0.05, v3(f.x, f.y + f.h * 0.86, f.z), OAK.clone().multiplyScalar(1.15)); for (const x of [-0.35, 0.35]) b.box(0.07, f.h + 0.02, f.d + 0.08, v3(f.x + x * f.w, f.y + f.h / 2, f.z), IRON); }
      else {
        // A coaming and a grating (or the live-well's lid).
        for (const s of [1, -1]) { b.box(0.12, f.h, f.d, v3(f.x + (s * f.w) / 2, c.y, f.z), OAK); b.box(f.w + 0.12, f.h, 0.12, v3(f.x, c.y, f.z + (s * f.d) / 2), OAK); }
        const n = Math.round(f.w / 0.16), m = Math.round(f.d / 0.16);
        if (f.kind === 'hatch') { b.box(f.w - 0.1, 0.02, f.d - 0.1, v3(f.x, f.y + f.h - 0.14, f.z), col(0x1a120c)); for (let k = 1; k < n; k++) b.box(0.055, 0.06, f.d - 0.1, v3(f.x - f.w / 2 + (f.w * k) / n, f.y + f.h - 0.03, f.z), DECK); for (let k = 1; k < m; k++) b.box(f.w - 0.1, 0.05, 0.05, v3(f.x, f.y + f.h - 0.035, f.z - f.d / 2 + (f.d * k) / m), DECK.clone().multiplyScalar(0.9)); }
        else for (let k = 0; k < 5; k++) b.box(f.w / 5 - 0.015, 0.05, f.d - 0.08, v3(f.x - f.w / 2 + (f.w * (k + 0.5)) / 5, f.y + f.h - 0.02, f.z), DECK.clone().multiplyScalar(0.92 + (k % 2) * 0.1));
      }
    }
    // The cabin door, lamps either side.
    if (p.door) {
      const [x, y, z] = p.door, tall = p.L > 15, h = tall ? 1.8 : 0.85, w = tall ? 0.92 : 0.8;
      const f = tall ? 1 : -1; b.box(w + 0.16, h + 0.1, 0.07, v3(x, y + h / 2, z + f * 0.03), OAK); b.box(w, h, 0.07, v3(x, y + h / 2, z + f * 0.06), col(0x6e4526)); for (let k = -1; k <= 1; k++) b.box(0.02, h - 0.1, 0.02, v3(x + k * w * 0.25, y + h / 2, z + f * 0.1), DARK); b.box(0.06, 0.06, 0.06, v3(x + w * 0.34, y + h * 0.5, z + f * 0.12), GOLD);
      if (tall) for (const s of [1, -1]) { lit.box(0.42, 0.62, 0.03, v3(x + s * 1.05, y + 1.1, z + 0.05), col(0xffffff)); b.box(0.52, 0.72, 0.03, v3(x + s * 1.05, y + 1.1, z + 0.03), OAK); for (const o of [-0.07, 0.07]) b.box(0.025, 0.62, 0.02, v3(x + s * 1.05 + o, y + 1.1, z + 0.07), DARK); b.box(0.42, 0.025, 0.02, v3(x + s * 1.05, y + 1.1, z + 0.07), DARK); }
    }
    // The stern: lights, galleries and gilding on the ships that can afford them.
    const stern = (k: number) => skinAt(p, 0, k, 1), lamp = (x: number, y: number, z: number, s: number) => { b.rod(0.03 * s, 0.03 * s, v3(x, y - 0.6 * s, z), v3(x, y, z), IRON, 5); lit.box(0.2 * s, 0.28 * s, 0.2 * s, v3(x, y + 0.16 * s, z), col(0xffffff)); b.geo(new THREE.ConeGeometry(0.2 * s, 0.17 * s, 6), new THREE.Matrix4().setPosition(x, y + 0.39 * s, z), GOLD); for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.box(0.025 * s, 0.3 * s, 0.025 * s, v3(x + i * 0.1 * s, y + 0.16 * s, z + j * 0.1 * s), IRON); };
    const zAft = stern(0.9).z, gw = gunwale(p, 0);
    if (p.L > 15) {
      const rows = p.gilded ? [[0.68, 5], [0.86, 4]] : [[0.8, 4]];
      for (const [k, n] of rows) { const q = stern(k), w = q.x * 1.72; b.box(w + 0.2, 0.1, 0.3, v3(0, q.y - 0.56, q.z - 0.1), p.gilded ? GOLD : trim); b.box(w + 0.2, 0.1, 0.3, v3(0, q.y + 0.56, q.z - 0.14), p.gilded ? GOLD : trim); for (let i = 0; i < n; i++) { const x = -w / 2 + (w * (i + 0.5)) / n, ww = (w / n) * 0.7; lit.box(ww, 0.9, 0.05, v3(x, q.y, q.z - 0.05), col(0xffffff)); for (const o of [-0.5, -0.17, 0.17, 0.5]) b.box(0.035, 0.94, 0.05, v3(x + o * ww, q.y, q.z - 0.08), p.gilded ? GOLD : DARK); for (const o of [-0.45, 0, 0.45]) b.box(ww, 0.035, 0.05, v3(x, q.y + o, q.z - 0.08), DARK); } }
      b.box(stern(1).x * 2 + 0.2, 0.16, 0.24, v3(0, gw + 0.06, stern(1).z), p.gilded ? GOLD : trim);
      if (p.gilded) for (const s of [1, -1]) for (let k = 0; k < 5; k++) b.geo(new THREE.SphereGeometry(0.17 - k * 0.018, 8, 6), new THREE.Matrix4().setPosition(s * (stern(1).x - k * 0.55), gw + 0.22 + k * 0.12, stern(1).z), GOLD);
      for (const x of p.gilded ? [-1.9, 0, 1.9] : [-1.4, 1.4]) lamp(x, gw + (x ? 0.7 : 1.05), zAft - 0.2, 1.5);
    } else lamp(0, gw + 0.55, zAft + 0.1, 0.9);
    lamp(p.B * 0.06, gunwale(p, 0.97) + 0.5, p.L * 0.475, 0.8);
    // Gun ports along the lower deck of the great ship: lids up, painted red within.
    if (p.gilded) for (const s of [1, -1]) for (let k = 0; k < 8; k++) { const t = 0.2 + k * 0.078, q = skinAt(p, t, 0.6, s, 0.03), a = q.x < 0 ? -1 : 1; b.box(0.06, 0.56, 0.66, q, col(0x17100c)); b.rod(0.11, 0.09, q.clone().add(v3(-a * 0.1)), q.clone().add(v3(a * 0.42)), IRON, 8); b.box(0.5, 0.05, 0.72, q.clone().add(v3(a * 0.26, 0.36, 0)), col(0x9c2f22), new THREE.Euler(0, 0, a * 0.25)); }
    // Fife rails at the masts, with the falls of the halyards coiled on the pins.
    for (const [x, y, z] of p.pins) { b.box(0.62, 0.07, 0.12, v3(x, y + 0.82, z), OAK); for (const o of [-0.27, 0.27]) b.box(0.07, 0.82, 0.07, v3(x + o, y + 0.41, z), OAK); for (const o of [-0.18, 0, 0.18]) { b.rod(0.014, 0.018, v3(x + o, y + 0.7, z), v3(x + o, y + 0.97, z), DARK, 5); b.geo(new THREE.TorusGeometry(0.085, 0.02, 4, 10), new THREE.Matrix4().makeRotationX(0.15).setPosition(x + o, y + 0.66, z + 0.08), col(0xcbb084)); } }
    // Bitts for the mooring lines, coils, a few casks and a water butt.
    for (const s of [1, -1]) for (const z of [p.L * 0.34, -p.L * 0.36]) { const y = deckAt(p, 0, z), x = s * (halfAt(p, z, y) - 0.28); for (const o of [-0.16, 0.16]) b.rod(0.06, 0.07, v3(x, y, z + o), v3(x, y + 0.42, z + o), DARK, 7); }
    const coil = (x: number, y: number, z: number, r: number) => { for (let k = 0; k < 3; k++) b.geo(new THREE.TorusGeometry(r - k * 0.02, 0.028, 5, 16), new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(x, y + 0.03 + k * 0.05, z), col(0xcbb084)); };
    const deck = p.decks[0], cask = (x: number, z: number) => { const y = deckAt(p, x, z, deck.y); b.rod(0.2, 0.25, v3(x, y, z), v3(x, y + 0.32, z), OAK, 10); b.rod(0.25, 0.2, v3(x, y + 0.32, z), v3(x, y + 0.64, z), OAK, 10); for (const h of [0.1, 0.54]) b.rod(0.225, 0.225, v3(x, y + h, z), v3(x, y + h + 0.04, z), IRON, 10); };
    const edge = (z: number, s: number) => s * (halfAt(p, z, deck.y) - 0.42);
    if (p.L > 15) { cask(edge(deck.z1 - 1.6, 1), deck.z1 - 0.7); cask(edge(deck.z1 - 1.6, 1) - 0.1, deck.z1 - 1.3); cask(edge(deck.z0 + 3, -1), deck.z0 + 0.5); coil(edge(1, 1), deck.y, p.gate + 1.5, 0.26); coil(edge(1, -1), deck.y, p.gate - 1.4, 0.26); }
    else if (p.L < 10) {
      // A fisherman: nets heaped on the quarter, floats, a crate for the catch.
      for (let k = 0; k < 7; k++) b.geo(new THREE.SphereGeometry(0.24, 7, 5), new THREE.Matrix4().makeScale(1.3, 0.5, 1).setPosition(-0.72 + (k % 3) * 0.24, 0.78 + (k > 4 ? 0.13 : 0), -2.0 - Math.floor(k / 3) * 0.3), col(k % 2 ? 0x74805f : 0x838c6a)); for (let k = 0; k < 5; k++) b.geo(new THREE.SphereGeometry(0.07, 7, 5), new THREE.Matrix4().setPosition(-0.95 + k * 0.2, 0.96, -1.95 - (k % 2) * 0.35), col(0xc65a34));
      b.box(0.62, 0.3, 0.42, v3(0.85, 0.83, -1.95), OAK); coil(-0.85, 0.68, 0.4, 0.2);
    } else { cask(edge(-0.2, -1), -0.4); coil(edge(2.4, 1), 1.1, 2.5, 0.22); coil(edge(-3.6, -1), 1.1, -3.6, 0.22); }
  }

  // ---- the rig --------------------------------------------------------------------------------------

  private spars(b: Build) {
    const p = this.plan, s0 = at(p.sprit.from), s1 = at(p.sprit.to);
    b.rod(0.05 + p.L * 0.0055, 0.03 + p.L * 0.003, s0, s1, SPAR, 9);
    if (p.gilded) { const q = skinAt(p, 1, 0.86, 1); // A gilded sea-lion rearing under the bowsprit, on the knee of the head.
      const g = (r0: number, r1: number, a: P3, c: P3, n = 9) => b.rod(r0, r1, v3(a[0], q.y + a[1], q.z + a[2]), v3(c[0], q.y + c[1], q.z + c[2]), GOLD, n), ball = (r: number, x: number, y: number, z: number, sy = 1, sz = 1) => b.geo(new THREE.SphereGeometry(r, 10, 8), new THREE.Matrix4().makeScale(1, sy, sz).setPosition(x, q.y + y, q.z + z), GOLD);
      b.rod(0.24, 0.12, v3(0, q.y - 1.5, q.z - 0.6), v3(0, q.y - 0.5, q.z + 1.7), DARK, 6); g(0.2, 0.36, [0, -0.7, 0.9], [0, 0.1, 1.5]); g(0.36, 0.27, [0, 0.1, 1.5], [0, 0.72, 1.62]); ball(0.29, 0, 0.98, 1.78, 1, 1.15); ball(0.15, 0, 0.92, 2.1, 0.8, 1.2); for (let k = 0; k < 7; k++) { const a = -0.6 + (k / 6) * (Math.PI + 1.2); ball(0.12, Math.cos(a) * 0.3, 0.92 + Math.sin(a) * 0.3, 1.6); }
      for (const s of [1, -1]) { g(0.1, 0.06, [s * 0.26, 0.42, 1.6], [s * 0.34, 0.26, 2.15], 6); for (const y of [0, -0.75]) g(0.08, 0.05, [s * 1.7, y - 0.05, -1.6], [s * 0.12, y + 0.02, 1.35], 6); } }
    p.masts.forEach((m, i) => {
      // What's left standing when she loses it: a stump, splintered (inside the mast until then).
      const snap = this.poles[i].snap, hull = b, raw = col(0xe2bd84);
      hull.rod(m.r, m.r * 0.94, v3(0, m.deck - 0.1, m.z), v3(0, snap, m.z), SPAR, 12);
      for (let k = 0; k < 7; k++) { const a = k * 2.4, r = m.r * (k ? 0.5 : 0); hull.rod(m.r * 0.36, 0.01, v3(Math.cos(a) * r, snap - 0.02, m.z + Math.sin(a) * r), v3(Math.cos(a) * r * 0.9, snap + m.r * (1 + (k * 0.37) % 1.3), m.z + Math.sin(a) * r * 0.9), raw, 5); }
      for (const y of [m.deck + 0.12, m.deck + 1.6, m.deck + 3.2]) if (y < snap) hull.rod(m.r * 1.08, m.r * 1.08, v3(0, y - 0.05, m.z), v3(0, y + 0.05, m.z), IRON, 12);
      this.piece(this.poles[i].g, (b) => {
      const cut = m.hounds + (m.platform ? 1.2 : 0), rake = m.top * 0.012;
      b.rod(m.r * 0.97, m.r * 0.72, v3(0, snap - 0.03, m.z), v3(0, m.platform ? cut : m.top, m.z - (m.platform ? rake * 0.6 : rake)), SPAR, 12);
      if (m.platform) { b.rod(m.r * 0.55, m.r * 0.3, v3(0, m.hounds - 0.6, m.z + m.r * 0.9), v3(0, m.top, m.z - rake + m.r * 0.5), SPAR, 10); b.rod(m.r * 3.4, m.r * 3.9, v3(0, m.hounds - 0.16, m.z), v3(0, m.hounds, m.z), OAK, 14); for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; b.rod(0.02, 0.02, v3(Math.cos(a) * m.r * 3.7, m.hounds, m.z + Math.sin(a) * m.r * 3.7), v3(Math.cos(a) * m.r * 3.7, m.hounds + 0.75, m.z + Math.sin(a) * m.r * 3.7), OAK, 4); } b.geo(new THREE.TorusGeometry(m.r * 3.7, 0.035, 5, 20), new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, m.hounds + 0.76, m.z), OAK); }
      b.geo(new THREE.SphereGeometry(m.r * 0.5, 8, 6), new THREE.Matrix4().setPosition(0, m.top + 0.05, m.z - rake + (m.platform ? m.r * 0.5 : 0)), p.gilded ? GOLD : DARK);
      for (const y of [m.deck + 1.6, m.deck + 3.2]) if (y > snap) b.rod(m.r * 1.08, m.r * 1.08, v3(0, y - 0.05, m.z), v3(0, y + 0.05, m.z), IRON, 12);
      for (let k = 0; k < 6; k++) { const a = k * 1.05 + 0.4; b.rod(m.r * 0.3, 0.01, v3(Math.cos(a) * m.r * 0.55, snap, m.z + Math.sin(a) * m.r * 0.55), v3(Math.cos(a) * m.r * 0.5, snap - m.r * (0.6 + (k * 0.41) % 1), m.z + Math.sin(a) * m.r * 0.5), raw, 5); }
      });
      // A spare spar to lash to the stump and make do with.
      const tall = m.top * 0.42;
      this.piece(this.poles[i].spare, (b) => { b.rod(m.r * 0.6, m.r * 0.36, v3(m.r * 1.35, m.deck + 0.05, m.z), v3(m.r * 0.5, tall, m.z), SPAR, 9); for (const y of [0.5, 0.95, 1.3]) for (const o of [0, 0.07]) b.geo(new THREE.TorusGeometry(m.r * 1.5, 0.028, 5, 14), new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(m.r * 0.6, m.deck + y + o, m.z), col(0xcbb084)); });
    });
  }
  private stay(m: Mast, y: number) { return v3(0, y, m.z - (y / m.top) * m.top * 0.012); }

  private standing(tar: THREE.Material) {
    const p = this.plan, r = 0.012 + p.L * 0.0006, tip = at(p.sprit.to);
    p.masts.forEach((m, i) => {
      const l = new Lines(260, tar); l.start(); this.poles[i].g.add(l.mesh);
      const n = p.L > 15 ? 4 : p.L > 12 ? 3 : 2, head = (s: number) => this.stay(m, m.hounds - 0.3).add(v3(s * m.r));
      for (const s of [1, -1]) {
        const feet = Array.from({ length: n }, (_, k) => this.chain(m, s, k)), h = head(s);
        for (const f of feet) { l.add(f, h, r); }
        // Ratlines, up which the hands go aloft.
        const rungs = Math.floor((m.hounds - feet[0].y) / 0.42);
        if (n > 1) for (let k = 1; k < rungs - 1; k++) { const t = k / rungs; for (let j = 0; j < n - 1; j++) l.add(feet[j].clone().lerp(h, t), feet[j + 1].clone().lerp(h, t), r * 0.6); }
        if (m.platform) for (const o of [-0.5, 0.4]) l.add(v3(s * m.r * 3.6, m.hounds + 0.05, m.z + o), this.stay(m, m.top - (m.top - m.hounds) * 0.3), r * 0.8);
        // Backstays.
        l.add(skinAt(p, stationAt(p, m.z - p.L * 0.14), 0.98, s), this.stay(m, m.top - 0.6), r * 0.8);
      }
      const before = p.masts[i - 1];
      if (before) { const l = new Lines(4, tar); l.start(); this.group.add((this.poles[i].link = l.mesh)); l.add(this.stay(m, m.hounds), v3(0, deckAt(p, 0, before.z - 0.8, before.deck) + 1.2, before.z - 0.6), r * 1.1); l.add(this.stay(m, m.top - 0.4), this.stay(before, before.hounds + 1), r * 0.8); l.end(); }
      else { l.add(this.stay(m, m.hounds), at(p.sprit.from).lerp(tip, 0.35), r * 1.2); l.add(this.stay(m, m.top - 0.5), tip, r); }
      l.end();
    });
    const l = new Lines(2, tar); l.start();
    const stem = skinAt(p, 1, 0.45, 1).setX(0); l.add(tip.clone().lerp(at(p.sprit.from), 0.08), stem, r * 1.2);
    l.end(); this.group.add(l.mesh);
  }

  /** Her sailcloth, whole (0) or shot to ribbons (3). */
  private cloths(torn: number) {
    const look = this.look, tint = look.sail ?? 0xf1e5c8, make = (dressed: boolean) => { const t = canvasCloth(tint, look.trim, dressed, torn), m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, side: THREE.DoubleSide, emissive: 0xffe9c4, emissiveMap: t, emissiveIntensity: 0.1, alphaTest: torn ? 0.5 : 0 }); this.trash.push(t, m); return m; };
    return { plain: make(false), dressed: make(true) };
  }
  /** Show how much of her canvas is left (0..1). */
  tatter(left: number) {
    const torn = left > 0.8 ? 0 : left > 0.55 ? 1 : left > 0.28 ? 2 : 3; if (torn === this.torn) return;
    const was = this.canvas; this.torn = torn; this.canvas = this.cloths(torn);
    for (const r of this.rig) r.cloth.mesh.material = r.cloth.mesh.material === was.dressed ? this.canvas.dressed : this.canvas.plain;
    for (const m of [was.plain, was.dressed]) { m.map?.dispose(); m.dispose(); this.trash = this.trash.filter((t) => t !== m && t !== m.map); }
  }

  private sails() {
    const p = this.plan, { plain, dressed } = this.canvas, main = p.masts.reduce((a, m) => (m.top > a.top ? m : a));
    const scrap = (m: Mast): SailPlan => { const w = Math.max(...m.sails.filter((s) => s.kind !== 'jib').map((s) => s.w)); return { kind: 'square', order: 0, y: m.top * 0.39, w: w * 0.5, foot: w * 0.52, drop: m.top * 0.39 - m.deck - 1.9 }; };
    for (const [i, mast] of p.masts.entries()) for (const plan of [...mast.sails, scrap(mast)]) {
      const jury = !mast.sails.includes(plan), to = jury ? this.poles[i].spare : this.poles[i].g;
      const big = mast === main && plan === mast.sails[0], cloth = new Cloth(big ? dressed : plain, plan.kind === 'jib' ? 7 : 10, 8), r: Rigged = { plan, mast, i, jury, cloth, set: 0 };
      if (!jury) this.tops = Math.max(this.tops, plan.order + 1);
      if (plan.kind === 'square') { r.yard = new THREE.Group(); this.piece(r.yard, (b) => { const w = plan.w / 2 + 0.35, q = 0.035 + plan.w * 0.0085; for (const s of [1, -1]) { b.rod(q, q * 0.45, v3(), v3(s * w, 0, 0), SPAR, 8); b.rod(0.012, 0.012, v3(s * 0.3, -0.55, -0.12), v3(s * w * 0.9, -0.3, -0.05), DARK, 4); for (const k of [0.35, 0.65]) b.rod(0.01, 0.01, v3(s * w * k, 0, 0), v3(s * w * k, -0.45, -0.1), DARK, 4); } b.rod(q * 1.25, q * 1.25, v3(-0.2), v3(0.2), DARK, 8); }); to.add(r.yard); }
      if (plan.kind === 'gaff') {
        r.boom = new THREE.Group(); r.gaff = new THREE.Group();
        this.piece(r.boom, (b) => { const q = 0.04 + plan.w * 0.011; b.rod(q, q * 0.75, v3(0, 0, -mast.r), v3(0, 0, -plan.w - 0.25), SPAR, 9); b.rod(q * 1.3, q * 1.3, v3(0, 0, -mast.r), v3(0, 0, -mast.r - 0.22), DARK, 9); });
        this.piece(r.gaff, (b) => { const q = 0.035 + plan.foot * 0.011; b.rod(q, q * 0.6, v3(0, 0, -mast.r), v3(0, 0, -plan.foot - 0.2), SPAR, 9); });
        r.boom.position.set(0, plan.y, mast.z); to.add(r.boom, r.gaff);
      }
      to.add(cloth.mesh); this.rig.push(r);
    }
  }

  // ---- what turns and moves -----------------------------------------------------------------------------

  private fittings(look: ShipLook) {
    const p = this.plan, trim = col(look.trim), R = p.wheelR, [wx, wy, wz] = p.wheel;
    // The wheel on its post, square across the ship.
    this.piece(this.group, (b) => { b.box(0.3, R + 0.42, 0.22, v3(wx, wy + (R + 0.42) / 2, wz + 0.26), OAK); b.box(0.42, 0.09, 0.34, v3(wx, wy + 0.05, wz + 0.26), DARK); b.rod(0.05, 0.05, v3(wx, wy + R + 0.36, wz - 0.03), v3(wx, wy + R + 0.36, wz + 0.4), IRON, 7); });
    this.piece(this.wheel, (b) => {
      b.geo(new THREE.TorusGeometry(R, 0.045, 7, 28), new THREE.Matrix4(), OAK); b.geo(new THREE.TorusGeometry(R * 0.94, 0.02, 5, 28), new THREE.Matrix4().setPosition(0, 0, -0.035), GOLD); b.rod(0.1, 0.1, v3(0, 0, -0.07), v3(0, 0, 0.07), DARK, 10);
      for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); b.rod(0.024, 0.02, v3(c * 0.06, s * 0.06), v3(c * R, s * R), OAK, 6); b.rod(0.018, 0.03, v3(c * R, s * R), v3(c * (R + 0.2), s * (R + 0.2)), k ? OAK : GOLD, 6); }
    });
    this.wheel.position.set(wx, wy + R + 0.36, wz - 0.06);
    // The rudder.
    const post = skinAt(p, 0, 0.5, 1), foot = -p.draught * 0.95, h = post.y + 0.9 - foot;
    this.piece(this.rudder, (b) => { b.box(0.07 + p.L * 0.004, h, p.L * 0.055, v3(0, foot + h / 2, -p.L * 0.028), OAK.clone().multiplyScalar(0.8)); for (const k of [0.25, 0.6]) b.box(0.1 + p.L * 0.005, 0.09, p.L * 0.06, v3(0, foot + h * k, -p.L * 0.026), IRON); });
    this.rudder.position.set(0, 0, skinAt(p, 0, 0.2, 1).z - 0.12);
    if (p.capstan) {
      this.piece(this.capstan, (b) => { b.rod(0.34, 0.24, v3(0, 0, 0), v3(0, 0.62, 0), OAK, 12); b.rod(0.36, 0.36, v3(0, 0.62, 0), v3(0, 0.88, 0), DARK, 12); b.rod(0.12, 0.05, v3(0, 0.88, 0), v3(0, 0.94, 0), GOLD, 8); for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; b.rod(0.035, 0.03, v3(Math.cos(a) * 0.3, 0.76, Math.sin(a) * 0.3), v3(Math.cos(a) * 1.35, 0.8, Math.sin(a) * 1.35), SPAR, 6); } });
      this.capstan.position.set(...p.capstan);
    }
    // The pump: a barrel, and a brake two can work.
    this.piece(this.group, (b) => { const [x, y, z] = p.pump; b.rod(0.12, 0.12, v3(x, y, z), v3(x, y + 0.85, z), OAK, 9); b.rod(0.05, 0.05, v3(x, y + 0.6, z), v3(x + 0.28, y + 0.55, z), DARK, 6); for (const q of [0.2, 0.7]) b.rod(0.13, 0.13, v3(x, y + q, z), v3(x, y + q + 0.05, z), IRON, 9); });
    this.piece(this.pumpArm, (b) => { b.rod(0.03, 0.03, v3(0, 0, -0.75), v3(0, 0, 0.75), IRON, 6); for (const s of [1, -1]) b.rod(0.025, 0.025, v3(-0.24, 0, s * 0.75), v3(0.24, 0, s * 0.75), OAK, 6); });
    this.pumpArm.position.set(p.pump[0], p.pump[1] + 0.92, p.pump[2]);
    // Anchor, hung at the cathead; the gangplank.
    this.piece(this.anchor, (b) => { const k = 0.55 + p.L * 0.03; b.rod(0.04 * k, 0.05 * k, v3(0, 0, 0), v3(0, -1.3 * k, 0), IRON, 7); b.rod(0.05 * k, 0.05 * k, v3(0, -0.1 * k, -0.5 * k), v3(0, -0.1 * k, 0.5 * k), OAK, 6); for (const s of [1, -1]) { b.rod(0.055 * k, 0.04 * k, v3(0, -1.3 * k, 0), v3(s * 0.45 * k, -1.02 * k, 0), IRON, 6); b.box(0.16 * k, 0.03, 0.2 * k, v3(s * 0.45 * k, -1.0 * k, 0), IRON, new THREE.Euler(0, 0, s * 0.7)); } b.geo(new THREE.TorusGeometry(0.1 * k, 0.02 * k, 5, 12), new THREE.Matrix4().setPosition(0, 0.1 * k, 0), IRON); });
    this.piece(this.plank, (b) => { b.box(0.86, 0.06, 1, v3(0, 0, 0.5), DECK); for (let k = 1; k < 9; k++) b.box(0.8, 0.03, 0.012, v3(0, 0.045, k / 9), OAK); });
    this.plank.visible = false;
    for (const s of [1, -1]) {
      // A gate in the rail, painted, so you can see where the way ashore is.
      const y = deckAt(p, 0, p.gate, p.decks[0].y), x = s * halfAt(p, p.gate, y + 0.4), g = gunwale(p, stationAt(p, p.gate));
      this.piece(this.group, (b) => { for (const o of [-0.55, 0.55]) b.box(0.13, g - y + 0.12, 0.09, v3(x - s * 0.05, y + (g - y) / 2 + 0.04, p.gate + o), trim); });
      const gate = new THREE.Group(); this.piece(gate, (b) => { for (const f of [0.35, 0.75]) b.box(0.05, 0.12, 1.02, v3(x - s * 0.09, y + (g - y) * f, p.gate), trim); });
      this.gates.push(gate); this.group.add(gate);
    }
    // Fenders come out with the lines.
    this.piece(this.fenders, (b) => { for (const s of [1, -1]) for (const t of [0.3, 0.44, 0.58, 0.7]) { const q = skinAt(p, t, 0.9, s, 0.16), r = 0.08 + p.L * 0.004; b.rod(r, r, v3(q.x, 0.25, q.z), v3(q.x, Math.min(q.y, 1.5), q.z), col(0xa98d60), 8); b.rod(0.014, 0.014, v3(q.x, Math.min(q.y, 1.5), q.z), skinAt(p, t, 1, s), col(0xcbb084), 4); } });
    this.fenders.visible = false;
    this.group.add(this.wheel, this.rudder, this.capstan, this.pumpArm, this.plank, this.fenders);
  }
  private fenders = new THREE.Group();

  /** Carriage guns run out along the waist (or swivels on the rail). */
  arm(n: number, spot: (side: -1 | 1, k: number) => V) {
    for (const { g } of this.guns) { g.removeFromParent(); g.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); }
    this.guns = [];
    const swivel = this.plan.guns.swivel, k = swivel ? 0.5 : 0.75 + this.plan.L * 0.008;
    for (const s of [-1, 1] as const) for (let i = 0; i < n; i++) {
      const g = new THREE.Group(), body = new THREE.Group(), q = spot(s, i), out = -s; g.add(body);
      const barrel = this.piece(body, (b) => {
        b.rod(0.17 * k, 0.12 * k, v3(-out * 0.75 * k), v3(out * 0.95 * k), IRON, 12); b.rod(0.145 * k, 0.145 * k, v3(out * 0.88 * k), v3(out * 0.98 * k), IRON, 12); b.geo(new THREE.SphereGeometry(0.1 * k, 8, 6), new THREE.Matrix4().setPosition(-out * 0.86 * k, 0, 0), IRON); for (const x of [-0.3, 0.2]) b.rod(0.175 * k, 0.17 * k, v3(out * x * k), v3(out * (x + 0.07) * k), IRON, 12);
      });
      this.piece(body, (b) => {
        if (swivel) b.rod(0.03, 0.04, v3(0, -0.42), v3(0, -0.05), IRON, 6);
        else { for (const z of [-0.2, 0.2]) { b.box(1.15 * k, 0.22 * k, 0.08, v3(-out * 0.12 * k, -0.16 * k, z * k), OAK); for (const x of [-0.5, 0.3]) b.rod(0.13 * k, 0.13 * k, v3(out * x * k, -0.36 * k, z * k - 0.04), v3(out * x * k, -0.36 * k, z * k + Math.sign(z) * 0.12), DARK, 10); } b.box(1, 0.06, 0.34 * k, v3(-out * 0.12 * k, -0.26 * k, 0), OAK); }
      });
      g.position.copy(q); this.group.add(g); this.guns.push({ g, body, barrel, out, wait: 0, since: 9, train: 0, pitch: 0 });
      if (!swivel) this.piece(g, (b) => { const w = v3(this.sideAt(q.z, q.y) * out - q.x, 0, 0); b.box(0.1, 0.62, 0.74, w, col(0x1b130e)); b.box(0.52, 0.05, 0.78, w.clone().add(v3(out * 0.28, 0.4)), col(0x9c2f22), new THREE.Euler(0, 0, out * 0.25)); });
    }
  }
  private sideAt(z: number, y: number) { return halfAt(this.plan, z, y) + 0.17; }
  private gun(side: -1 | 1, k: number): Gun | undefined { return this.guns[(side > 0 ? this.guns.length / 2 : 0) + k]; }
  /** A gun thrown back by its own shot; it stays run in until it's loaded, `wait` seconds on. */
  recoil(side: -1 | 1, k: number, wait: number) { const g = this.gun(side, k); if (g) { g.since = 0; g.wait = wait; } }
  /** Point a gun: trained toward the bow (rad), and its muzzle up. */
  lay(side: -1 | 1, k: number, train: number, pitch: number) { const g = this.gun(side, k); if (g) { g.train = train; g.pitch = pitch; } }

  /** A hand on the rim of the wheel: which side, in the ship's frame. */
  grip(side: number, out: V) {
    const R = this.plan.wheelR, step = Math.PI / 4, base = side > 0 ? 0.5 : Math.PI - 0.5, a = base + ((((this.wheel.rotation.z % step) + step * 1.5) % step) - step / 2);
    return out.set(Math.cos(a) * R, Math.sin(a) * R, -0.03).add(this.wheel.position);
  }
  /** A capstan bar's end. */
  bar(k: number, out: V) { const a = -this.spin + (k / 6) * Math.PI * 2; return out.set(Math.cos(a) * 1.18, 0.8, Math.sin(a) * 1.18).add(this.capstan.position); }
  get barAngle() { return this.spin; }
  brake(end: number, out: V) { return out.set(0, 0, end * 0.75).applyEuler(this.pumpArm.rotation).add(this.pumpArm.position); }
  /** How each sail stands, 0 furled .. 1 set, for the hands sent aloft. */
  aloft(): { mast: Mast; y: number; half: number; yaw: number; busy: boolean }[] { return this.rig.filter((r) => r.yard).map((r) => ({ mast: r.mast, y: r.yard!.position.y, half: r.plan.w / 2, yaw: r.yard!.rotation.y, busy: r.set > 0.02 && r.set < 0.98 })); }

  // ---- every frame ---------------------------------------------------------------------------------------

  /** Mooring lines, and the gangplank when she lies alongside. */
  ropes(flying: { ends: V[]; side: number; toss: number } | null, h: Hull) {
    const p = this.plan, n = flying ? flying.ends.length : h.lines.length;
    while (this.moor.length < n) { const r = new Rope(0.022 + p.L * 0.0011, this.ropeMat, 12); this.group.add(r.mesh); this.moor.push(r); }
    const back = Q2.copy(h.quat).invert(), local = (w: V, out: V) => out.copy(w).sub(h.pos).applyQuaternion(back);
    this.moor.forEach((r, i) => {
      r.mesh.visible = i < n; if (i >= n) return;
      const from = flying ? this.bitt(i, flying.side, A) : A.copy(h.lines[i].from), to = local(flying ? flying.ends[i] : h.lines[i].to, B);
      if (flying) { const t = flying.toss, end = C1.copy(to); to.lerpVectors(from, end, t); to.y += Math.sin(t * Math.PI) * 2; r.lay(from, to, 0.4 * Math.sin(t * Math.PI)); }
      else r.lay(from, to, Math.max(0.05, 0.3 - h.lines[i].tension * 0.4));
    });
  }
  bitt(i: number, side: number, out = v3()) { const p = this.plan, z = i ? -p.L * 0.36 : p.L * 0.34, y = deckAt(p, 0, z); return out.set(side * (halfAt(p, z, y) - 0.05), Math.max(y + 0.35, gunwale(p, stationAt(p, z)) - 0.2), z); }

  update(dt: number, h: Hull, helm: { tiller: number; reef: boolean; anchor: boolean }, wind: { x: number; z: number }, moored: boolean, work: { pumping: number; winding: number; aweigh: number }) {
    this.t += dt; const p = this.plan, near = this.near;
    this.fenders.visible = moored;
    // The wheel spins through a turn and a bit; the rudder follows.
    const w = this.wheel.rotation; w.z += (helm.tiller * 2.6 - w.z) * Math.min(1, dt * 4);
    this.rudder.rotation.y += (helm.tiller * 0.55 - this.rudder.rotation.y) * Math.min(1, dt * 4);
    this.spin += dt * work.winding * 0.85; this.capstan.rotation.y = this.spin;
    this.pumping += dt * 5 * work.pumping; this.pumpArm.rotation.x = Math.sin(this.pumping) * 0.42 * Math.min(1, work.pumping);
    for (const g of this.guns) {
      // Back in a tenth of a second, sponged and loaded inboard, then run out again.
      g.since += dt; g.wait = Math.max(0, g.wait - dt);
      const back = p.guns.swivel ? 0.12 * Math.max(0, 1 - g.since * 2) : 0.62, run = g.since < 0.12 ? ease(g.since / 0.12) : p.guns.swivel ? Math.max(0, 1 - g.since * 2) : 1 - ease(clamp01(1 - (g.wait - 0.2) / 0.9)), turn = Math.min(1, dt * 7), k = g.wait > 1.2 ? 0 : 1;
      g.body.position.x = -g.out * back * (g.since < 0.12 || g.wait > 0.2 || p.guns.swivel ? run : 0);
      g.body.rotation.y += (-g.out * g.train * k - g.body.rotation.y) * turn; g.barrel.rotation.z += (g.out * g.pitch * k - g.barrel.rotation.z) * turn;
    }
    this.battered(dt, h);
    // The anchor: catted at the bow, or down on its cable.
    const cat = skinAt(p, 0.86, 0.96, -1, 0.35), down = 1 - work.aweigh, out = moored ? 0 : down; this.anchor.position.copy(cat).y -= 0.2 + out * (cat.y + 4);
    this.anchor.visible = out < 0.9; this.cable.mesh.visible = out > 0.02;
    if (this.cable.mesh.visible) { const f = A.copy(cat).setY(cat.y - 0.3), to = helm.anchor && h.holding ? B.copy(h.hold).sub(h.pos).applyQuaternion(Q2.copy(h.quat).invert()) : B.copy(f); to.y = cat.y - 0.6 - out * (cat.y + 3.4); to.x = mix(f.x, to.x, 0.3); to.z = Math.max(f.z, mix(f.z, to.z, 0.3)); this.cable.lay(f, to, 0.1); }
    if (near) this.trim(dt, h, helm.reef);
    // The pennant streams down the wind she feels.
    const rel = B.set(wind.x - h.vel.x, 0, wind.z - h.vel.z).applyQuaternion(Q2.copy(h.quat).invert()), air = Math.hypot(rel.x, rel.z);
    let d = Math.atan2(rel.x, rel.z) - this.flagYaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.flagYaw += d * Math.min(1, dt * 4); this.flagLift += (Math.min(1, air / 5) - this.flagLift) * Math.min(1, dt * 2);
    const fx = Math.sin(this.flagYaw), fz = Math.cos(this.flagYaw), long = 0.9 + p.L * 0.13;
    for (let i = 0; i <= 12; i++) { const u = i / 12, wave = Math.sin(this.t * (5 + air * 0.6) - u * 8) * 0.06 * long * u, r = u * long * mix(0.25, 1, this.flagLift), y = this.flagAt.y - u * long * 0.7 * (1 - this.flagLift), q = long * 0.085 * (1 - u * 0.9); this.flag.setXYZ(i * 2, fx * r + fz * wave, y + q, this.flagAt.z + fz * r - fx * wave); this.flag.setXYZ(i * 2 + 1, fx * r + fz * wave, y - q, this.flagAt.z + fz * r - fx * wave); }
    this.flag.needsUpdate = true; this.pennant.geometry.computeVertexNormals();
    // The way ashore.
    const a = this.ashore; this.plank.visible = !!a; this.gates.forEach((g, i) => (g.visible = !(a && (i ? -1 : 1) === a.side)));
    if (a) { const from = this.sill(a.side, A), l = B.subVectors(a.to, from), len = l.length(); this.plank.position.copy(from); this.plank.scale.set(1, 1, len); this.plank.quaternion.setFromRotationMatrix(M.lookAt(a.to, from, UP)); }
  }
  /** The top of the way ashore: just inside the gate. */
  sill(side: number, out = v3()) { const p = this.plan, y = p.decks[0].y; return out.set(side * (halfAt(p, p.gate, y) - 0.35), y + 0.05, p.gate); }
  /** close enough that anyone can see the canvas move */
  near = true;

  /** Brace the yards, swing the booms, set and furl, and shape every sail to the wind. */
  private trim(dt: number, h: Hull, reef: boolean) {
    const run = this.running, boom = h.boom, side = Math.sign(boom) || 1, open = Math.abs(boom), p = this.plan, t = this.t;
    const strength = Math.min(1, 0.4 + h.airSpeed / 16), flog = (1 - Math.min(1, h.fill / Math.max(0.05, h.hoist))) * Math.min(1, h.airSpeed / 7);
    // A square yard lies along the same line the boom would, lee arm aft.
    const brace = side * (Math.PI / 2 - open);
    run.start();
    this.heave = (this.heave + dt * 0.8) % 1;
    const hung = this.hung;
    for (const r of this.rig) {
      const { plan: s, mast: m, cloth } = r, state = this.wounds?.masts[r.i].state ?? 'up';
      // (Over the side it hangs as it fell; a jury mast has its own scrap of sail.)
      if (!r.jury) cloth.mesh.visible = state !== 'over' || s.kind !== 'jib';
      if (r.jury ? state !== 'jury' : state !== 'up' && state !== 'falling') continue;
      const rope = state === 'falling' ? LOOSE : run; hung[r.i] = state === 'falling';
      const want = clamp01(h.hoist * (r.jury ? 1.4 : this.tops) - s.order) * (reef && s.kind === 'square' && s.order > 1 ? 0 : 1), short = reef ? 0.72 : 1;
      r.set += Math.max(-dt * 0.5, Math.min(dt * 0.5, want - r.set));
      const k = ease(clamp01(r.set)), loose = (1 - k) * 0.9, fl = flog * k;
      if (s.kind === 'square') {
        const y = s.order === 1 || p.L < 15 || r.jury ? s.y : mix(s.y - s.drop * 0.42, s.y, k), yard = r.yard!, z = this.stay(m, y).z + m.r + 0.22;
        yard.position.set(0, y, z); yard.rotation.set(0, brace, -h.heel * 0.04);
        const c = Math.cos(brace), n = Math.sin(brace), drop = s.drop * mix(0.07, short, k), hw = s.w * 0.47, fw = mix(hw * 0.96, s.foot * 0.49, k), set = (x: number, yy: number, f: number, o: V) => o.set(x * c + f * n, yy, z - x * n + f * c);
        cloth.hang(set(-fw, y - drop, 0.2 * k, P0), set(fw, y - drop, 0.2 * k, P1), set(hw, y - 0.08, 0.06, P2), set(-hw, y - 0.08, 0.06, P3), N.set(n, 0.06, c), (0.05 + s.drop * 0.24 * strength * (h.fill / Math.max(0.1, h.hoist)) * k) * (fl > 0.7 ? 0.35 : 1), t + s.y, fl, loose * 0.5, s.drop * 0.1 * k);
        for (const e of [1, -1]) {
          // Braces aft to the rail (or the next mast), sheets down to the yard or deck below, lifts to the cap.
          const arm = set(e * s.w * 0.5, y, 0, A), aft = m === p.masts[p.masts.length - 1] ? 1 : -1; rope.add(arm, B.set(e * halfAt(p, m.z + aft * -p.L * 0.22, 9) * 0.9, gunwale(p, stationAt(p, m.z - p.L * 0.2)), m.z - p.L * 0.2), 0.014);
          rope.add(arm, this.stay(m, y + s.w * 0.24), 0.012);
          if (k > 0.2 && s.order === 1) rope.add(e > 0 ? P1 : P0, B.set(e * halfAt(p, m.z - 1, 9), gunwale(p, stationAt(p, m.z)), m.z - 1 + (e * side > 0 ? -1.5 : 1.5)), 0.016);
        }
      } else if (s.kind === 'gaff') {
        const yaw = -boom, sag = 0.12 * h.fill * h.lee, peakUp = mix(0.12, 0.72, k), throat = mix(s.y + 0.55, s.y + s.drop * short, k), cb = Math.cos(yaw), sb = Math.sin(yaw), gy = yaw - sag, cg = Math.cos(gy), sg = Math.sin(gy), z = m.z;
        r.boom!.rotation.set(0, yaw, 0); r.gaff!.position.set(0, throat, z - (throat / m.top) * m.top * 0.012); r.gaff!.rotation.set(peakUp, gy, 0, 'YXZ');
        const gl = s.foot * Math.cos(peakUp), gh = s.foot * Math.sin(peakUp);
        cloth.hang(P0.set(-sb * m.r * 1.3, s.y + 0.14, z - cb * m.r * 1.3), P1.set(-sb * s.w, s.y + 0.14, z - cb * s.w), P2.set(-sg * gl, throat + gh - 0.05, r.gaff!.position.z - cg * gl), P3.set(-sg * m.r * 1.3, throat - 0.05, r.gaff!.position.z - cg * m.r * 1.3), N.set(cb * h.lee, 0, -sb * h.lee), (0.04 + s.w * 0.15 * strength * (h.fill / Math.max(0.1, h.hoist))) * k, t, fl * 0.8, loose);
        const tip = A.set(-sb * (s.w - 0.3), s.y - 0.05, z - cb * (s.w - 0.3)), zs = Math.max(-p.L * 0.46, z - s.w * 0.82), horse = B.set(Math.max(-1, Math.min(1, tip.x * 0.4)), gunwale(p, stationAt(p, zs)) + 0.05, zs); if (p.L < 15) horse.y = deckAt(p, 0, zs) + 0.1; else horse.set(tip.x * 0.3, deckAt(p, 0, zs) + 0.1, zs); rope.add(tip, horse, 0.02); rope.add(tip, horse.clone().add(v3(0.12)), 0.02);
        const peak = C1.copy(P2); rope.add(peak, this.stay(m, Math.min(m.top - 0.3, throat + gh + 1.6)), 0.014); rope.add(tip, this.stay(m, m.top * 0.93), 0.012);
      } else {
        // On its stay, clew sheeted to the lee side.
        const root = p.masts[0], head = this.stay(m, s.y), tackT = clamp01((s.w - p.sprit.from[2]) / (p.sprit.to[2] - p.sprit.from[2])), tack = P0.copy(at(p.sprit.from)).lerp(at(p.sprit.to), tackT).setY(mix(p.sprit.from[1], p.sprit.to[1], tackT) + 0.25), up = P3.copy(tack).lerp(head, mix(0.1, 0.97, k));
        const zc = root.z + s.foot, lee = h.lee * (0.25 + open * 0.55), clew = P1.set(lee * p.B * 0.36 * k, mix(tack.y + 0.2, deckAt(p, 0, zc) + s.drop, k), mix(tack.z - 0.9, zc, k));
        cloth.hang(tack, clew, P2.copy(up).add(v3(0, 0, -0.08)), up, N.set(h.lee, 0, 0.3), (0.05 + (s.w - s.foot) * 0.12 * strength * (h.fill / Math.max(0.1, h.hoist))) * k, t + s.y, fl, loose * 0.45);
        if (k > 0.1) rope.add(clew, A.set(h.lee * halfAt(p, zc - 1.6, 9) * 0.92, gunwale(p, stationAt(p, zc - 1.6)), zc - 1.6), 0.018); rope.add(tack, head, 0.016);
      }
      cloth.mesh.visible = r.set > 0.001 || s.kind !== 'jib';
    }
    // The falls of the halyards, down to the pins (they jump as they're hauled on).
    for (const [x, y, z] of p.pins) { const m = p.masts.reduce((a, q) => (Math.abs(q.z - z) < Math.abs(a.z - z) ? q : a)); if ((this.wounds?.masts[p.masts.indexOf(m)].state ?? 'up') === 'up') run.add(A.set(x, y + 0.85, z), this.stay(m, m.hounds - 0.4).add(v3(Math.sign(x) * m.r)), 0.016); }
    run.end();
  }

  private hung: boolean[] = [];

  // ---- shot about -------------------------------------------------------------------------------------------

  /** Masts as they stand, lean, lie over the side or drift astern; and the holes in her. */
  private battered(dt: number, h: Hull) {
    const w = this.wounds; if (!w) return;
    this.poles.forEach((q, i) => {
      const m = w.masts[i], g = q.g; q.spare.visible = m.state === 'jury';
      if (q.link) q.link.visible = m.state === 'up' && w.masts[i - 1].state === 'up';
      if (m.state === 'gone' || m.state === 'jury') {
        // Cut loose: it lies in the sea where she left it, and goes down by and by.
        if (g.parent === this.group) { const sea = this.group.parent?.parent; if (sea && q.adrift >= 0 && this.lying[i]) { sea.attach(g); q.adrift = 1e-3; q.off.set(m.side, 0, 0).applyQuaternion(this.group.getWorldQuaternion(Q)).setY(0).normalize(); } else g.visible = false; }
        if (q.adrift > 0) { q.adrift += dt; const k = Math.exp(-q.adrift / 1.6); g.position.addScaledVector(q.off, (3 * k * Math.min(1, q.adrift * 2) + 0.12) * dt); g.position.y += (Math.sin(this.t * 0.9) * 0.08 - (q.adrift > 14 ? 0.35 : k)) * dt; if (q.adrift > 30) { g.visible = false; q.adrift = 0; } }
        this.lying[i] = false; return;
      }
      if (g.parent !== this.group || !g.visible) { this.group.add(g); g.scale.setScalar(1); g.visible = true; }
      q.adrift = 0; this.lying[i] = m.state === 'over';
      // Turned about where it broke: over the side, and a little aft.
      const f = m.fall, a = f <= 0 ? 0 : restAngle(this.plan, q.m) * (f < 1 ? f * f * (0.3 + 0.7 * f) : 1 + Math.sin(this.t * 1.1) * 0.012);
      A.set(0, q.snap, q.m.z); g.quaternion.setFromAxisAngle(AXIS.set(-0.16, 0, -m.side).normalize(), a);
      g.position.copy(A).sub(B.copy(A).applyQuaternion(g.quaternion));
    });
    if (w.version === this.seen) return;
    this.seen = w.version; let n = 0, k = 0; const p = this.plan;
    for (const o of w.holes) {
      const t = stationAt(p, o.z), low = keelAt(p, t), frac = clamp01((o.y - low) / (gunwale(p, t) - low)), at = skinAt(p, t, frac, o.side, 0.02 + p.L * 0.0007);
      const along = skinAt(p, Math.min(1, t + 0.02), frac, o.side).sub(skinAt(p, Math.max(0, t - 0.02), frac, o.side)).normalize(), up = skinAt(p, t, Math.min(1, frac + 0.04), o.side).sub(skinAt(p, t, Math.max(0, frac - 0.04), o.side)).normalize();
      const out = N.crossVectors(up, along).multiplyScalar(o.side); up.crossVectors(out, along).multiplyScalar(o.side); if (up.y < 0) up.negate();
      M.makeBasis(D.crossVectors(up, out), up, out); Q.setFromRotationMatrix(M); const r = Wounds.radius(o) * 1.25;
      M.compose(at, Q, S.set(r, r, 1)); this.gashes.setMatrixAt(n++, M);
      if (o.patched) { M.compose(at, Q, S.set(r, r, 1)); this.planks.setMatrixAt(k++, M); }
    }
    this.gashes.count = n; this.planks.count = k; this.gashes.instanceMatrix.needsUpdate = this.planks.instanceMatrix.needsUpdate = true;
  }
  private lying: boolean[] = [];

  dispose() {
    for (const q of this.poles) if (q.g.parent !== this.group) this.group.add(q.g);
    this.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); (o as THREE.InstancedMesh).isInstancedMesh && (o as THREE.InstancedMesh).dispose(); });
    for (const d of this.trash) d.dispose();
  }
}
/** A hole knocked through planking, in the plane z = 0 and a radius of 1: black within, raw splinters round it, and the same on the inside of the bulwark. */
function gash() {
  const b = new Build(), n = 11, dark = col(0x070504), raw = [col(0xe8c48c), col(0xb98a55), col(0x7a5330)], r = (i: number) => 0.62 + 0.3 * Math.abs(Math.sin(i * 2.7)) + 0.1 * Math.sin(i * 5.1);
  const p = (i: number, q: number, z: number) => { const a = (i / n) * Math.PI * 2; return v3(Math.cos(a) * q * 1.12, Math.sin(a) * q * 0.86, z); };
  for (const z of [0, -0.2]) for (let i = 0; i < n; i++) {
    const c = v3(0, 0, z); b.quad(c, p(i, r(i), z), p(i + 1, r((i + 1) % n), z), c, dark);
    // Splinters: torn planks standing out (or in) along the grain.
    const s = z ? -1 : 1, q = r(i), long = 0.32 + 0.3 * Math.abs(Math.sin(i * 1.9)), tip = p(i + 0.5, q * (0.55 + 0.2 * Math.sin(i * 3)), z + s * 0.1 * (1 + (i % 3))), w = p(i + 0.5, q + long * 0.5, z + s * 0.012);
    b.quad(p(i + 0.08, q * 1.02, z + s * 0.01), p(i + 0.92, r((i + 1) % n) * 1.02, z + s * 0.01), tip, tip, raw[i % 3]);
    b.quad(p(i + 0.2, q * 0.98, z + s * 0.008), p(i + 0.8, q * 0.98, z + s * 0.008), w, w, raw[(i + 1) % 3], [0, 0, 0.3, 0.1], 0.8);
  }
  return b.done();
}
/** Three odd planks and a cross-piece nailed over it. */
function planking() {
  const b = new Build(), wood = [col(0xe0b878), col(0xc99b60), col(0xd6ab6c)];
  for (const s of [1, -1]) { const z = s > 0 ? 0.045 : -0.245; [0.52, 0, -0.52].forEach((y, i) => b.box(2.7 - i * 0.25, 0.48, 0.05, v3(i * 0.08 - 0.06, y, z), wood[i], new THREE.Euler(0, 0, [0.07, -0.05, 0.1][i]))); b.box(0.3, 1.9, 0.045, v3(-0.75, 0, z + s * 0.045), wood[1], new THREE.Euler(0, 0, 0.06)); for (const x of [-1, 1.05]) for (const y of [0.5, 0, -0.5]) b.box(0.05, 0.05, 0.02, v3(x, y, z + s * 0.035), IRON); }
  return b.done();
}
const LOOSE = { add(_a: V, _b: V, _r?: number) { /* parted */ } }, AXIS = v3();
const UP = v3(0, 1, 0), D = v3(), E = v3(), S = v3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), A = v3(), B = v3(), C1 = v3(), N = v3(), P0 = v3(), P1 = v3(), P2 = v3(), P3 = v3();
