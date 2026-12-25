import * as THREE from 'three';

// What the boats are made of (docs/design/sailing.md §4, §7): planks, spars and
// boxes gathered into one mesh, wood grain, and sailcloth, all drawn in code.

type V = THREE.Vector3;
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export class Build {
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
export function woodGrain() {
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

/** Sailcloth: six sewn cloths, a band in the boat's colour and a star (or plain), reef points. */
export function canvasCloth(sail: number, band: number, dressed = true, torn = 0) {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d')!, hex = (n: number) => '#' + new THREE.Color(n).getHexString();
  g.fillStyle = hex(sail); g.fillRect(0, 0, 512, 512);
  let s = 11; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '120,92,58' : '255,252,240'},${r() * 0.045})`; const w = 10 + r() * 90; g.fillRect(r() * 512, r() * 512, w, 2 + r() * 20); }
  // The band, a third of the way up; a stitched star of Aurelle above it.
  if (dressed) {
  g.globalAlpha = 0.88; g.fillStyle = hex(band); g.fillRect(0, 316, 512, 40); g.fillRect(0, 366, 512, 9);
  g.beginPath();
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2 - Math.PI / 2, q = i % 2 ? 15 : i % 4 ? 38 : 60; g.lineTo(268 + Math.cos(a) * q, 206 + Math.sin(a) * q); }
  g.closePath(); g.fill(); g.globalAlpha = 1;
  }
  for (let i = 1; i < 6; i++) {
    const x = (i / 6) * 512; g.strokeStyle = 'rgba(94,72,48,.42)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke();
    g.strokeStyle = 'rgba(255,250,235,.5)'; g.lineWidth = 1; g.setLineDash([5, 4]); g.beginPath(); g.moveTo(x + 4, 0); g.lineTo(x + 4, 512); g.stroke(); g.setLineDash([]);
  }
  g.strokeStyle = 'rgba(96,74,50,.55)'; g.lineWidth = 9; g.strokeRect(0, 0, 512, 512);
  for (let i = 0; i < 9; i++) { g.strokeStyle = 'rgba(120,92,60,.85)'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(40 + i * 54, 404); g.lineTo(37 + i * 54, 432); g.stroke(); }
  // Shot holes, each with a scorched edge and a rip running down the weave from it.
  for (let i = 0; i < [0, 5, 11, 20][torn]; i++) {
    const x = 40 + r() * 432, y = 40 + r() * 432, q = 7 + r() * (8 + torn * 7), rip = r() < 0.35 + torn * 0.15 ? 30 + r() * 60 * torn : 0;
    const shape = (k: number) => { g.beginPath(); for (let j = 0; j < 9; j++) { const a = (j / 9) * Math.PI * 2, d = (q + k) * (0.7 + 0.5 * Math.abs(Math.sin(j * 2.3 + i))); g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); } g.closePath(); g.fill(); if (rip) { g.beginPath(); g.moveTo(x - q * 0.6 - k, y); g.lineTo(x + (i % 5) * 3 - 6, y + rip + k * 2); g.lineTo(x + q * 0.6 + k, y); g.fill(); } };
    g.fillStyle = 'rgba(70,50,34,.7)'; shape(4); g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; shape(0); g.globalCompositeOperation = 'source-over';
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
