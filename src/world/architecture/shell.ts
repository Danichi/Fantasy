import * as T from 'three';
import { Kit, V, pi, oak, dark, honey, gold, iron } from './kit';
import { story as H } from './walk';
function door(k: Kit, z: number, width: number, open: boolean, baseY = 0) {
  const p = k.plot;
  const leaves = z > 0 && (p.kind === 'merchant' || p.kind === 'inn') ? [1, -1] : [1];
  const pair = leaves.map((sign) => {
    const span = width / leaves.length;
    const hinge = new T.Group();
    hinge.position.set((-sign * width) / 2, baseY + 0.01, z);
    hinge.rotation.y = (sign < 0 ? pi : 0) + (open ? sign * 1.61 : 0);
    p.root.add(hinge);
    const leaf = new Kit(k.lib, p, hinge),
      n = Math.ceil(span / 0.19);
    for (let j = 0; j < n; j++)
      leaf.box(
        'wood',
        p.kind === 'cottage' ? 0x8ca778 : oak,
        ((j + 0.5) * span) / n,
        1.13,
        0,
        span / n - 0.003,
        2.26,
        0.085,
      );
    for (const y of [0.28, 1.93])
      for (const s of [-1, 1]) {
        leaf.box('metal', iron, span * 0.38, y, 0.053 * s, span * 0.76, 0.09, 0.024);
        for (let i = 0; i < 5; i++)
          leaf.put('ball', 'metal', gold, 0.06 + i * span * 0.16, y, 0.068 * s, 0.031, 0.031, 0.031);
      }
    for (const s of [-1, 1]) {
      leaf.box('metal', iron, span - 0.16, 1.1, s * 0.051, 0.11, 0.24, 0.03);
      leaf.put('ring', 'metal', gold, span - 0.16, 1.06, s * 0.097, 0.14, 0.14, 0.2);
    }
    leaf.flush();
    const entry = { hinge, width: span, open, angle: sign * 1.61, base: sign < 0 ? pi : 0 };
    p.doors.push(entry);
    return entry;
  });
  p.action(
    0,
    baseY + 1.13,
    z,
    () => (pair[0].open ? 'Close door' : 'Open door'),
    (eye) => {
      const side = p.local(eye.x, eye.z)[1] > z ? 1 : -1;
      for (const entry of pair) {
        if (!entry.open) entry.angle = (entry.base ? -1 : 1) * side * 1.61;
        entry.open = !entry.open;
      }
      return '';
    },
  );
  for (const s of [-1, 1]) k.box('wood', dark, s * (width / 2 + 0.105), baseY + 1.17, z, 0.2, 2.34, 0.39);
  k.box('wood', oak, 0, baseY + 2.41, z, width + 0.62, 0.23, 0.4);
  k.box('stone', 0xead8b8, 0, baseY + 0.012, z, width, 0.052, 0.43);
}
function windowBay(k: Kit, x: number, y: number, z: number, side: boolean, shutter: boolean) {
  const angle = side ? pi / 2 : 0;
  function part(mat: string, c: number, u: number, v: number, w: number, h: number, d: number, t = 0) {
    k.box(mat, c, x + (side ? t : u), y + v, z + (side ? u : t), w, h, d, 0, angle);
  }
  part('wood', honey, 0, -0.79, 1.81, 0.065, 0.54);
  part('wood', oak, 0, 0.815, 1.79, 0.055, 0.46);
  part('glass', 0x9cc7cf, 0, 0, 1.4, 1.5, 0.025);
  for (const s of [-1, 1]) {
    part('wood', dark, 0.71 * s, 0, 0.115, 1.61, 0.32);
    part('wood', oak, 0, 0.74 * s, 1.65, 0.11, 0.41);
    if (shutter) {
      const out = Math.sign(z);
      for (let j = -1; j <= 1; j++)
        part(
          'wood',
          [0xa4c6a1, 0xb0d1b8, 0x98bca1][j + 1],
          s * (1.1 + j * 0.213),
          0,
          0.206,
          1.47,
          0.081,
          out * 0.21,
        );
      for (const a of [-0.49, 0.49]) {
        part('wood', 0xb1c6a1, s * 1.1, a, 0.636, 0.108, 0.04, out * 0.27);
        part('metal', iron, s * 1.06, a, 0.58, 0.046, 0.035, out * 0.304);
        for (const u of [0.84, 1.05, 1.28])
          k.put('ball', 'metal', 0xd1a068, x + s * u, y + a, z + out * 0.323, 0.033, 0.033, 0.021);
      }
      part('wood', honey, s * 0.57, -0.874, 0.107, 0.23, 0.45);
    }
  }
  for (let i = -1; i <= 1; i++) {
    part('wood', dark, 0.34 * i, 0, i ? 0.035 : 0.078, 1.47, 0.075);
    part('wood', dark, 0, 0.35 * i, 1.4, 0.038, 0.07);
  }
}
function wall(k: Kit, side: boolean, s: number, floor: number, frontDoor: number) {
  const p = k.plot,
    L = side ? p.d : p.w,
    Z = (side ? p.w : p.d) * s,
    y = floor * H;
  const timber = p.kind === 'inn' ? 0x986340 : oak;
  function fill(
    a: number,
    b: number,
    low: number,
    high: number,
    mat = 'wall',
    c = 0xffe2b8,
    depth = 0.24,
    offset = 0,
  ) {
    if (b - a < 0.001) return;
    const x = (a + b) / 2;
    k.box(
      mat,
      c,
      side ? Z + offset : x,
      y + (low + high) / 2,
      side ? x : Z + offset,
      side ? depth : b - a,
      high - low,
      side ? b - a : depth,
    );
  }
  function solid(a: number, b: number) {
    p.block(side ? Z : (a + b) / 2, side ? (a + b) / 2 : Z, side ? 0.25 : b - a, side ? b - a : 0.25, y, H);
  }
  const gap = frontDoor / 2;
  if (!side && s < 0 && floor === 0 && p.kind !== 'merchant') {
    fill(-L, -gap, 0, H);
    fill(gap, L, 0, H);
    fill(-gap, gap, 2.29, H);
    solid(-L, -gap);
    solid(gap, L);
    door(k, Z, frontDoor, false);
    fill(-L, L, H - 0.21, H, 'wood', dark, 0.37);
    return;
  }
  const windows = side ? [-L * 0.56, L * 0.56] : [-L * 0.63, L * 0.63];
  if (floor > 0 && !side && !gap) windows.splice(1, 0, 0);
  let last = -L;
  for (const u of windows) {
    if (last < 0 && u > 0 && gap) {
      fill(last, -gap, 0, H);
      fill(-gap, gap, 2.29, H);
      last = gap;
    }
    fill(last, u - 0.71, 0, H);
    fill(u - 0.71, u + 0.71, 0, 0.96);
    fill(u - 0.71, u + 0.71, 2.46, H);
    windowBay(k, side ? Z : u, y + 1.71, side ? u : Z, side, !side && p.kind === 'cottage');
    last = u + 0.71;
  }
  fill(last, L, 0, H);
  if (gap) {
    solid(-L, -gap);
    solid(gap, L);
    door(k, Z, frontDoor, s === 1 && p.kind !== 'merchant' && floor === 0, y);
  } else solid(-L, L);
  for (const sign of [-1, 1]) {
    fill(sign < 0 ? -L : gap, sign < 0 ? -gap : L, 0, 0.46, 'stone', 0xd0b89a, 0.35);
    fill(sign < 0 ? -L : gap, sign < 0 ? -gap : L, 0.46, 0.56, 'wood', dark, 0.31);
    for (const t of [L, L * 0.37]) fill(t * sign - 0.097, t * sign + 0.097, 0, H, 'wood', timber, 0.36);
    for (const t of [L, L * 0.37])
      for (const level of [0.52, 2.66, 3.22]) {
        const plane = Z + s * (level > 3 ? 0.195 : 0.18);
        k.put(
          'rod',
          'wood',
          honey,
          side ? plane : t * sign,
          y + level,
          side ? t * sign : plane,
          0.049,
          0.028,
          0.049,
          side ? 0 : pi / 2,
          0,
          side ? pi / 2 : 0,
        );
      }
    const point = (u: number, v: number) => (side ? new V(Z + s * 0.15, y + v, u) : new V(u, y + v, Z + s * 0.15));
    k.beam(point(sign * (L - 0.08), 1.97), point(sign * (L - 1.21), 3.14), 0.142, timber);
    for (let i = 0; i < Math.floor((L - gap) / 0.66); i++) {
      const a = gap + 0.35 + i * 0.66;
      fill(a * sign - 0.319, a * sign + 0.319, 0.06, 0.39, 'stone', 0xd2b999, 0.14, 0.15 * s);
    }
  }
  fill(-L - 0.19, L + 0.19, H - 0.23, H, 'wood', dark, 0.39);
  fill(-L - 0.15, L + 0.15, 2.61, 2.725, 'wood', timber, 0.32);
}
function rail(k: Kit, x: number, y: number, z: number, w: number, d: number) {
  const along = w > d,
    len = Math.max(w, d);
  k.plot.block(x, z, w, d, y, 1);
  for (const h of [0.1, 0.98]) k.box('wood', oak, x, y + h, z, w, 0.109, d);
  for (let i = 0; i <= Math.ceil(len / 0.23); i++) {
    const u = len * (i / Math.ceil(len / 0.23) - 0.5);
    k.put('rod', 'wood', honey, x + (along ? u : 0), y + 0.55, z + (along ? 0 : u), 0.068, 0.84, 0.068);
  }
}
function stairs(k: Kit, level: number) {
  const p = k.plot,
    w = p.w,
    d = p.d,
    y = H * level,
    top = y + H,
    sign = level ? 1 : -1,
    x = sign * (w - 1.12);
  p.stairs.push({ x, y });
  for (let i = 0; i < 18; i++) {
    const h = (H * (i + 1)) / 18,
      z = 2.25 - (i + 0.5) * 0.25;
    k.box('wood', oak, x, y + h - 0.11, z, 1.75, 0.21, 0.27);
    k.box('wood', honey, x, y + h - 0.027, z, 1.82, 0.055, 0.3);
    if (i % 2 === 0) k.put('rod', 'wood', dark, x - sign * 0.84, y + h + 0.46, z, 0.075, 0.96, 0.075);
  }
  for (const s of [-1, 1]) {
    k.beam(new V(x + s * 0.835, y + 0.98, 2.25), new V(x + s * 0.835, top + 0.98, -2.25), 0.098, oak);
    k.beam(new V(x + s * 0.803, y - 0.14, 2.25), new V(x + s * 0.803, top - 0.14, -2.25), 0.14, dark);
  }
  p.block(x - sign * 0.86, 0, 0.11, 4.54, y, H + 1.05);
  // Upper landing wraps around the open stair well. Keep the front edge guarded.
  const edge = p.kind === 'inn' ? 1.25 : w - 2.04;
  for (const s of [-1, 1]) k.box('floor', oak, 0, top - 0.102, (s * (d + 2.25)) / 2, 2 * w, 0.2, d - 2.25);
  const a = sign < 0 ? -edge : -w,
    b = sign > 0 ? edge : w;
  k.box('floor', oak, (a + b) / 2, top - 0.102, 0, b - a, 0.2, 4.5);
  rail(k, (sign * (edge + w)) / 2, top, 2.25, w - edge, 0.13);
  rail(k, sign * edge, top, 0, 0.13, 4.5);
  if (p.kind === 'inn') rail(k, -(w - 2.05 + edge) / 2, top, -2.25, w - 2.05 - edge, 0.13);
  for (let i = -2; i <= 2; i++) k.box('wood', dark, (a + b) / 2, top - 0.27, i * 0.99, b - a, 0.15, 0.15);
}
function roof(k: Kit, base: number) {
  const p = k.plot,
    w = p.w,
    d = p.d,
    straw = p.kind === 'cottage',
    tile = p.kind === 'merchant';
  const pitch = straw ? 0.84 : tile ? 0.765 : 0.56,
    span = w + (straw ? 0.88 : 0.66),
    len = span / Math.cos(pitch),
    rise = w * Math.tan(pitch);
  const line = (u: number) => base + rise - u * Math.tan(pitch);
  for (const s of [-1, 1]) {
    const mat = straw ? 'thatch' : tile ? 'tile' : 'slate',
      color = straw ? 0xffda92 : tile ? 0xf1b999 : 0x9aaab5;
    k.box('wood', dark, (s * span) / 2, line(span / 2), 0, len, 0.19, 2 * d + 1.16, 0, 0, -s * pitch);
    const rows = Math.ceil(len / (straw ? 0.49 : 0.32));
    for (let j = 0; j < rows; j++) {
      const u = ((j + 0.5) * span) / rows;
      k.box(
        mat,
        color,
        s * u,
        line(u) + (straw ? 0.31 : 0.148),
        0,
        2 * d + 1.35,
        straw ? 0.44 : 0.11,
        len / rows + 0.085,
        pitch - 0.08,
        (s * pi) / 2,
      );
    }
    for (let j = 0; j <= (d * 2 + 1.2) / 0.92; j++) {
      const z = -d - 0.56 + j * 0.92;
      k.beam(new V(0, line(0) - 0.12, z), new V(s * span, line(span) - 0.12, z), 0.15, oak);
    }
    for (const side of [-1, 1]) {
      const z = side * (d + 0.64);
      k.beam(new V(0, line(0) + 0.02, z), new V(s * span, line(span) + 0.02, z), 0.215, oak);
    }
    // Individually staggered rounded eave ends.
    for (let j = 0; j < (2 * d + 1.26) / 0.27; j++)
      k.put(
        'round',
        mat,
        color,
        s * (span - 0.035),
        line(span) + (straw ? 0.23 : 0.13),
        -d - 0.56 + j * 0.27,
        0.265,
        straw ? 0.43 : 0.115,
        0.32 + k.rng() * 0.07,
        pitch,
        (s * pi) / 2,
      );
  }
  for (const s of [-1, 1]) {
    k.put(
      'gable',
      p.kind === 'cottage' && s > 0 ? 'herbalist' : 'gable',
      0xffe0b2,
      0,
      base,
      s * d,
      2 * w,
      rise,
      0.22,
    );
    for (let i = -2; i <= 2; i++) {
      const h = rise * (1 - Math.abs(i) * 0.3);
      k.box('wood', oak, w * i * 0.3, base + h / 2, s * (d + 0.14), 0.16, h, 0.16);
    }
    for (const a of [-1, 1])
      k.beam(new V(0, line(0), s * (d + 0.16)), new V(a * w, base, s * (d + 0.16)), 0.21, dark);
    k.wheel(0, base + rise * 0.39, s * (d + 0.26), 1.03);
  }
  k.put(
    'rod',
    straw ? 'thatch' : tile ? 'tile' : 'slate',
    0xd3b894,
    0,
    line(0) + 0.22,
    0,
    0.45,
    2 * d + 1.55,
    0.45,
    pi / 2,
  );
}
export function shell(k: Kit) {
  const p = k.plot,
    w = p.w,
    d = p.d,
    n = p.kind === 'merchant' ? 3 : p.kind === 'inn' ? 2 : 1;
  k.box('stone', 0xb29d84, 0, -0.24, 0, w * 2 + 0.31, 0.44, d * 2 + 0.31);
  k.box(
    p.kind === 'forge' ? 'road' : 'floor',
    p.kind === 'forge' ? 0xaca099 : oak,
    0,
    -0.058,
    0,
    2 * w,
    0.11,
    2 * d,
  );
  for (let i = 0; i < n; i++) {
    wall(k, false, -1, i, i === 0 ? 1.45 : 0);
    for (const s of [-1, 1]) wall(k, true, s, i, 0);
    if (p.kind !== 'forge') wall(k, false, 1, i, i ? (p.kind === 'inn' ? 1.48 : 0) : p.kind === 'inn' ? 2 : 1.56);
    else
      for (const s of [-1, 1]) {
        k.box('wood', oak, w * s, H / 2, d, 0.36, H, 0.36);
        k.beam(new V(s * w, H - 1.46, d), new V(s * (w - 1.37), H - 0.15, d), 0.2);
        k.box('wood', dark, 0, H - 0.14, d, 2 * w, 0.28, 0.27);
      }
    if (i < n - 1) stairs(k, i);
  }
  roof(k, H * n);
}
