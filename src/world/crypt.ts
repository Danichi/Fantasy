import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { finish } from './glen/masonry';
import { HOLLOW } from './glen/glenlands';
import { StaticBatch } from './cityKit';
import { CRYPT } from './terrain';
import { GRASS_MASKS } from './groundWindow';
import { physics } from '../physics/physics';
import { fbm, mulberry32 } from '../core/math';
import { worldUV, type WorldMats } from './buildings';
import type { FX } from '../fx/particles';

// The Kings' Hollow. The old kings of the vale cut their tomb into the foot of
// the Scar at the end of a ravine: a temple front in the living rock with the
// Sunwheel over it, a colonnade on a terrace, a stair between two stone kings.
// One king has fallen, half the colonnade with him, and a hollow oak has its
// roots down the other half. Grukk's band has since hung the place with hides
// and red cloth and barred the door behind him.
//
// Local frame: x across, +z out towards the vale, y up from the court floor.
// The ground itself (court, terrace, ramp, cliffs) is glen/glenlands.ts HOLLOW.

const { PI, sin, cos, abs, max, min, hypot } = Math;
const V = THREE.Vector3;
/** Terrace height above the court. */
const T = HOLLOW.terrace - HOLLOW.floor;
/** The face of the rock-cut front. */
const FRONT = -7;
const DOOR_W = 4.2, DOOR_H = 6.6;
const WHEEL = { y: 22, r: 4.3 };

/** Red cloth with the band's mark daubed on it: two tusks under a slashed eye. */
function warCloth(bare = false) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 640;
  const g = c.getContext('2d')!, r = mulberry32(88);
  if (!bare) {
    g.fillStyle = '#6d1a12';
    g.fillRect(0, 0, 256, 640);
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = `rgba(${20 + r() * 60},${r() * 14},${r() * 8},${0.05 + r() * 0.12})`;
      g.fillRect(r() * 256, r() * 640, 1 + r() * 3, 10 + r() * 60);
    }
  }
  g.strokeStyle = g.fillStyle = bare ? 'rgba(112,22,12,.86)' : '#17100c';
  g.lineCap = 'round';
  const stroke = (pts: number[][], w: number) => {
    for (let k = 0; k < 7; k++) {
      g.lineWidth = w * (0.35 + r() * 0.5);
      g.beginPath();
      for (const [x, y] of pts) g.lineTo(x + (r() - 0.5) * w * 0.7, y + (r() - 0.5) * w * 0.5);
      g.stroke();
    }
  };
  for (const s of [-1, 1]) {
    stroke([[128 + s * 28, 330], [128 + s * 78, 300], [128 + s * 88, 232], [128 + s * 70, 176]], 26);
    stroke([[128 + s * 86, 120], [128 + s * 30, 150]], 17);
  }
  stroke([[70, 352], [128, 370], [186, 352]], 22);
  stroke([[176, 82], [84, 206]], 12);
  for (let i = 0; i < 16; i++) {
    const x = 40 + r() * 176, y = 340 + r() * 60;
    g.fillRect(x, y, 2 + r() * 4, 20 + r() * 130);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** A sag of cloth, torn along the foot. */
function drape(w: number, h: number, seed: number) {
  const g = new THREE.PlaneGeometry(w, h, 7, 14), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), t = 0.5 - y / h, tear = t > 0.93 ? h * 0.09 * abs(sin(x * 9 + seed)) : 0;
    p.setXYZ(i, x * (1 - 0.13 * t), y + tear, 0.16 * sin(x * 4.6 + seed) * (0.25 + t) + 0.2 * sin(t * 5 + seed) * t);
  }
  g.computeVertexNormals();
  return g;
}

/** A standing king, 8.4 m from hem to crown, hands folded on a grounded sword. */
function king(upTo = 9, from = 0) {
  const out: THREE.BufferGeometry[] = [];
  const put = (g: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    if (y < from || y > upTo) return;
    out.push(g.applyMatrix4(new THREE.Matrix4().compose(new V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new V(1, 1, 1))));
  };
  // Robe and mantle: one closed skin with folds that die out at the chest.
  const rings: [y: number, rx: number, rz: number, fold: number][] = [
    [0, 1.52, 1.2, 0.13], [0.5, 1.4, 1.12, 0.14], [1.6, 1.24, 1.0, 0.13], [2.8, 1.12, 0.92, 0.1], [3.9, 1.04, 0.85, 0.06],
    [4.5, 1.08, 0.86, 0.03], [5.3, 1.3, 0.92, 0.02], [5.95, 1.52, 0.9, 0], [6.35, 1.4, 0.78, 0], [6.6, 0.86, 0.6, 0], [6.8, 0.44, 0.44, 0],
  ];
  const n = 40, pos: number[] = [], idx: number[] = [];
  const used = rings.filter(([y]) => y >= from - 0.01 && y <= upTo);
  used.forEach(([y, rx, rz, fold], i) => {
    for (let j = 0; j < n; j++) {
      const a = (j / n) * 2 * PI, f = 1 + fold * cos(a * 11 + 0.5 * sin(y)) + 0.035 * (fbm(cos(a) * 3 + y * 1.7, sin(a) * 3 + 9, 3) - 0.45);
      const jag = i === used.length - 1 && upTo < 6 ? 0.42 * sin(j * 1.9) + 0.3 * sin(j * 0.7) : i === 0 && from > 0 ? 0.3 * sin(j * 1.7) : 0;
      pos.push(cos(a) * rx * f, y + jag, sin(a) * rz * f);
      if (i) { const k = i * n + j, m = i * n + ((j + 1) % n); idx.push(k - n, k, m - n, m - n, k, m); }
    }
  });
  const top = used.length - 1, crown = pos.length / 3;
  pos.push(0, used[top][0] - (upTo < 6 ? 0.25 : 0), 0, 0, used[0][0], 0);
  for (let j = 0; j < n; j++) idx.push(top * n + j, crown, top * n + ((j + 1) % n), (j + 1) % n, crown + 1, j);
  const skin = new THREE.BufferGeometry();
  skin.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  skin.setIndex(idx);
  skin.computeVertexNormals();
  out.push(skin.toNonIndexed());
  const limb = (a: number[], b: number[], r0: number, r1: number) => {
    const A = new V(...(a as [number, number, number])), B = new V(...(b as [number, number, number]));
    if ((A.y + B.y) / 2 < from || (A.y + B.y) / 2 > upTo) return;
    const g = new THREE.CylinderGeometry(r1, r0, A.distanceTo(B), 12).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V(0, 1, 0), B.clone().sub(A).normalize()));
    const mid = A.add(B).multiplyScalar(0.5);
    out.push(g.translate(mid.x, mid.y, mid.z), new THREE.SphereGeometry(r1 * 1.02, 10, 8).translate(b[0], b[1], b[2]));
  };
  for (const s of [-1, 1]) {
    limb([s * 1.34, 5.85, 0.1], [s * 1.24, 4.62, 0.62], 0.44, 0.35);
    limb([s * 1.24, 4.62, 0.62], [s * 0.2, 4.42, 1.3], 0.34, 0.22);
    // Pauldrons, two plates each.
    put(new THREE.SphereGeometry(0.62, 14, 9, 0, 2 * PI, 0, PI / 2).scale(1, 0.72, 1.1), s * 1.34, 5.82, 0, 0, 0, -s * 0.34);
    put(new THREE.CylinderGeometry(0.66, 0.74, 0.2, 14).scale(1, 1, 1.08), s * 1.44, 5.62, 0, 0, 0, -s * 0.34);
  }
  // The sword, point down, and the hands over its pommel.
  put(new THREE.BoxGeometry(0.46, 3.9, 0.13), 0, 2.0, 1.32);
  put(new THREE.BoxGeometry(0.14, 3.6, 0.2), 0, 2.1, 1.32);
  put(new RoundedBoxGeometry(1.6, 0.24, 0.3, 2, 0.06), 0, 4.0, 1.32);
  put(new THREE.CylinderGeometry(0.12, 0.13, 0.7, 10), 0, 4.36, 1.32);
  put(new THREE.SphereGeometry(0.33, 12, 8).scale(1.15, 0.7, 1), 0, 4.55, 1.3);
  // Belt, and the Sunwheel on the breast.
  put(new THREE.TorusGeometry(0.98, 0.11, 8, 32).rotateX(PI / 2).scale(1.09, 1, 0.9), 0, 4.32, 0);
  put(new THREE.TorusGeometry(0.4, 0.07, 6, 26), 0, 5.35, 0.94, -0.12);
  for (let i = 0; i < 4; i++) put(new THREE.BoxGeometry(0.76, 0.07, 0.07), 0, 5.35, 0.94, -0.12, 0, (i * PI) / 4);
  // Head: long skull, beard to the breastbone, brow, nose and an eight-point crown.
  put(new THREE.SphereGeometry(0.5, 18, 14).scale(0.92, 1.18, 1), 0, 7.25, 0.06);
  put(new THREE.ConeGeometry(0.47, 1.35, 12, 4).rotateX(PI).scale(1, 1, 0.62), 0, 6.55, 0.36, -0.12);
  put(new THREE.BoxGeometry(0.16, 0.36, 0.2), 0, 7.2, 0.57, -0.18);
  put(new RoundedBoxGeometry(0.76, 0.13, 0.22, 1, 0.04), 0, 7.42, 0.48);
  for (const s of [-1, 1]) {
    put(new THREE.CapsuleGeometry(0.13, 0.9, 3, 8), s * 0.46, 6.95, -0.04, 0, 0, s * 0.12);
    put(new THREE.CapsuleGeometry(0.075, 0.32, 3, 6), s * 0.17, 7.0, 0.56, 0, 0, s * 1.05);
  }
  put(new THREE.CylinderGeometry(0.58, 0.52, 0.36, 24, 1).scale(0.96, 1, 1.05), 0, 7.72, 0.03);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 2 * PI;
    put(new THREE.ConeGeometry(0.13, 0.5, 4), sin(a) * 0.52, 8.08, 0.03 + cos(a) * 0.56, 0, a);
  }
  return out;
}

/** One fluted drum of a column. */
function drum(r0: number, r1: number, h: number, chip = 0) {
  const g = new THREE.CylinderGeometry(r1, r0, h, 40, 3), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), r = hypot(x, z);
    if (r < 0.01) continue;
    const flute = 1 - 0.075 * max(0, sin(a * 16)) - chip * max(0, fbm(cos(a) * 2 + y, sin(a) * 2 - y, 3) - 0.5) * 1.6 * (abs(y) > h * 0.4 ? 1.6 : 0.5);
    p.setXYZ(i, x * flute, y, z * flute);
  }
  g.computeVertexNormals();
  return g;
}

export function buildCrypt(scene: THREE.Scene, m: WorldMats, fx: FX) {
  const base = HOLLOW.floor - 0.04, rnd = mulberry32(4471);
  const origin = new V(CRYPT.x, base, CRYPT.y);
  const ashlar = finish('s', 0x9aa39f), dressed = finish('s', 0xb3bab2), pale = finish('rock', 0xd6d8cc).clone(), damp = finish('damp', 0xa9b59d),
    moss = finish('moss', 0x9fb568), paving = finish('paving', 0x9aa096), bark = finish('bark', 0x94897a), timber = finish('w', 0xa07f5c), plank = finish('w', 0xc09a72), oak = finish('w', 0x4e3a2e);
  // Statues and the cut rock: the same stone, dressed smoother than a boulder.
  const carved = pale.clone();
  carved.normalScale.set(0.42, 0.42);
  carved.color.multiplyScalar(1.35);
  pale.normalScale.set(0.8, 0.8);
  const bronze = new THREE.MeshStandardMaterial({ color: 0x8a6d3f, metalness: 0.62, roughness: 0.55 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x2f2b28, metalness: 0.65, roughness: 0.6 });
  const bone = new THREE.MeshStandardMaterial({ color: 0xb0a380, roughness: 0.85 });
  /** gold let into the wheel: dead under Grukk, lit once he is gone */
  const inlay = new THREE.MeshStandardMaterial({ color: 0x9c7a3a, metalness: 0.4, roughness: 0.5, emissive: 0xffb84a, emissiveIntensity: 0 });
  const group = new THREE.Group();
  group.name = 'The Kings’ Hollow';
  const stoneBatch = new StaticBatch(), warBatch = new StaticBatch(), barBatch = new StaticBatch();
  // No turf through the masonry; a little stays in the joints of the terrace.
  GRASS_MASKS.push({ x: CRYPT.x, z: CRYPT.y + 9.5, hx: 17, hz: 5, amount: 1 }, { x: CRYPT.x, z: CRYPT.y - 1.5, hx: 17, hz: 6, amount: 0.94 }, { x: CRYPT.x, z: CRYPT.y + 28, hx: 4.4, hz: 15, amount: 0.8 });
  const q = new THREE.Quaternion(), e = new THREE.Euler(), one = new V(1, 1, 1);
  const lay = (batch: StaticBatch, g: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, uv = 2.4) => {
    // Bake the placement first, so the scans run on in world metres across the joints.
    batch.add(worldUV(g.applyMatrix4(new THREE.Matrix4().compose(new V(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), one)), uv), mat, new THREE.Matrix4());
  };
  const put = (g: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, uv = 2.4) => lay(stoneBatch, g, mat, x, y, z, rx, ry, rz, uv);
  const war = (g: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => lay(warBatch, g, mat, x, y, z, rx, ry, rz, 1.5);
  const block = (w: number, h: number, d: number, r = 0.05) => new RoundedBoxGeometry(w, h, d, 1, min(r, w / 3, h / 3, d / 3));
  const solid = (x: number, y: number, z: number, hx: number, hy: number, hz: number, ry = 0, rx = 0) =>
    physics.addBox(new V(x, y, z).add(origin), new V(hx, hy, hz), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0, 'YXZ')));
  const pole = (batch: StaticBatch, a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, mat: THREE.Material, sides = 7) => {
    const g = new THREE.CylinderGeometry(r1, r0, a.distanceTo(b), sides).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V(0, 1, 0), b.clone().sub(a).normalize()));
    const c = a.clone().add(b).multiplyScalar(0.5);
    lay(batch, g, mat, c.x, c.y, c.z, 0, 0, 0, 1.4);
  };

  // ---- the front, cut back into the cliff --------------------------------------------------
  const W = 32, H = 28.5;
  const face = new THREE.Shape([[-W / 2, T - 1], [W / 2, T - 1], [W / 2, T + 10.4], [12.4, T + 10.4], [12.4, T + 14.6], [8.4, T + 14.6], [8.4, T + 19.4], [6, T + 19.4], [6, H], [-5.4, H], [-6, T + 20.3], [-8.4, T + 19.4], [-8.4, T + 14.6], [-12.4, T + 14.6], [-12.4, T + 10.4], [-W / 2, T + 10.4]].map(([x, y]) => new THREE.Vector2(x, y)));
  face.holes.push(new THREE.Path([[-DOOR_W / 2, T - 0.4], [-DOOR_W / 2 + 0.28, T + DOOR_H], [DOOR_W / 2 - 0.28, T + DOOR_H], [DOOR_W / 2, T - 0.4]].map(([x, y]) => new THREE.Vector2(x, y))));
  put(new THREE.ExtrudeGeometry(face, { depth: 6, bevelSize: 0.1, bevelThickness: 0.1, bevelSegments: 1 }), pale, 0, 0, FRONT - 6, 0, 0, 0, 4.2);
  // Doorcase: four reveals stepping in, each a little battered, under a deep lintel.
  for (let k = 0; k < 4; k++) {
    const w = DOOR_W / 2 + 0.24 + k * 0.46, h = DOOR_H + k * 0.44, out = 0.92 - k * 0.2, mat = k % 2 ? ashlar : dressed;
    for (const s of [-1, 1]) put(block(0.47, h, out + 0.7), mat, s * (w - 0.05), T + h / 2, FRONT + out / 2 - 0.3, 0, 0, s * 0.02);
    put(block(w * 2 + 0.44, 0.47, out + 0.7), mat, 0, T + h + 0.22, FRONT + out / 2 - 0.3);
  }
  put(block(9.2, 0.6, 1.9, 0.09), dressed, 0, T + DOOR_H + 2.2, FRONT + 0.6);
  put(block(8.2, 0.34, 1.5), ashlar, 0, T + DOOR_H + 1.78, FRONT + 0.5);
  // Engaged piers, string courses, and the attic with its row of lesser kings.
  for (const x of [-14.6, -9.8, -5.6, 5.6, 9.8, 14.6]) {
    put(block(1.3, 9.4, 0.9), ashlar, x, T + 4.9, FRONT + 0.3);
    put(block(1.66, 0.7, 1.2), dressed, x, T + 0.35, FRONT + 0.36);
    put(block(1.6, 0.36, 1.16), dressed, x, T + 9.3, FRONT + 0.36);
    for (let k = 0; k < 3; k++) put(block(0.16, 7.6, 0.14, 0.03), dressed, x + (k - 1) * 0.36, T + 4.8, FRONT + 0.78);
  }
  for (const [w, y, d] of [[32.6, T + 10.1, 1.5], [31.8, T + 9.72, 1.1], [25.6, T + 14.5, 1.3], [17.4, T + 19.3, 1.2], [12.6, H - 0.1, 1.2]] as const)
    for (let x = -w / 2, i = 0; x < w / 2 - 0.1; i++) {
      const l = min(1.7 + 0.9 * rnd(), w / 2 - x);
      if (!(y > T + 18 && x < -4 && rnd() < 0.5) && rnd() > 0.035) put(block(l - 0.03, 0.44, d), i % 3 ? dressed : ashlar, x + l / 2, y + 0.02 * sin(i * 5), FRONT + d * 0.3);
      x += l;
    }
  for (const x of [-10.6, -6.6, 6.6, 10.6]) {
    const y = T + 11;
    put(new THREE.BoxGeometry(1.5, 2.7, 0.1), oak, x, y + 1.5, FRONT + 0.06);
    for (const s of [-1, 1]) put(block(0.34, 3.1, 0.6), dressed, x + s * 0.92, y + 1.5, FRONT + 0.16);
    put(block(2.3, 0.36, 0.7), dressed, x, y + 3.15, FRONT + 0.18);
    if (x !== -10.6) for (const g of king()) put(g.scale(0.31, 0.31, 0.31), carved, x, y + 0.12, FRONT + 0.34);
  }
  // Triglyph blocks under the cornice.
  for (let i = -9; i <= 9; i++) put(block(0.62, 0.9, 0.3), i % 2 ? dressed : ashlar, i * 1.68, T + 9.0 + (i % 2 ? 0 : 0.02), FRONT + 0.2);

  // ---- the Sunwheel over it all ------------------------------------------------------------
  const lost = (a: number) => { const d = Math.atan2(sin(a - 2.35), cos(a - 2.35)); return abs(d) < 0.42; };
  put(new THREE.CylinderGeometry(WHEEL.r + 0.2, WHEEL.r + 0.2, 0.3, 48).rotateX(PI / 2), damp, 0, WHEEL.y, FRONT - 0.02);
  for (let i = 0; i < 24; i++) {
    const a = ((i + 0.5) / 24) * 2 * PI;
    if (lost(a)) continue;
    const wedge = new THREE.Shape();
    wedge.absarc(0, 0, WHEEL.r + 0.75, a - PI / 24 + 0.006, a + PI / 24 - 0.006, false);
    wedge.absarc(0, 0, WHEEL.r - 0.35, a + PI / 24 - 0.006, a - PI / 24 + 0.006, true);
    wedge.closePath();
    put(new THREE.ExtrudeGeometry(wedge, { depth: 0.85 + 0.05 * sin(i * 7), bevelSize: 0.03, bevelThickness: 0.04, bevelSegments: 1, curveSegments: 4 }), i % 4 ? dressed : ashlar, 0, WHEEL.y, FRONT, 0, 0, 0, 2);
  }
  put(new THREE.TorusGeometry(1.15, 0.24, 8, 36), dressed, 0, WHEEL.y, FRONT + 0.45);
  put(new THREE.SphereGeometry(0.72, 20, 12).scale(1, 1, 0.5), bronze, 0, WHEEL.y, FRONT + 0.4);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 2 * PI, x = cos(a), y = sin(a), mid = (1.3 + WHEEL.r) / 2;
    if (!lost(a)) {
      put(block(WHEEL.r - 1.2, 0.36, 0.5), i % 3 ? ashlar : dressed, x * mid, WHEEL.y + y * mid, FRONT + 0.3, 0, 0, a);
      put(new THREE.BoxGeometry(WHEEL.r - 1.6, 0.1, 0.08), inlay, x * mid, WHEEL.y + y * mid, FRONT + 0.57, 0, 0, a);
    } else put(block(0.9, 0.36, 0.5), ashlar, x * 1.7, WHEEL.y + y * 1.7, FRONT + 0.3, 0, 0, a);
  }
  put(new THREE.TorusGeometry(WHEEL.r + 0.2, 0.07, 6, 60, 2 * PI - 1.0).rotateZ(2.35 + 0.5), inlay, 0, WHEEL.y, FRONT + 0.92);

  // ---- the doorway -------------------------------------------------------------------------
  const tunnel = new THREE.Mesh(new THREE.BoxGeometry(DOOR_W, DOOR_H, 9), new THREE.MeshStandardMaterial({ color: 0x070606, roughness: 1, side: THREE.BackSide, envMapIntensity: 0 }));
  tunnel.position.set(0, T + DOOR_H / 2, FRONT - 6.2);
  const black = new THREE.Mesh(new THREE.PlaneGeometry(DOOR_W, DOOR_H), new THREE.MeshBasicMaterial({ color: 0x000000 }));
  black.position.set(0, T + DOOR_H / 2, FRONT - 3.4);
  group.add(tunnel, black);
  // Two bronze-bound leaves: one hangs, one has been wrenched back against the wall.
  for (const s of [-1, 1]) {
    const leaf = new THREE.Group(), w = DOOR_W / 2 - 0.1;
    const boards = 5;
    for (let i = 0; i < boards; i++) leaf.add(new THREE.Mesh(worldUV(block(w / boards - 0.015, DOOR_H - 0.15 - 0.05 * abs(sin(i * 3)), 0.16, 0.02), 1.4), oak).translateX(-s * ((i + 0.5) * w) / boards).translateY(DOOR_H / 2));
    for (const y of [0.7, 2.6, 4.5, 6]) leaf.add(new THREE.Mesh(new THREE.BoxGeometry(w - 0.06, 0.2, 0.24), bronze).translateX((-s * w) / 2).translateY(y));
    for (const y of [1.65, 3.55, 5.25]) for (let i = 0; i < 3; i++) leaf.add(new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), bronze).translateX(-s * (0.36 + i * 0.6)).translateY(y).translateZ(0.09));
    leaf.position.set((s * DOOR_W) / 2 - s * 0.06, T, FRONT - 0.9);
    leaf.rotation.y = s > 0 ? -1.32 : 0.92;
    leaf.rotation.z = s > 0 ? 0.045 : 0;
    leaf.updateMatrixWorld(true);
    stoneBatch.addObject(leaf);
  }

  // ---- terrace, retaining wall and stair ----------------------------------------------------
  for (const s of [-1, 1]) {
    for (let row = 0; row < 5; row++) {
      const y = row * 0.92 - 0.35, back = row * 0.09;
      for (let x = HOLLOW.stair + 0.5; x < 20; ) {
        const l = 1.2 + 1.5 * rnd(), push = 0.07 * (rnd() - 0.5);
        if (!(row === 4 && rnd() < 0.18)) put(block(l - 0.035, 0.9, 1.9, 0.07), rnd() < 0.08 ? damp : rnd() < 0.5 ? dressed : ashlar, s * (x + l / 2), y + 0.46, 5.4 - back + push, 0, 0, 0, 2.7);
        x += l;
      }
    }
    // A parapet the orcs have been throwing down into the court.
    for (let x = HOLLOW.stair + 1.2; x < 17; x += 1.55)
      if (rnd() < 0.62) { put(block(1.48, 0.72, 0.62, 0.05), dressed, s * x, T + 0.55, 5.6); put(block(1.54, 0.16, 0.76), ashlar, s * x, T + 0.98, 5.6); }
    solid(s * 12.4, T / 2 + 0.1, 5.5, 7.8, T / 2 + 0.1, 0.9);
    // Stepped cheeks either side of the stair, ending in lamp plinths.
    for (let k = 0; k < 4; k++) {
      const z = 5.4 + k * 2.55, h = T + 0.75 - k * 1.07;
      put(block(1.05, h + 0.3, 2.52, 0.07), k % 2 ? ashlar : dressed, s * (HOLLOW.stair + 0.3), h / 2 - 0.15, z, 0, 0, 0, 2.6);
      put(block(1.22, 0.2, 2.6), dressed, s * (HOLLOW.stair + 0.3), h + 0.1, z);
      solid(s * (HOLLOW.stair + 0.3), h / 2, z, 0.55, h / 2 + 0.1, 1.28);
    }
  }
  const steps = 14, run = (HOLLOW.foot - HOLLOW.edge) / steps, rise = T / steps;
  for (let i = 0; i < steps; i++)
    for (let x = -HOLLOW.stair + 0.2; x < HOLLOW.stair - 0.25; ) {
      const l = min(1.3 + 0.9 * rnd(), HOLLOW.stair - 0.2 - x);
      put(block(l - 0.02, 0.62, run + 0.32, 0.045), rnd() < 0.55 ? dressed : ashlar, x + l / 2, T - i * rise - 0.31 + 0.02 * (rnd() - 0.5), HOLLOW.edge + (i + 0.5) * run - 0.1, 0.008 * (rnd() - 0.5), 0, 0.012 * (rnd() - 0.5), 2.2);
      x += l;
    }
  const slope = Math.atan2(T, HOLLOW.foot - HOLLOW.edge), len = hypot(T, HOLLOW.foot - HOLLOW.edge);
  solid(0, T / 2 + rise / 2 - 0.25 * cos(slope), (HOLLOW.edge + HOLLOW.foot) / 2 - 0.25 * sin(slope), HOLLOW.stair, 0.25, len / 2, 0, slope);
  // Flagstones, lifted and sunk: close on the terrace, breaking up across the court.
  for (let x = -16; x < 16; x += 1.72) for (let z = FRONT + 0.9; z < 4.6; z += 1.66) {
    if (rnd() < 0.07) continue;
    put(block(1.67, 0.22, 1.61, 0.04), rnd() < 0.3 ? ashlar : paving, x + 0.86, T + 0.02 + 0.05 * rnd(), z, 0.03 * (rnd() - 0.5), 0, 0.03 * (rnd() - 0.5), 2.6);
  }
  for (let z = HOLLOW.foot + 0.9; z < HOLLOW.mouth + 4; z += 1.62) for (let x = -3.6; x < 3.6; x += 1.7) {
    if (rnd() < 0.2 + (z - HOLLOW.foot) * 0.016 + abs(x) * 0.05) continue;
    put(block(1.5 + 0.18 * rnd(), 0.26, 1.42 + 0.18 * rnd(), 0.05), rnd() < 0.4 ? ashlar : paving, x + 0.85 + 0.2 * rnd(), 0.0 + 0.07 * rnd(), z, 0.07 * (rnd() - 0.5), 0.1 * (rnd() - 0.5), 0.07 * (rnd() - 0.5), 2.6);
  }

  // ---- the colonnade -----------------------------------------------------------------------
  const COL_H = 8.8, COL_Z = 1.7, R = 0.92;
  const column = (x: number, drums: number, lean = 0) => {
    put(block(2.4, 0.42, 2.4, 0.06), dressed, x, T + 0.24, COL_Z);
    put(new THREE.TorusGeometry(R + 0.06, 0.2, 10, 36).rotateX(PI / 2), dressed, x, T + 0.6, COL_Z);
    const each = (COL_H - 1.5) / 5;
    for (let k = 0; k < drums; k++) {
      const r0 = R - k * 0.034, broken = k === drums - 1 && drums < 5;
      put(drum(r0, r0 - 0.034, each * (broken ? 0.72 : 1) - 0.02, broken ? 0.5 : 0.16), k % 2 ? ashlar : dressed, x + lean * k * 0.09 + 0.02 * sin(k * 4 + x), T + 0.72 + each * (k + 0.5) - (broken ? each * 0.14 : 0), COL_Z + 0.02 * cos(k * 3), broken ? 0.1 : 0, k * 1.3 + x, broken ? -0.12 : 0);
    }
    if (drums === 5) {
      put(new THREE.CylinderGeometry(1.24, R - 0.18, 0.5, 32), dressed, x + lean * 0.42, T + COL_H - 0.54, COL_Z);
      put(block(2.5, 0.34, 2.5, 0.05), dressed, x + lean * 0.42, T + COL_H - 0.13, COL_Z);
    }
    const tall = drums === 5 ? COL_H : 0.7 + each * drums;
    physics.addCylinder(new V(x, T + tall / 2, COL_Z).add(origin), tall / 2, R + 0.05);
  };
  const xs = [-12.2, -7.8, -3.5, 3.5, 7.8, 12.2];
  xs.forEach((x, i) => column(x, i === 0 ? 1 : i === 1 ? 3 : 5, i === 2 ? -0.5 : 0));
  // Architrave, frieze and cornice, from the third column across to the cliff.
  const TOP = T + COL_H + 0.05;
  for (const [y, h, d, over] of [[0.55, 1.1, 1.7, 0], [1.55, 0.86, 1.56, 0.1], [2.18, 0.4, 2.3, 0.5]] as const)
    for (let x = -4.6 - over * 0.4, i = 0; x < 14.2 + over; i++) {
      const l = min(2.1 + 1.2 * rnd(), 14.2 + over - x);
      put(block(l - 0.03, h - 0.02, d, 0.06), i % 3 ? dressed : ashlar, x + l / 2, TOP + y, COL_Z + 0.02 * sin(i * 6), 0, 0, x < -3 ? 0.012 : 0, 2.8);
      x += l;
    }
  for (let x = -2.6; x < 14; x += 1.72) for (const k of [-0.24, 0, 0.24]) put(block(0.15, 0.74, 0.12, 0.02), ashlar, x + k, TOP + 1.55, COL_Z + 0.82);
  solid(4.9, TOP + 1.2, COL_Z, 9.7, 1.2, 0.9);
  // Cross-beams tie it back to the rock where it still stands.
  for (const x of xs.slice(2)) put(block(1.1, 0.9, 6.6, 0.06), ashlar, x, TOP + 0.5, COL_Z - 4.0, 0, 0, 0, 2.8);
  // What came down: one length of architrave leans on the wall, drums lie where they rolled.
  put(block(5.8, 1.1, 1.6, 0.09), ashlar, -9.4, 3.05, 8.8, 0.1, 0.62, 0.66);
  solid(-9.4, 2.2, 8.8, 2.5, 1.7, 0.8, 0.62);
  for (const [x, z, y, ry, rx, r] of [[-13.6, 13.4, 0.66, 0.5, 1.57, 0.86], [-6.6, 17.6, 0.72, -0.5, 1.5, 0.84], [-15.4, 9.6, 0.7, 1.2, 1.6, 0.9], [-10.4, 3.4, T + 0.74, 0.2, 1.57, 0.82]]) {
    put(drum(r, r - 0.03, 1.44, 0.5), rnd() < 0.5 ? damp : dressed, x, y, z, rx, ry, 0);
    solid(x, y, z, 0.8, 0.8, 0.75, ry);
  }
  for (let i = 0; i < 46; i++) {
    const side = rnd() < 0.72 ? -1 : 1, x = side * (5.6 + rnd() * 11), z = 7.4 + rnd() * 12 * (side < 0 ? 1 : 0.5), s = 0.25 + 0.95 * rnd() ** 2.4;
    put(block(s * (1 + rnd()), s * 0.8, s * (0.8 + 0.5 * rnd()), 0.06), rnd() < 0.3 ? moss : rnd() < 0.5 ? damp : ashlar, x, s * 0.22, z, (rnd() - 0.5) * 0.9, rnd() * 6, (rnd() - 0.5) * 0.9, 1.9);
  }

  // ---- the two kings -----------------------------------------------------------------------
  for (const s of [-1, 1]) {
    const x = s * 9.3, z = 10.6;
    put(block(4.3, 0.5, 3.9, 0.08), damp, x, 0.1, z);
    put(block(3.7, 1.35, 3.3, 0.08), ashlar, x, 0.98, z, 0, 0, 0, 2.4);
    put(block(4.0, 0.26, 3.6, 0.06), dressed, x, 1.72, z);
    solid(x, 0.95, z, 1.95, 0.95, 1.75);
    for (const g of s > 0 ? king() : king(4.2)) put(g, carved, x, 1.82, z, 0, -s * 0.16, 0, 3.1);
    physics.addCylinder(new V(x, s > 0 ? 5.6 : 3.8, z).add(origin), s > 0 ? 3.8 : 2, 1.3);
  }
  // The fallen one looks up out of the grass of his own court.
  {
    const m4 = new THREE.Matrix4().compose(new V(-14.2, 0.55, 21.2), new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.36, 0.62, 0.32, 'YXZ')), new V(1, 1, 1)).multiply(new THREE.Matrix4().makeTranslation(0, -5.4, 0));
    for (const g of king(9, 4.4)) stoneBatch.add(worldUV(g.applyMatrix4(m4), 3.1), carved, new THREE.Matrix4());
    solid(-14.0, 0.5, 21, 1.5, 0.95, 2.4, 0.62);
  }

  // ---- what has grown over it --------------------------------------------------------------
  // A hollow oak seeded in the frieze. Its roots have been taking the columns apart.
  const tube = (pts: number[][], r0: number, r1: number, sides = 7) => {
    const c = new THREE.CatmullRomCurve3(pts.map((p) => new V(p[0], p[1], p[2]))), n = pts.length * 4, g = new THREE.TubeGeometry(c, n, 1, sides), p = g.getAttribute('position'), mid = new V();
    for (let i = 0; i < p.count; i++) {
      const t = Math.floor(i / (sides + 1)) / n;
      c.getPointAt(min(1, t), mid);
      const r = r0 + (r1 - r0) * t;
      p.setXYZ(i, mid.x + (p.getX(i) - mid.x) * r, mid.y + (p.getY(i) - mid.y) * r, mid.z + (p.getZ(i) - mid.z) * r);
    }
    g.computeVertexNormals();
    put(g, bark, 0, 0, 0, 0, 0, 0, 1.6);
  };
  const seat = [9.4, TOP + 2.3, COL_Z];
  tube([[seat[0], seat[1] - 0.3, seat[2]], [9.1, seat[1] + 1.6, 1.9], [9.5, seat[1] + 3.4, 2.3], [9.0, seat[1] + 5.2, 2.7]], 0.62, 0.32, 10);
  const twig = (from: number[], dir: THREE.Vector3, l: number, r: number, order: number) => {
    const p = [from], d = dir.clone();
    for (let i = 0; i < 3; i++) {
      const a = p[p.length - 1];
      p.push([a[0] + d.x * l / 3, a[1] + d.y * l / 3, a[2] + d.z * l / 3]);
      d.add(new V(rnd() - 0.5, (rnd() - 0.35) * 0.7, rnd() - 0.5).multiplyScalar(0.8)).normalize();
      if (order < 3) twig(p[p.length - 1], d.clone().add(new V(rnd() - 0.5, 0.3 * rnd(), rnd() - 0.5).multiplyScalar(1.6)).normalize(), l * 0.6, r * 0.55, order + 1);
    }
    tube(p, r, r * 0.45, order > 1 ? 4 : 6);
  };
  for (let k = 0; k < 5; k++) twig([9.2 + 0.1 * k, seat[1] + 2.6 + k * 0.62, 2.1 + 0.12 * k], new V(cos(k * 2.3), 0.42, sin(k * 2.3) * 0.8 + 0.25).normalize(), 3.4 - k * 0.3, 0.2 - 0.015 * k, 1);
  for (const [x, drop, out, wander] of [[7.4, 8.4, 1.05, 0.6], [8.3, 10.6, 1.1, -0.5], [9.6, 7.0, 1.0, 0.8], [10.9, 11.6, 1.1, 0.4], [12.3, 9.6, 1.05, -0.3], [6.2, 4.6, 1.0, 0.7]]) {
    const p: number[][] = [[seat[0], seat[1] + 0.2, seat[2]], [(x + seat[0]) / 2, TOP + 2.52, COL_Z + 0.6], [x, TOP + 2.2, COL_Z + 1.22]];
    for (let k = 1; k <= 5; k++) p.push([x + wander * sin(k * 1.7) * 0.7, TOP + 2.2 - (drop * k) / 5, COL_Z + out + 0.12 * sin(k * 2.9)]);
    tube(p, 0.24, 0.05);
  }
  // Ivy: strings let down over the ledges, thick where the rock weeps.
  const leaf = new THREE.BufferGeometry();
  leaf.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.5, 0.42, 0.06, 0.3, 0.62, 0, 0, 1, 0.1, -0.3, 0.62, 0, -0.5, 0.42, 0.06], 3));
  leaf.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5]);
  leaf.computeVertexNormals();
  const vines: [x: number, y: number, z: number, l: number, dense: number][] = [];
  for (let i = 0; i < 118; i++) {
    const band = rnd(), side = rnd() < 0.6 ? 1 : -1;
    if (band < 0.36) vines.push([side * (3.4 + rnd() * 12.4), T + 10.3, FRONT + 1.0, 1.4 + 6 * rnd() ** 1.6, 1]);
    else if (band < 0.6) vines.push([side * (4 + rnd() * 8.4), T + 14.7, FRONT + 0.75, 1 + 3.4 * rnd(), 0.9]);
    else if (band < 0.72) vines.push([side * (2 + rnd() * 6.4), T + 19.6, FRONT + 0.65, 1 + 4 * rnd(), 0.8]);
    else if (band < 0.86) vines.push([-4 + rnd() * 18, TOP + 2.36, COL_Z + 1.2, 1 + 3.8 * rnd() ** 1.4, 1]);
    else vines.push([side * (5.6 + rnd() * 11), T + 0.4, 6.42, 0.8 + 2.6 * rnd(), 1]);
  }
  const spots: THREE.Matrix4[] = [];
  for (const [x, y, z, l, dense] of vines) {
    let u = x;
    for (let d = 0; d < l; d += 0.085) {
      u += (rnd() - 0.5) * 0.09;
      if (rnd() > dense) continue;
      for (let k = 0; k < 2; k++) {
        const s = (0.17 + 0.17 * rnd()) * (1 - (0.45 * d) / l);
        spots.push(new THREE.Matrix4().compose(new V(u + (rnd() - 0.5) * 0.46, y - d, z + 0.02 + rnd() * 0.14), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.35 - rnd() * 0.7, (rnd() - 0.5) * 1.2, PI + (rnd() - 0.5) * 1.6)), new V(s, s, s)));
      }
    }
  }
  const ivy = new THREE.InstancedMesh(leaf, new THREE.MeshStandardMaterial({ roughness: 0.75, side: THREE.DoubleSide }), spots.length);
  const green = [0x3d5a24, 0x4c6b2a, 0x5d7a31, 0x34502a, 0x75803a].map((c) => new THREE.Color(c));
  spots.forEach((mm, i) => { ivy.setMatrixAt(i, mm); ivy.setColorAt(i, green[Math.floor(rnd() * 5)].clone().multiplyScalar(0.75 + 0.5 * rnd())); });
  ivy.name = 'Crypt ivy';
  ivy.receiveShadow = true;
  ivy.computeBoundingSphere();
  group.add(ivy);
  // Moss cushions on every ledge the sun does not reach.
  for (let i = 0; i < 150; i++) {
    const g = new THREE.IcosahedronGeometry(0.3, 1).scale(0.7 + rnd(), 0.28 + 0.3 * rnd(), 0.6 + 0.5 * rnd()), k = rnd(), x = (rnd() - 0.5) * 30;
    if (k < 0.3) put(g, moss, x, T + 10.34, FRONT + 0.8 + 0.3 * rnd());
    else if (k < 0.5 && abs(x) > 5.4) put(g, moss, x, T + 0.9 * rnd(), 6.3 + 0.1 * rnd());
    else if (k < 0.7) put(g, moss, abs(x), TOP + 2.4, COL_Z + 0.9 * (rnd() - 0.3));
    else if (abs(x) > 5) put(g, moss, x, 0.02, 7.2 + 1.2 * rnd());
  }

  // ---- Grukk's band ------------------------------------------------------------------------
  const cloth = new THREE.MeshStandardMaterial({ map: warCloth(), roughness: 0.97, side: THREE.DoubleSide });
  const daub = new THREE.MeshStandardMaterial({ map: warCloth(true), transparent: true, roughness: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 });
  const banner = (x: number, y: number, z: number, w: number, h: number, ry: number, seed: number) => {
    const mesh = new THREE.Mesh(drape(w, h, seed), cloth);
    mesh.position.set(x, y - h / 2, z);
    mesh.rotation.y = ry;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.updateMatrixWorld(true);
    warBatch.addObject(mesh);
    war(new THREE.CylinderGeometry(0.07, 0.07, w + 0.7, 7).rotateZ(PI / 2), timber, x, y + 0.02, z, 0, ry);
    for (const s of [-1, 1]) war(new THREE.ConeGeometry(0.11, 0.6, 7).rotateZ((-s * PI) / 2), bone, x + s * cos(ry) * (w / 2 + 0.6), y + 0.02, z - s * sin(ry) * (w / 2 + 0.6), 0, ry);
  };
  banner(0, TOP + 0.2, COL_Z + 0.98, 3.4, 5.2, 0, 1);
  banner(5.65, TOP + 0.2, COL_Z + 0.98, 2.2, 6.1, 0, 2.4);
  banner(-14.4, T + 9.6, FRONT + 0.95, 2.4, 6.4, 0, 4);
  banner(14.3, T + 9.6, FRONT + 0.95, 2.4, 5.6, 0, 5);
  // Their mark, slapped across the dead kings' wheel.
  const mark = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 12), daub);
  mark.position.set(0.5, WHEEL.y - 1.6, FRONT + 1.0);
  mark.rotation.z = 0.08;
  // Skulls on pikes up the stair, and a spear through the standing king's shoulder.
  const skull = (batch: StaticBatch, x: number, y: number, z: number, s = 1, ry = 0) => {
    lay(batch, new THREE.SphereGeometry(0.19 * s, 10, 8).scale(1, 0.95, 1.15), bone, x, y, z, 0, ry, 0, 1);
    lay(batch, new THREE.BoxGeometry(0.21 * s, 0.13 * s, 0.17 * s), bone, x + sin(ry) * 0.13 * s, y - 0.16 * s, z + cos(ry) * 0.13 * s, 0, ry, 0, 1);
    for (const k of [-1, 1]) lay(batch, new THREE.SphereGeometry(0.052 * s, 6, 5), iron, x + sin(ry) * 0.18 * s + cos(ry) * k * 0.07 * s, y + 0.01, z + cos(ry) * 0.18 * s - sin(ry) * k * 0.07 * s, 0, 0, 0, 1);
  };
  for (const s of [-1, 1]) for (let k = 0; k < 4; k++) {
    const x = s * (HOLLOW.stair + 0.3), z = 5.6 + k * 2.55, y = T + 0.85 - k * 1.07;
    pole(warBatch, new V(x, y - 0.1, z), new V(x + 0.12 * sin(k * 3), y + 2.1 + 0.3 * sin(k * 5 + s), z + 0.1), 0.055, 0.035, timber, 6);
    skull(warBatch, x + 0.12 * sin(k * 3), y + 2.2 + 0.3 * sin(k * 5 + s), z + 0.1, 1.15, 0.2 * s);
  }
  pole(warBatch, new V(10.4, 6.2, 14.6), new V(9.1, 7.5, 10.4), 0.05, 0.05, timber, 6);
  pole(warBatch, new V(8.2, 5.4, 14.0), new V(8.9, 6.4, 10.6), 0.05, 0.05, timber, 6);
  // Chains from the king's wrists to the colonnade, with a hanging cage.
  const chain = (a: THREE.Vector3, b: THREE.Vector3, sag: number) => {
    const n = Math.round(a.distanceTo(b) / 0.3);
    for (let i = 0; i <= n; i++) {
      const t = i / n, p = a.clone().lerp(b, t);
      p.y -= sag * 4 * t * (1 - t);
      const d = b.clone().sub(a).normalize();
      war(new THREE.TorusGeometry(0.13, 0.035, 5, 10).scale(1, 1.45, 1), iron, p.x, p.y, p.z, i % 2 ? PI / 2 : 0, Math.atan2(d.x, d.z) + PI / 2, PI / 2);
    }
  };
  chain(new V(9.8, 6.2, 11.6), new V(12.2, T + 6.8, COL_Z + 0.9), 1.4);
  chain(new V(8.6, 6.2, 11.8), new V(3.5, T + 7.2, COL_Z + 0.9), 1.7);
  chain(new V(-3.4, TOP, COL_Z + 0.5), new V(-3.4, T + 5.2, COL_Z + 0.55), 0);
  {
    const x = -3.4, y = T + 2.9, z = COL_Z + 0.95;
    for (let k = 0; k < 9; k++) { const a = (k / 9) * 2 * PI; pole(warBatch, new V(x + 0.62 * cos(a), y, z + 0.62 * sin(a)), new V(x + 0.3 * cos(a), y + 2.2, z + 0.3 * sin(a)), 0.03, 0.03, iron, 5); }
    for (const [dy, r] of [[0, 0.64], [1.1, 0.48], [2.2, 0.32]]) war(new THREE.TorusGeometry(r, 0.04, 6, 20).rotateX(PI / 2), iron, x, y + dy, z);
    war(new THREE.CylinderGeometry(0.62, 0.62, 0.06, 14), iron, x, y, z);
    skull(warBatch, x + 0.1, y + 0.2, z + 0.2, 1, 0.6);
  }
  // Scaffolding against the front, where they have been prising out the bronze.
  for (const [x, z] of [[10.6, FRONT + 1.3], [14.6, FRONT + 1.3], [10.6, FRONT + 3.3], [14.6, FRONT + 3.3]]) pole(warBatch, new V(x, T - 0.1, z), new V(x + 0.15, T + 9.4, z - 0.12), 0.1, 0.08, timber);
  for (const y of [2.8, 5.6, 8.3]) {
    for (const z of [FRONT + 1.3, FRONT + 3.3]) pole(warBatch, new V(10.2, T + y, z), new V(15.1, T + y + 0.1, z), 0.07, 0.06, timber, 6);
    for (let k = 0; k < 6; k++) if (k !== 2 || y < 5) war(new THREE.BoxGeometry(4.7, 0.06, 0.3), plank, 12.6, T + y + 0.13, FRONT + 1.42 + k * 0.36, 0, 0.02 * sin(k * 9), 0.008);
  }
  for (const s of [0, 1]) pole(warBatch, new V(10.6 + 4 * s, T + 0.2, FRONT + 3.36), new V(14.6 - 4 * s, T + 5.5, FRONT + 3.36), 0.06, 0.06, timber, 5);

  // The bar across the door: whole trunks jammed in the reveals, spiked with iron.
  for (const [a, b] of [[[-2.7, 1.0], [2.8, 1.5]], [[-2.8, 2.5], [2.7, 2.2]], [[-2.6, 3.6], [2.8, 4.2]], [[-2.4, 0.2], [1.8, 5.4]], [[2.5, 0.1], [-1.9, 5.6]]] as const)
    pole(barBatch, new V(a[0], T + a[1], FRONT + 0.5 + 0.12 * a[1] * 0.4), new V(b[0], T + b[1], FRONT + 0.62), 0.27, 0.22, bark, 10);
  for (let k = 0; k < 11; k++) {
    const x = -2.2 + (k * 4.4) / 10, y = 0.7 + 3.2 * abs(sin(k * 2.7));
    pole(barBatch, new V(x, T + y, FRONT + 0.6), new V(x + 0.2 * sin(k * 3), T + y + 0.32, FRONT + 1.75), 0.07, 0.008, timber, 6);
  }
  for (let k = 0; k < 3; k++) skull(barBatch, -1.3 + k * 1.3, T + 3.1 + 0.4 * sin(k * 3), FRONT + 0.95, 1.5, 0);

  stoneBatch.build(group, 24);
  const warGear = new THREE.Group(), bar = new THREE.Group();
  warBatch.build(warGear, 40);
  barBatch.build(bar, 40);
  warGear.add(mark);
  group.add(warGear, bar);
  group.position.copy(origin);
  scene.add(group);
  group.updateMatrixWorld(true);

  // ---- lamps -------------------------------------------------------------------------------
  const lamps: THREE.Vector3[] = [];
  const bowlMat = new THREE.MeshStandardMaterial({ color: 0x3a3632, metalness: 0.7, roughness: 0.5, side: THREE.DoubleSide });
  const coalMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.0, 1.1, 0.3) });
  for (const [x, y, z] of [[-5.1, 0.6, 15.6], [5.1, 0.6, 15.6], [-3.9, T, FRONT + 2.6], [3.9, T, FRONT + 2.6]]) {
    const stand = new THREE.Mesh(worldUV(new THREE.CylinderGeometry(0.2, 0.34, 1.3, 10), 1.5), dressed), bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.3, 0.52, 14, 1, true), bowlMat), coals = new THREE.Mesh(new THREE.CircleGeometry(0.6, 14).rotateX(-PI / 2), coalMat);
    if (y < 1) {
      const foot = new THREE.Mesh(worldUV(block(1.5, 1.1, 1.5), 2), ashlar);
      foot.position.set(x, 0.2, z);
      group.add(foot);
      solid(x, 0.7, z, 0.75, 0.9, 0.75);
    } else solid(x, y + 0.8, z, 0.35, 0.8, 0.35);
    stand.position.set(x, y + 0.65, z);
    bowl.position.set(x, y + 1.5, z);
    coals.position.set(x, y + 1.62, z);
    for (const o of [stand, bowl]) o.castShadow = o.receiveShadow = true;
    group.add(stand, bowl, coals);
    lamps.push(new V(x, y + 1.68, z).add(origin));
  }

  // The front itself, either side of and above the opening; the passage is shut a little way in.
  const halfSide = (W - DOOR_W) / 4;
  for (const s of [-1, 1]) {
    solid(s * (DOOR_W / 2 + halfSide), T + 5.2, FRONT - 2.6, halfSide, 6.2, 2.7);
    solid(s * (DOOR_W / 2 + 0.95), T + 3.6, FRONT + 0.1, 0.95, 3.6, 0.5);
  }
  solid(0, T + DOOR_H + 9, FRONT - 2.6, 8, 9, 2.7);
  // (the threshold: any deeper and the way in would be out of reach behind you)
  solid(0, T + DOOR_H / 2, FRONT - 0.5, DOOR_W / 2, DOOR_H / 2, 0.4);
  void m;

  let held = true, barred = true, glow = 0, t = 0;
  return {
    /** the doorway (world position) */
    door: new V(CRYPT.x, base + T, CRYPT.y + FRONT + 3),
    /** the middle of the wheel, for a camera or a beam of light */
    wheel: new V(0, WHEEL.y, FRONT + 1).add(origin),
    /** Who holds the Hollow: war-gear up while the orcs do, the door barred until its guard is dead. */
    hold(orcs: boolean, bar_: boolean) {
      if (barred && !bar_) {
        for (let k = 0; k < 5; k++) fx.dust(new V(-2 + k, T + 0.4, FRONT + 1.4).add(origin), 2);
      }
      held = orcs;
      barred = bar_;
      warGear.visible = orcs;
      bar.visible = bar_;
    },
    get held() { return held; },
    get barred() { return barred; },
    update(dt: number) {
      t += dt;
      glow += ((held ? 0 : 1) - glow) * min(1, dt * 0.6);
      inlay.emissiveIntensity = glow * (1.5 + 0.25 * sin(t * 1.3));
      for (const b of lamps) {
        if (Math.random() < dt * 26) fx.add.spawn({ pos: b, vel: new V(0, held ? 2 : 1.3, 0), spread: 0.4, count: 1, life: [0.35, 0.75], size: [held ? 0.5 : 0.34, 0.06], color: held ? 0xffb050 : 0xffe6a0, color2: held ? 0xff2400 : 0xffa020, jitter: 0.35 });
        // Pitch smoke while the orcs feed the fires; clean flame after.
        if (held && Math.random() < dt * 2) fx.alpha.spawn({ pos: b.clone().setY(b.y + 0.8), vel: new V(0.15, 1.5, 0.1), spread: 0.2, count: 1, life: [2.5, 4.5], size: [0.5, 2.4], color: 0x2c2723, alpha: 0.2, jitter: 0.4 });
      }
      // Cold air rolls out of the door, down the stair and across the court.
      if (Math.random() < dt * 5) fx.alpha.spawn({ pos: new V((Math.random() - 0.5) * 3, T + 0.5, FRONT + 1).add(origin), vel: new V((Math.random() - 0.5) * 0.5, 0.02, 0.9), spread: 0.4, count: 1, life: [4, 7], size: [0.9, 3], color: 0x8fa6b8, alpha: 0.13, jitter: 0.8 });
    },
  };
}
