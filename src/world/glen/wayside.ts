// Furniture used by both the approach to Lantern Narrows and the coach yard.
import * as T from 'three';
import { block, finish } from './masonry';
import { StaticBatch } from '../cityKit';
import { surveyHeightAt as ground } from '../terrainHeight';
import { physics } from '../../physics/physics';
import { roadZ } from './country';
import { mulberry32 } from '../../core/math';
const V = T.Vector3;

// Gilded scallop on indigo enamel. The same device is cut into the mile posts.
function scallop() {
  const page = document.createElement('canvas');
  page.width = page.height = 384;
  const c = page.getContext('2d')!;
  c.fillStyle = '#132a46';
  c.fillRect(0, 0, 384, 384);
  c.strokeStyle = '#cca65a';
  c.lineWidth = 5;
  c.strokeRect(11, 11, 362, 362);
  c.lineWidth = 2;
  c.strokeRect(20, 20, 344, 344);
  c.translate(192, 285);
  for (let k = -5; k <= 5; k++) {
    c.save();
    c.rotate(k * 0.21);
    const l = 206 - k * k * 2.5;
    c.fillStyle = k % 2 ? '#ffd876' : '#edbc59';
    c.beginPath();
    c.moveTo(0, 9);
    c.lineTo(-l * 0.094, 12 - l);
    c.quadraticCurveTo(0, -l - 18, l * 0.094, 12 - l);
    c.fill();
    c.restore();
  }
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(0, 10);
    c.lineTo(84 * s, 10);
    c.lineTo(78 * s, -32);
    c.fill();
  }
  const map = new T.CanvasTexture(page);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return new T.MeshStandardMaterial({ map, roughness: 0.58 });
}

export function dressTradeRoute(parent: T.Group) {
  const g = new T.Group(),
    rand = mulberry32(912);
  const stone = finish('s', 0xffecd4),
    slab = finish('rock', 0xfff5dd),
    beam = finish('w', 0xbf925f),
    gold = finish('', 0xd19c44),
    blue = finish('', 0x19355b),
    shadow = finish('', 0x281e16),
    plaster = finish('p', 0xfff3ce),
    red = finish('tile', 0xdbe2ce),
    shell = scallop();
  const lit = new T.MeshStandardMaterial({ color: 0xd39c4a, emissive: 0xb25917, roughness: 0.4 });
  function place(x: number, z: number, angle = 0) {
    const p = new T.Group();
    p.position.set(x, ground(x, z), z);
    p.rotation.y = angle;
    g.add(p);
    return p;
  }
  function solid(p: T.Group, x: number, y: number, z: number, w: number, h: number, d: number) {
    physics.addBox(new V(x, y, z).applyQuaternion(p.quaternion).add(p.position), new V(w / 2, h / 2, d / 2), p.quaternion);
  }
  function crest(p: T.Group, x: number, y: number, z: number, size: number) {
    const sign = new T.Mesh(new T.PlaneGeometry(size, size), shell);
    sign.position.set(x, y, z);
    p.add(sign);
  }
  function verge(x: number, offset: number) {
    const m = (roadZ(x + 1) - roadZ(x - 1)) * 0.5,
      k = offset / Math.hypot(1, m);
    return place(x - m * k, roadZ(x) + k, -Math.atan(m));
  }
  for (const x of [212, 297, 437, 558, 706, 767, 875, 1028, 1160, 1285, 1437, 1588, 1730, 1854, 1981, 2102, 2229, 2341, 2465]) {
    const p = verge(x, 5.43);
    p.rotation.y -= Math.PI / 2;
    block(p, stone, 0, 0.62, 0, 0.67, 1.59, 0.54, 0.075);
    block(p, blue, 0, 1.12, 0, 0.683, 0.123, 0.56);
    block(p, slab, 0, 1.38, 0, 0.714, 0.216, 0.588, 0.078);
    crest(p, 0, 0.78, 0.273, 0.43);
    solid(p, 0, 0.65, 0, 0.65, 1.54, 0.54);
  }
  // The road sits on a raised bed. Follow its changing camber section by section.
  for (const [start, end, s, height] of [
    [245, 336, -1, 1.26],
    [270, 320, 1, 0.16],
    [710, 772, 1, 0.58],
    [872, 933, -1, 1.08],
    [950, 1006, 1, 0.77],
    [1220, 1296, -1, 0.89],
    [1355, 1412, 1, 0.25],
    [1665, 1742, 1, 1.27],
    [1918, 2010, -1, 0.87],
    [2128, 2220, 1, 0.78],
    [2352, 2429, -1, 0.93],
  ]) {
    for (let x = start; x < end; x += 3) {
      const p = verge(x, s * (height > 0.4 ? 5.99 : 4.6));
      const len = 3 / Math.cos(p.rotation.y),
        dir = new V(1, 0, 0).applyQuaternion(p.quaternion);
      const { x: a, z: b } = p.position;
      const slope = (ground(a + dir.x, b + dir.z) - ground(a - dir.x, b - dir.z)) * 0.5;
      const run = new T.Group();
      p.add(run);
      run.rotation.z = Math.atan(slope);
      block(run, stone, 0, (height - 0.61) * 0.5, 0, len + 0.2, height + 0.45, 0.52);
      for (let i = 0; i < 4; i++)
        block(
          run,
          rand() > 0.3 ? slab : stone,
          ((i - 1.5) * len) / 4,
          height - 0.094 + rand() * 0.033,
          0,
          len / 4 - 0.012,
          0.205,
          0.62,
          0,
          1.6,
        ).rotation.y = (rand() - 0.5) * 0.07;
      if (height > 0.4) solid(p, 0, height * 0.4, 0, len, height * 1.12, 0.56);
    }
  }
  function windowBay(p: T.Group, x: number, y: number, z: number) {
    block(p, beam, x, y, z, 1.51, 1.66, 0.24);
    block(p, shadow, x, y, z + 0.13, 1.27, 1.4, 0.085);
    for (const i of [-1, 0, 1])
      for (const j of [-1, 0, 1]) block(p, lit, x + i * 0.38, y + j * 0.421, z + 0.18, 0.325, 0.367, 0.025);
    block(p, slab, x, y - 0.84, z + 0.07, 1.76, 0.125, 0.42);
    for (const s of [-1, 1]) {
      block(p, beam, x + s * 0.99, y, z, 0.42, 1.45, 0.13);
      for (const j of [-1, 1]) block(p, shadow, x + s * 0.99, y + j * 0.46, z + 0.072, 0.42, 0.055, 0.044);
    }
  }
  function gable(p: T.Group, toll: boolean) {
    const e = toll ? 4.05 : 6.52,
      roof = toll ? finish('slate', 0xbfc0c2) : red;
    block(p, stone, 0, 1.17, 0, 6, 4.66, 8);
    // Side returns of the jetty, with a window, head rail and braces in each bay.
    for (const side of [-1, 1]) {
      const face = new T.Group();
      p.add(face);
      face.rotation.y = (side * Math.PI) / 2;
      block(face, beam, 0, 3.46, 3.14, 8.48, 0.26, 0.28);
      for (const j of [-1, 1]) {
        const y = toll ? 1.92 : 4.97;
        windowBay(face, j * 1.96, y, toll ? 3.045 : 3.19);
        if (!toll) block(face, beam, j * 2.01, 2.94, 3.21, 0.2, 1.04, 0.21).rotation.x = 0.41;
      }
      for (const a of [-4, 0, 4]) block(face, beam, a, e * 0.5, 3.11, 0.2, e, 0.26);
    }
    block(p, plaster, 0, (3.44 + e) / 2, 0, 6.34, e - 3.44, 8.33);
    solid(p, 0, e * 0.5, 0, 6, e, 8);
    for (let i = 0; i < 25; i++) block(p, plaster, 0, e + 0.06 + i * 0.12, 0, (25 - i) * 0.25, 0.124, 8.28);
    for (const y of [3.45, e]) block(p, beam, 0, y, 4.16, 6.55, 0.24, 0.26);
    for (let i = -3; i <= 3; i++) {
      const h = e - 3.48 + (3 - Math.abs(i)) * 0.94;
      block(p, beam, i, 3.47 + h * 0.5, 4.17, 0.16, h, 0.18);
    }
    for (const s of [-1, 1]) {
      block(p, roof, s * 1.8, e + 1.46, 0, 5.24, 0.24, 9.4, 0, 2.1).rotation.z = -s * 0.761;
      block(p, beam, s * 1.82, e + 1.46, 4.71, 5.26, 0.28, 0.24).rotation.z = -s * 0.761;
      block(p, beam, s * 3.56, e - 0.31, 0, 0.22, 0.22, 9.51);
      block(p, beam, s * 1.24, e + 1.14, 4.22, 0.158, 3.18, 0.17).rotation.z = -s * 0.8;
      block(p, beam, s * 2.91, 1.72, 4, 0.24, 3.6, 0.28);
      if (!toll) windowBay(p, s * 1.46, 4.97, 4.23);
      if (!toll || s > 0) windowBay(p, s * 1.48, 1.94, 4.02);
    }
    block(p, stone, -2, e + 1.08, -1.68, 0.94, 6, 0.93);
    for (const dy of [3.61, 4.12]) block(p, slab, -2, e + dy, -1.68, 1.18, 0.19, 1.17);
    block(p, beam, 0, e + 3.16, 0, 0.26, 0.26, 9.6);
  }
  const toll = place(754, 99, -0.1);
  gable(toll, true);
  block(toll, beam, -1.3, 1.31, 4.05, 1.79, 2.67, 0.19);
  for (let j = 0; j < 8; j++) block(toll, finish('o', 0xd8ab76), -1.93 + j * 0.18, 1.2, 4.16, 0.17, 2.4, 0.05);
  for (const x of [-2.61, 0.04]) {
    block(toll, beam, x, 1.54, 5.8, 0.21, 3.28, 0.21);
    solid(toll, x, 1.54, 5.8, 0.21, 3.28, 0.21);
  }
  block(toll, red, -1.3, 3.24, 5.05, 3.54, 0.19, 2.9).rotation.x = 0.31;
  block(toll, beam, 2.93, 4.03, 5.03, 0.14, 8.08, 0.14);
  block(toll, beam, 3.78, 7.63, 5.03, 2.14, 0.108, 0.112);
  block(toll, blue, 3.81, 6.19, 5.03, 1.54, 2.83, 0.046);
  crest(toll, 3.81, 6.22, 5.06, 1.53);
  block(toll, gold, 3.81, 4.86, 5.03, 1.55, 0.083, 0.061);
  // The new wing is east of the playable tavern door.
  const wing = place(1390.1, 92.6, 0.04);
  gable(wing, false);
  const yard = place(1371.1, 96);
  for (const s of [-1, 1]) {
    const x = 3.16 * s;
    block(yard, beam, x, 2.51, 0, 0.43, 5.08, 0.43, 0.028);
    block(yard, stone, x, 0.56, 0, 0.89, 1.69, 0.89, 0.064);
    block(yard, slab, x, 1.38, 0, 0.98, 0.16, 0.98, 0.023);
    solid(yard, x, 2.53, 0, 0.84, 5.12, 0.84);
    block(yard, beam, s * 2.41, 4.14, 0, 0.26, 2.31, 0.31).rotation.z = s * 0.74;
    block(yard, red, 0, 5.56, s * 0.57, 7.57, 0.18, 1.43).rotation.x = s * 0.59;
  }
  block(yard, beam, 0, 5, 0, 7.49, 0.38, 0.59);
  block(yard, beam, 0, 6, 0, 7.58, 0.16, 0.17);
  const inn = place(1381.53, 92, 0.04);
  for (const s of [-1, 1]) {
    block(inn, beam, s * 1.54, 1.68, 1.63, 0.25, 3.41, 0.27, 0.021);
    solid(inn, s * 1.54, 1.68, 1.63, 0.25, 3.41, 0.27);
    block(inn, beam, s * 1.11, 2.91, 1.63, 0.16, 1.35, 0.2).rotation.z = s * 0.83;
    block(inn, red, s * 0.98, 3.74, 0.67, 2.53, 0.18, 3.24).rotation.z = -s * 0.64;
    block(inn, beam, s * 0.98, 3.72, 2.29, 2.53, 0.21, 0.22).rotation.z = -s * 0.64;
  }
  block(inn, beam, 0, 3.32, 1.62, 3.88, 0.19, 0.25);
  for (let i = 0; i < 3; i++) block(inn, slab, 0, i * 0.17, 0.92 - i * 0.39, 2.46, 0.34, 0.45, 0.023);
  block(inn, beam, 3.05, 4.31, 0.68, 0.15, 0.14, 2.73);
  for (const k of [-1, 1]) block(inn, shadow, 3.05, 4.1, 1.29 + k * 0.51, 0.035, 0.47, 0.035);
  block(inn, beam, 3.05, 3.26, 1.29, 0.15, 1.27, 1.29, 0.034);
  for (const s of [-1, 1]) {
    const plaque = new T.Group();
    inn.add(plaque);
    plaque.position.set(3.05, 3.26, 1.29);
    plaque.rotation.y = (s * Math.PI) / 2;
    crest(plaque, 0, 0, 0.078, 1.12);
  }
  const trough = place(1377, 97);
  block(trough, stone, 0, 0.34, 0, 3.18, 0.87, 1.13, 0.09);
  block(trough, finish('', 0x427574), 0, 0.79, 0, 2.95, 0.031, 0.83);
  for (const s of [-1, 1]) {
    block(trough, slab, 0, 0.83, s * 0.515, 3.27, 0.22, 0.19, 0.02);
    block(trough, slab, s * 1.529, 0.83, 0, 0.19, 0.22, 0.91, 0.02);
  }
  solid(trough, 0, 0.42, 0, 3.21, 0.96, 1.12);
  // Oak cases waiting for collection. Keep the stable entrance and hitch rail accessible.
  for (const [x, z, angle, n] of [
    [1375.35, 96, 0.13, 2],
    [1386.9, 97.64, -0.2, 1],
    [1365.9, 95.41, -0.16, 3],
    [757.2, 104.1, 0.36, 2],
  ]) {
    const casework = place(x, z, angle);
    for (let j = 0; j < n; j++) {
      const y = j * 0.72 + 0.365;
      for (let i = 0; i < 4; i++) block(casework, beam, 0, y + (i - 1.5) * 0.164, 0, 0.94, 0.155, 0.81);
      for (const sign of [-1, 1]) {
        block(casework, shadow, sign * 0.329, y, 0, 0.049, 0.705, 0.837);
        for (const side of [-1, 1]) block(casework, beam, 0.46 * sign, y, 0.387 * side, 0.079, 0.724, 0.121);
      }
    }
    solid(casework, 0, n * 0.36, 0, 1, n * 0.72, 0.84);
  }
  const batch = new StaticBatch();
  batch.addObject(g);
  batch.build(parent, 90);
}
