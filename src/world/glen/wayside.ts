import { fieldTime, fieldNight } from './fields';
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
  const stone = finish('wall', 0xe9ddc8),
    slab = finish('cliff', 0xe1d7c6),
    beam = finish('w', 0xbf925f),
    gold = finish('', 0xd19c44),
    blue = finish('', 0x19355b),
    shadow = finish('', 0x281e16),
    plaster = finish('p', 0xfff3ce),
    red = finish('tile', 0xdbe2ce),
    shell = scallop();
  // Hand-blown panes catch a little blue sky during the day. Firelight
  // becomes visible through the glass as the sun falls.
  const panes = [0x4e5957, 0x574944, 0x364242, 0x635645].map((color, k) => {
    const m = new T.MeshStandardMaterial({ color, emissive: 0xf89944, emissiveIntensity: 0.016 + 0.021 * k, roughness: 0.21 });
    m.onBeforeCompile = (shader) => {
      shader.uniforms.glassNight = fieldNight;
      shader.fragmentShader =
        'uniform float glassNight;\n' +
        shader.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\ntotalEmissiveRadiance*=1.+glassNight*11.;',
        );
    };
    return m;
  });
  const glass = mulberry32(12234);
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
      for (const j of [-1, 0, 1])
        block(p, panes[Math.floor(glass() * 4)], x + i * 0.38, y + j * 0.421, z + 0.18, 0.325, 0.367, 0.025);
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
      block(p, beam, s * 1.24, e + 1.14, 4.22, 0.158, 3.18, 0.17).rotation.z = s * 0.8;
      block(p, beam, s * 2.91, 1.72, 4, 0.24, 3.6, 0.28);
      if (!toll) windowBay(p, s * 1.46, 4.97, 4.23);
      if (!toll || s > 0) windowBay(p, s * 1.48, 1.94, 4.02);
    }
    // Overlapping saddle tiles, individually pegged bargeboards and
    // projecting rafter tails catch the sun along the edge of each slope.
    for (let j = 0; j < 29; j++) {
      const cap = new T.Mesh(new T.CylinderGeometry(0.184, 0.222, 0.364, 9, 1, true, 0, Math.PI), roof);
      cap.rotation.x = -Math.PI / 2;
      cap.rotation.y = -Math.PI / 2;
      cap.position.set(0, e + 3.233, 4.59 - j * 0.33);
      p.add(cap);
    }
    for (const side of [-1, 1]) {
      for (let j = 0; j < 17; j++) {
        const z = -4.19 + j * 0.522;
        block(p, beam, side * 3.39, e - 0.269, z, 0.84, 0.132, 0.128).rotation.z = -side * 0.761;
      }
      for (let j = 0; j < 12; j++) {
        const x = 0.162 + 0.305 * j;
        block(p, beam, side * x, e + 3.168 - x * 0.952, 4.856, 0.326, 0.096, 0.103).rotation.z = -side * 0.761;
      }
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
  // Coaching yards share a carpentry tradition. Open bays face the road so
  // a carter can unload or leave a team under cover without blocking traffic.
  const iron = finish('', 0x392f27),
    lime = finish('wall', 0xd9d5bd),
    thatch = finish('w', 0xb78753);
  function rafters(p: T.Group, length: number, span: number, eave: number) {
    const a = 0.53,
      d = span * 0.5,
      len = d / Math.cos(a);
    for (const side of [-1, 1]) {
      const y = eave + d * Math.tan(a) * 0.5;
      block(p, red, 0, y, side * d * 0.5, length, 0.17, len + 0.12, 0, 1.86).rotation.x = a * side;
      block(p, beam, 0, eave - 0.09, side * d, length + 0.18, 0.24, 0.22);
      for (let x = -length * 0.5; x < length * 0.5 + 0.12; x += length / 14)
        block(p, beam, x, y - 0.14, side * d * 0.5, 0.134, 0.18, len + 0.25).rotation.x = a * side;
      // overlapping eaves and verge tiles cast a fine broken shadow line
      for (let j = 0; j < Math.floor(length * 3.4); j++)
        block(p, red, -length * 0.5 + 0.14 + j * 0.294, eave + 0.055 + rand() * 0.024, side * d, 0.281, 0.091, 0.43).rotation.x =
          a * side;
    }
    block(p, beam, 0, eave + d * Math.tan(a), 0, length + 0.2, 0.27, 0.26, 0.044);
  }
  function post(p: T.Group, x: number, z: number, h: number) {
    block(p, beam, x, h / 2, z, 0.275, h + 0.21, 0.273, 0.025);
    block(p, lime, x, 0.26, z, 0.47, 1.03, 0.46, 0.033);
    block(p, slab, x, 0.735, z, 0.51, 0.16, 0.54, 0.02);
    solid(p, x, h / 2, z, 0.34, h, 0.34);
    for (const dy of [0.94, h - 0.35]) block(p, iron, x, dy, z, 0.29, 0.073, 0.29);
  }
  function logStack(p: T.Group, x: number, z: number) {
    for (let row = 0; row < 7; row++)
      for (let j = 0; j < 8 - row * 0.55; j++) {
        const l = 0.73 + rand() * 0.39;
        const log = new T.Mesh(new T.CylinderGeometry(0.107, 0.128, l, 9), finish('bark', 0xc59c75));
        log.position.set(x + j * 0.257 + row * 0.072, 0.125 + row * 0.214, z);
        log.rotation.set(Math.PI / 2, rand() * 0.061, rand() * 0.061);
        p.add(log);
        const cut = new T.Mesh(new T.CircleGeometry(0.097, 9), thatch);
        cut.position.copy(log.position);
        cut.position.z += l / 2 + 0.008;
        p.add(cut);
      }
    solid(p, x + 1, 0.66, z, 2, 1.32, 0.94);
  }
  function smithy(x: number, z: number, yaw: number) {
    const p = place(x, z, yaw),
      eave = 3.73;
    rafters(p, 8.66, 6.38, eave);
    for (const side of [-1, 1])
      for (const j of [-1, 1]) {
        post(p, side * 3.63, j * 2.54, 3.84);
        block(p, beam, side * 3.035, 3.142, j * 2.54, 0.18, 1.88, 0.208).rotation.z = side * 0.724;
      }
    for (const j of [-1, 1]) block(p, beam, 0, 3.77, j * 2.54, 7.89, 0.25, 0.3);
    block(p, lime, 0, 1.52, -2.58, 7.5, 4.16, 0.44);
    solid(p, 0, 1.52, -2.58, 7.5, 4.16, 0.44);
    for (let k = 0; k < 5; k++) block(p, beam, -3 + k * 1.5, 1.94, -2.32, 0.146, 3.89, 0.15);
    // A flared stone hood over a deeply recessed, coal-fired hearth.
    block(p, lime, -1, 0.34, -1.62, 2.82, 1.16, 1.94, 0.087);
    block(p, shadow, -1, 1.62, -2.12, 2.04, 1.59, 0.22);
    for (const s of [-1, 1]) block(p, lime, -1 + s * 1.17, 1.53, -1.73, 0.46, 1.74, 1.37, 0.06);
    for (let j = 0; j < 9; j++) block(p, lime, -1, 2.24 + j * 0.182, -1.59, 2.97 - j * 0.225, 0.2, 1.93 - j * 0.124);
    block(p, lime, -1, 5.16, -1.59, 1.16, 3.04, 0.96);
    for (const dy of [6.31, 6.66]) block(p, slab, -1, dy, -1.59, 1.33, 0.164, 1.14, 0.033);
    solid(p, -1, 1.5, -1.62, 2.82, 3, 1.94);
    // Bank the fire under a crust of dark clinker. Small gaps expose the
    // hotter material below, especially at the air inlet in the centre.
    const coal = new T.MeshStandardMaterial({ color: 0x431808, emissive: 0xff4709, emissiveIntensity: 0.93 });
    const coke = new T.MeshStandardMaterial({ color: 0x261e1b, roughness: 1 });
    const bank = mulberry32(720);
    block(p, coal, -1, 0.941, -1.47, 1.53, 0.044, 0.92);
    for (let i = -9; i <= 9; i++)
      for (let j = -5; j <= 5; j++) {
        const dist = Math.hypot(i / 10, j / 6);
        const ember = new T.Mesh(new T.IcosahedronGeometry(0.049 + 0.042 * bank(), 0), bank() > 0.77 + dist * 0.17 ? coal : coke);
        ember.position.set(
          -1 + i * 0.089 + 0.032 * bank(),
          0.955 + 0.155 * Math.max(0, 1 - dist) + 0.047 * bank(),
          -1.46 + j * 0.093 + 0.025 * bank(),
        );
        ember.scale.set(1, 0.43 + 0.38 * bank(), 0.81);
        ember.rotation.set(bank(), bank() * 6, bank() - 0.5);
        p.add(ember);
      }
    for (let j = -4; j <= 4; j++) block(p, iron, -1 + j * 0.203, 0.999, -0.852, 0.034, 0.149, 0.035);
    block(p, iron, -1, 1.064, -0.852, 1.83, 0.026, 0.04);
    // Fit the forged horn, heel and waist to a banded oak stump.
    const stump = new T.Mesh(new T.CylinderGeometry(0.29, 0.4, 0.68, 13), finish('bark', 0xad8454));
    stump.position.set(-0.86, 0.34, 0.6);
    p.add(stump);
    block(p, iron, -0.86, 0.71, 0.6, 0.45, 0.13, 0.31, 0.026);
    block(p, iron, -0.86, 0.823, 0.6, 0.239, 0.226, 0.236, 0.04);
    block(p, iron, -0.82, 0.978, 0.6, 0.7, 0.169, 0.26, 0.024);
    const horn = new T.Mesh(new T.ConeGeometry(0.109, 0.36, 14), iron);
    horn.position.set(-1.33, 0.975, 0.6);
    horn.rotation.z = Math.PI / 2;
    p.add(horn);
    solid(p, -0.87, 0.51, 0.6, 0.75, 1.04, 0.64);
    for (let k = 0; k < 8; k++) {
      const shoe = new T.Mesh(new T.TorusGeometry(0.111, 0.024, 6, 20, 4.52), iron);
      shoe.rotation.z = 2.48;
      shoe.position.set(0.8 + 0.32 * k, 2.135, -2.21);
      p.add(shoe);
      block(p, beam, 0.8 + 0.32 * k, 2.234, -2.29, 0.038, 0.045, 0.33);
    }
    logStack(p, 1.22, -1.43);
    // A smith's hammer laid across the anvil, and a hot workpiece
    // between the jaws of the tongs at the front lip of the fire.
    block(p, iron, -0.718, 1.126, 0.59, 0.137, 0.133, 0.282, 0.018);
    block(p, thatch, -0.995, 1.12, 0.59, 0.61, 0.057, 0.051, 0.012);
    for (const i of [-1, 1]) {
      block(p, iron, -1 + i * 0.057, 1.096, -0.68, 0.026, 0.026, 0.848).rotation.y = i * 0.165;
      block(p, iron, -1 - i * 0.031, 1.096, -1.171, 0.024, 0.031, 0.186).rotation.y = i * 0.21;
    }
    block(p, coal, -1, 1.103, -1.335, 0.058, 0.042, 0.327);
    // Apply the short-range firelight only to the smithy. StaticBatch
    // bakes world coordinates into these vertices before drawing them.
    const hearth = new V(-1, 1.38, -1.278).applyQuaternion(p.quaternion).add(p.position);
    const warmed = new Map<T.Material, T.Material>();
    p.traverse((o) => {
      if (!(o instanceof T.Mesh)) return;
      const base = o.material as T.MeshStandardMaterial;
      if (!warmed.has(base)) {
        const m = base.clone();
        m.onBeforeCompile = (shader) => {
          shader.uniforms.hearth = { value: hearth };
          shader.uniforms.coalClock = fieldTime;
          shader.vertexShader =
            'varying vec3 firePos;\n' +
            shader.vertexShader.replace(
              '#include <begin_vertex>',
              `#include <begin_vertex>
          firePos=position;`,
            );
          shader.fragmentShader =
            'varying vec3 firePos;uniform vec3 hearth;uniform float coalClock;\n' +
            shader.fragmentShader.replace(
              '#include <emissivemap_fragment>',
              `#include <emissivemap_fragment>
          vec3 toHearth=hearth-firePos;
          float d2=dot(toHearth,toHearth);
          float flicker=.92+.097*sin(coalClock*7.6)+.077*sin(coalClock*14.61+sin(coalClock*3.57));
          float facing=max(0.,dot(normal,mat3(viewMatrix)*toHearth)*inversesqrt(d2+.001));
          float warm=(.26+.74*facing)*(1.-smoothstep(4.,12.,d2))/(.22+d2);
          totalEmissiveRadiance*=flicker;
          totalEmissiveRadiance+=vec3(2.32,.58,.075)*warm*flicker*(.043+diffuseColor.rgb);`,
            );
        };
        warmed.set(base, m);
      }
      o.material = warmed.get(base)!;
    });
    smoke(p, -1, 6.78, -1.61);
  }
  function smoke(p: T.Group, x: number, y: number, z: number) {
    const plume = new T.BufferGeometry(),
      v = [];
    for (let j = 0; j < 47; j++) v.push(rand(), rand(), rand());
    plume.setAttribute('position', new T.Float32BufferAttribute(v, 3));
    plume.boundingSphere = new T.Sphere(new V(2, 3, 0), 8);
    const mist = new T.Points(
      plume,
      new T.ShaderMaterial({
        uniforms: { clock: fieldTime, night: fieldNight },
        transparent: true,
        depthWrite: false,
        vertexShader: `uniform float clock;varying float alpha;
      void main(){
        float life=fract(position.x+clock*.16);
        vec3 s=vec3(life*life*4.+life*(position.y-.5)*2.,life*6.,sin(life*7.)*.3+(position.z-.5)*life*2.);
        vec4 mv=modelViewMatrix*vec4(s,1.);
        alpha=(1.-life)*.103;gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp((.72+2.1*life)*600./max(-mv.z,.1),1.,183.);
      }`,
        fragmentShader: `uniform float night; varying float alpha;
      void main(){
        float a=1.-smoothstep(.04,.5,length(gl_PointCoord-.5));
        gl_FragColor=vec4(vec3(.43,.395,.351)*(1.-.84*night),alpha*a*a);
        #include <colorspace_fragment>
      }`,
      }),
    );
    mist.position.copy(new V(x, y, z).applyQuaternion(p.quaternion).add(p.position));
    parent.add(mist);
  }
  smithy(304, 81.1, Math.PI - 0.24);
  smithy(631, 85, -0.09);
  const millWing = place(614.35, 84.98, 0.043);
  gable(millWing, false);
  smoke(millWing, -2, 10.78, -1.68);
  smoke(wing, -2, 10.78, -1.68);
  const canopy = place(605, 86.4, 0.043);
  rafters(canopy, 11.3, 4.18, 3.59);
  for (const i of [-5.05, -1.91, 1.87, 5.05]) {
    post(canopy, i, 1.48, 3.65);
    for (const sign of [-1, 1])
      if (Math.abs(i - sign * 0.61) < 5.05)
        block(canopy, beam, i - sign * 0.54, 3.17, 1.49, 0.164, 1.54, 0.181).rotation.z = sign * 0.81;
  }
  block(canopy, beam, 0, 3.68, 1.48, 10.95, 0.25, 0.22);
  logStack(canopy, -4.63, 0.06);
  const annex = place(1396.52, 92.44, 0.04);
  rafters(annex, 6.04, 7.77, 3.04);
  block(annex, lime, 0, 1.21, 0, 5.61, 3.75, 6.93);
  solid(annex, 0, 1.5, 0, 5.61, 3.15, 6.93);
  logStack(annex, -2.65, 3.89);
  for (let j = 0; j < 4; j++) block(annex, beam, -2.65 + j * 1.76, 1.55, 3.47, 0.192, 3.09, 0.22);
  // The provisioner hangs the coach-road shell above the corner of the porch.
  block(canopy, beam, 4.98, 3.25, 2.46, 0.13, 0.16, 2.21);
  for (const i of [-1, 1]) block(canopy, iron, 4.98, 3.04, 2.95 + i * 0.43, 0.039, 0.48, 0.04);
  const board = new T.Group();
  canopy.add(board);
  board.position.set(4.98, 2.37, 2.94);
  board.rotation.y = -1.265;
  block(board, thatch, 0, 0, 0, 1.13, 1.12, 0.122, 0.036);
  crest(board, 0, 0, 0.063, 1.018);
  // Trailing vines at the window sills, rooted along the exposed mortar joints.
  const leaf = finish('moss', 0x95ae4d);
  for (const p of [wing, millWing, toll]) {
    for (let vine = 0; vine < 9; vine++) {
      const x = vine % 2 ? 2.7 : -2.73,
        h = 1.58 + rand() * 3.9;
      for (let i = 0; i < 45; i++) {
        const t = i / 45;
        const sprig = new T.Mesh(new T.IcosahedronGeometry(0.097 + rand() * 0.081, 0), leaf);
        sprig.scale.set(1.35, 0.64, 0.82);
        sprig.rotation.z = rand() - 0.5;
        sprig.position.set(x + 0.31 * Math.sin(9 * t + vine) + 0.23 * (rand() - 0.5), h * t, 4.12 + (h * t > 3.35 ? 0.16 : 0));
        p.add(sprig);
      }
    }
  }
  const batch = new StaticBatch();
  batch.addObject(g);
  batch.build(parent, 90);
}
