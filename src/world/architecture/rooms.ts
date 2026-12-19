import { hearth, flowers, charter } from './detail';
import * as T from 'three';
import { Kit, V, pi, oak, dark, honey, gold, iron } from './kit';
import { story as H } from './walk';

export function barrel(k: Kit, x: number, z: number, y = 0) {
  for (let i = 0; i < 16; i++) {
    const a = (i * pi) / 8;
    k.put(
      'round',
      'wood',
      oak,
      x + 0.355 * Math.sin(a),
      y + 0.49,
      z + 0.355 * Math.cos(a),
      0.148,
      0.93,
      0.069,
      0,
      a,
    );
  }
  for (const h of [0.13, 0.28, 0.74, 0.88]) k.put('ring', 'metal', iron, x, y + h, z, 0.825, 0.825, 1.24, pi / 2);
  k.put('rod', 'floor', honey, x, y + 0.93, z, 0.71, 0.053, 0.71);
  k.plot.block(x, z, 0.72, 0.72, y, 0.97);
}
function bench(k: Kit, x: number, z: number, w: number, d: number, h = 0.88, y = 0) {
  for (const a of [-1, 1])
    for (const b of [-1, 1]) {
      k.box('wood', oak, x + a * (w / 2 - 0.107), y + h / 2, z + b * (d / 2 - 0.107), 0.135, h, 0.135);
      k.put('rod', 'metal', iron, x + a * (w / 2 - 0.107), y + 0.085, z + b * (d / 2 - 0.107), 0.182, 0.15, 0.182);
    }
  k.box('wood', dark, x, y + h - 0.13, z, w - 0.1, 0.15, d - 0.1);
  k.put('round', 'floor', honey, x, y + h - 0.046, z, w, 0.093, d);
  k.plot.block(x, z, w, d, y, h);
}
function bottle(k: Kit, x: number, y: number, z: number, h = 0.36) {
  const c = [0x37544a, 0x92502b, 0x275676, 0x6b3833][Math.floor(k.rng() * 4)];
  k.put('pot', 'metal', c, x, y + h * 0.42, z, h * 0.47, h * 0.84, h * 0.47);
  k.put('rod', 'metal', c, x, y + h * 0.84, z, h * 0.19, h * 0.27, h * 0.19);
  k.put('rod', 'wood', honey, x, y + h, z, h * 0.142, 0.047, h * 0.142);
  k.put('rod', 'plain', 0xeed098, x, y + h * 0.42, z, h * 0.466, h * 0.21, h * 0.466);
}
function shelf(k: Kit, x: number, z: number, w: number, y = 0, cloth = false) {
  for (const s of [-1, 1]) k.box('wood', dark, x + (s * w) / 2, y + 1.3, z, 0.103, 2.6, 0.48);
  k.box('floor', dark, x, y + 1.3, z - 0.2, w, 2.55, 0.05);
  for (let j = 0; j < 5; j++) {
    const Y = y + 0.31 + j * 0.509;
    k.box('wood', oak, x, Y, z, w, 0.073, 0.52);
    if (cloth && j > 1) {
      for (let i = 0; i < 6; i++) {
        const c = [0x873935, 0xe6ad4c, 0x255e63, 0x394f77, 0x865575, 0x7f8d57][(i + j) % 6];
        k.put('rod', 'plain', c, x - w * 0.4 + i * w * 0.16, Y + 0.22, z, 0.32, 0.57, 0.32, pi / 2);
        k.put('ring', 'metal', gold, x - w * 0.4 + i * w * 0.16, Y + 0.22, z + 0.29, 0.26, 0.26, 0.38);
      }
    } else
      for (let u = -w / 2 + 0.18; u < w / 2 - 0.12; u += 0.23)
        if (k.rng() > 0.17) bottle(k, x + u, Y + 0.04, z + 0.07, 0.24 + k.rng() * 0.19);
  }
  k.plot.block(x, z, w, 0.5, y, 2.62);
}
function lantern(k: Kit, x: number, y: number, z: number) {
  k.put('rod', 'lit', 0xffdd86, x, y, z, 0.168, 0.3, 0.168);
  for (const s of [-1, 1]) {
    k.put('rod', 'metal', iron, x, y + s * 0.17, z, 0.24, 0.06, 0.24);
    for (const t of [-1, 1]) k.box('metal', iron, x + 0.081 * s, y, z + 0.081 * t, 0.019, 0.33, 0.019);
  }
  k.put('ring', 'metal', gold, x, y + 0.24, z, 0.104, 0.12, 0.2);
}
function bed(k: Kit, x: number, z: number, y: number) {
  bench(k, x, z, 1.68, 2.14, 0.37, y);
  k.box('wood', dark, x, y + 0.56, z - 1.05, 1.8, 1.07, 0.13);
  k.put('round', 'plain', 0xe9d7af, x, y + 0.49, z, 1.61, 0.3, 2.11);
  k.put('ball', 'plain', 0xfff0cf, x, y + 0.67, z - 0.67, 1.23, 0.24, 0.56);
  k.put('round', 'plain', 0x375d61, x, y + 0.64, z + 0.38, 1.72, 0.181, 1.46);
  for (const a of [0.64, 0.72, 0.94]) k.box('plain', 0xd59852, x, y + 0.735, z + a, 1.64, 0.009, 0.04);
}
export type Service = 'garden' | 'alchemy' | 'trade' | 'forge' | 'board' | 'room' | 'chest' | 'rest';
export function furnish(k: Kit, service: (id: Service) => string, updates: ((t: number, wind: number) => void)[]) {
  const p = k.plot,
    w = p.w,
    d = p.d,
    inn = p.kind === 'inn',
    forge = p.kind === 'forge',
    shop = p.kind === 'merchant',
    cottage = p.kind === 'cottage';
  function use(id: Service, title: string, x: number, y: number, z: number) {
    p.action(
      x,
      y,
      z,
      () => title,
      () => service(id),
    );
  }
  const lamp = new T.PointLight(0xffc17c, 27, 9);
  lamp.position.set(0, 2.37, 1);
  p.root.add(lamp);
  lantern(k, 0, 2.44, 1);
  k.box('metal', iron, 0, 2.99, 1, 0.027, 0.82, 0.027);
  if (cottage || forge) k.box('wood', oak, 0, 3.34, 1, 2 * w, 0.21, 0.23);
  if (inn) {
    const upper = new T.PointLight(0xffb862, 25, 7);
    upper.position.set(-2.35, 4.91, 0);
    p.root.add(upper);
  }
  for (const s of [-1, 1]) {
    const x = s * (inn ? 1.49 : 1.22);
    lantern(k, x, 2.06, d + 0.38);
    k.box('metal', iron, x, 2.32, d + 0.23, 0.06, 0.06, 0.49);
    if (!forge) flowers(k, s * w * 0.65, 0, d + 0.56, s > 0 ? 0xb43839 : 0x8960b5);
  }
  if (!forge) k.wheel(0, 2.98, d + 0.22, 0.46);
  if (!shop) {
    const x = forge ? 2.32 : inn ? 2.95 : 2.36,
      z = -d + 0.79;
    const height = inn ? 10 : cottage ? 7.4 : 6.6;
    k.box('stone', 0xb19a80, x, height / 2, z - 0.41, 1.38, height, 1.08);
    for (const h of [height - 0.31, height]) k.box('stone', 0xe0c49e, x, h, z - 0.41, 1.58, 0.16, 1.27);
    for (const s of [-1, 1]) k.box('stone', 0x988772, x + s * 1.08, 0.72, z, 0.41, 1.48, 1.4);
    k.box('stone', 0xc5ae93, x, 1.99, z, 2.54, 1.06, 1.38);
    k.box('stone', 0x6e5847, x, 0.13, z, 2.42, 0.26, 1.64);
    k.box('stone', 0x432f29, x, 0.86, z + 0.14, 1.8, 1.22, 0.1);
    for (let i = 0; i < 13; i++) {
      const a = ((i + 0.5) * pi) / 13;
      k.put(
        'round',
        'stone',
        0xd3b68e,
        x + 1.073 * Math.cos(a),
        1.18 + 0.64 * Math.sin(a),
        z + 0.53,
        0.28,
        0.38,
        0.46,
        0,
        0,
        a - pi / 2,
      );
    }
    k.box('wood', dark, x, 2.37, z + 0.06, 2.86, 0.18, 1.73);
    for (let i = 0; i < 6; i++)
      k.put(
        'rod',
        'bark',
        0x38291e,
        x,
        0.34 + i * 0.041,
        z + 0.52,
        0.16,
        1.35,
        0.16,
        0,
        i % 2 ? 0.23 : -0.23,
        pi / 2,
      );
    const flame = new T.Group();
    p.root.add(flame);
    flame.position.set(x, 0.42, z + 0.54);
    hearth(k, flame, updates);
    const glow = new T.PointLight(0xff7123, 9, 5);
    glow.position.set(x, 0.94, z + 1.18);
    p.root.add(glow);
    const smoke = new T.Group();
    p.root.add(smoke);
    const puff = new T.SphereGeometry(1, 8, 6);
    for (let i = 0; i < 12; i++)
      smoke.add(
        new T.Mesh(puff, new T.MeshBasicMaterial({ color: 0xb3aca2, transparent: true, depthWrite: false })),
      );
    updates.push((t, wind) => {
      flame.scale.y = 0.85 + 0.15 * Math.sin(t * 14) + 0.1 * Math.cos(t * 23);
      glow.intensity = 10 * flame.scale.y;
      smoke.children.forEach((o, i) => {
        const f = (i / 12 + t * 0.19) % 1;
        o.position.set(x + f * f * (1 + wind * 6), height + f * 4, z - 0.42 + f * 0.63);
        o.scale.setScalar(0.24 + f * 0.85);
        ((o as T.Mesh).material as T.Material).opacity = 0.118 * (1 - f) * Math.min(1, f * 12);
      });
    });
    p.block(x, z, 2.65, 1.59);
    if (inn) p.block(x, z - 0.41, 1.38, 1.08, H, 3);
  }
  if (cottage) {
    bench(k, -w + 0.84, 0, 1.04, 4.1);
    shelf(k, -2.39, -d + 0.4, 2.31);
    for (let i = 0; i < 9; i++) bottle(k, -w + 0.6, 0.88, -1.66 + i * 0.39);
    const x = -w + 1;
    k.put('pot', 'metal', 0xe48d57, x, 1.28, 0.6, 0.71, 0.81, 0.71);
    for (let i = 0; i < 7; i++)
      k.put('ring', 'metal', 0xdc8350, x, 1.1 + i * 0.073, -0.46, 0.41, 0.41, 0.74, pi / 2);
    k.beam(new V(x, 1.63, 0.6), new V(x, 1.89, 0.6), 0.071, gold, 'metal', 'rod');
    k.beam(new V(x, 1.89, 0.6), new V(x, 1.51, -0.46), 0.061, gold, 'metal', 'rod');
    use('alchemy', 'Distil a healing draught', x, 1.24, 0.2);
    bed(k, w - 1.18, 0.67, 0);
    for (const s of [-1, 1]) {
      p.block(s * 2.14, -d - 2.22, 2.36, 2.43, 0, 0.43);
      k.box('stone', 0xb58863, s * 2.14, 0.13, -d - 2.22, 2.36, 0.25, 2.43);
      for (let j = 0; j < 6; j++)
        flowers(k, s * 2.14 + (j % 2) - 0.5, 0.22, -d - 3 + Math.floor(j / 2) * 0.78, 0x9466cb);
    }
    use('garden', 'Gather lavender', 1.64, 0.71, -d - 2.13);
  }
  if (shop || inn) {
    const x = w - 1.78;
    if (shop) shelf(k, x, -d + 0.46, 2.57, 0, true);
    else {
      // Room keys behind the bar, clear of the chimney.
      k.box('wood', dark, w - 0.2, 1.64, 0, 0.14, 1.14, 2.16);
      for (let j = 0; j < 7; j++) {
        const u = (j - 3) * 0.27;
        k.put('rod', 'metal', gold, w - 0.32, 1.87, u, 0.046, 0.17, 0.046, 0, 0, pi / 2);
        k.put('ring', 'metal', gold, w - 0.37, 1.8, u, 0.155, 0.155, 0.21, 0, pi / 2);
        k.box('metal', gold, w - 0.37, 1.59, u, 0.024, 0.29, 0.036);
        k.box('metal', gold, w - 0.37, 1.46, u + 0.034, 0.024, 0.056, 0.08);
      }
    }
    bench(k, x, 0.44, 1, 4.37, 0.99);
    for (let i = 0; i < 8; i++) bottle(k, x + 0.18, 0.99, -1.35 + i * 0.23);
    k.box('plain', 0xf2d5a2, x, 1.01, 1.71, 0.65, 0.037, 0.48, 0, 0.17);
    k.box('plain', 0xa74032, x, 1.04, 1.71, 0.022, 0.013, 0.48, 0, 0.17);
    k.box('metal', gold, x, 1.36, 1, 0.025, 0.76, 0.025);
    k.box('metal', gold, x, 1.71, 1, 0.035, 0.04, 0.92);
    for (const a of [-1, 1]) {
      k.put('rod', 'metal', gold, x, 1.27, 1 + 0.4 * a, 0.286, 0.065, 0.286);
      for (const b of [-1, 1])
        k.beam(new V(x, 1.7, 1 + 0.4 * a), new V(x + b * 0.13, 1.28, 1 + 0.4 * a), 0.01, gold, 'metal');
    }
    use(
      shop ? 'trade' : 'room',
      shop ? 'Buy a blade blank · 3 crowns' : 'Rent a room · 2 crowns',
      x - 0.39,
      1.12,
      1.26,
    );
    if (shop) {
      bed(k, 0, 0, H * 2);
      shelf(k, 1.9, -d + 0.37, 2, H);
      bench(k, 0.1, 0.2, 1.64, 1, 0.83, H);
      lantern(k, 0.43, H + 1.1, 0.26);
      k.box('wood', oak, 1.78, 2 * H + 0.36, -2.78, 1.22, 0.72, 0.81);
      k.put('round', 'wood', honey, 1.78, 2 * H + 0.74, -2.78, 1.26, 0.32, 0.83);
      k.box('metal', iron, 1.78, 2 * H + 0.62, -2.35, 0.21, 0.31, 0.07);
      p.block(1.78, -2.78, 1.22, 0.82, 2 * H);
      use('chest', 'Inspect private chest', 1.78, 2 * H + 0.62, -2.31);
      for (let i = 0; i < 19; i++) {
        const u = (i - 9) * 0.39,
          c = i % 5 === 0 ? 0xd9af81 : 0x953343;
        k.box('plain', c, u, 2.94, d + 1, 0.402, 0.066, 2.24, 0.25);
        k.put('round', 'plain', c, u, 2.54, d + 2.06, 0.399, 0.35, 0.05);
      }
      for (const s of [-1, 1]) {
        k.box('wood', oak, s * 3.55, 1.37, d + 2, 0.12, 2.74, 0.12);
        p.block(s * 3.55, d + 2, 0.12, 0.12);
        barrel(k, s * 2.68, d + 1.06);
      }
    } else {
      k.box('wood', dark, 2.28, 1.68, d - 0.21, 2.02, 1.24, 0.09);
      for (let i = 0; i < 8; i++) {
        const u = 1.59 + (i % 4) * 0.46,
          v = 1.41 + Math.floor(i / 4) * 0.54;
        charter(k, i, u, v, d - 0.27);
        k.put('ball', 'plain', 0xab3220, u, v + 0.12, d - 0.29, 0.06, 0.06, 0.042);
      }
      use('board', 'Read posted commission', 2.22, 1.61, d - 0.33);
      for (const z of [-3.76, 3.85]) {
        bench(k, -2.59, z, 1.82, 0.82);
        bench(k, -2.56, z + 0.67, 1.71, 0.39, 0.47);
        lantern(k, -2.94, 1.13, z);
        bottle(k, -2.31, 0.88, z);
      }
      for (const z of [-1.43, 1.48]) {
        bed(k, w - 1.31, z, H);
        k.box('wall', 0xebcca2, w - 1.61, H + 1.51, z + 1.39, 3.24, 3.02, 0.14);
        p.block(w - 1.61, z + 1.39, 3.24, 0.14, H, 3);
        use('rest', 'Rest until dawn', w - 2, H + 0.84, z);
      }
      for (let i = 0; i < 12; i++) {
        const a = (i * pi) / 6;
        lantern(k, -2.35 + 0.79 * Math.sin(a), 4.66, 0.79 * Math.cos(a));
      }
      k.put('ring', 'metal', iron, -2.35, 4.51, 0, 1.68, 1.68, 1.4, pi / 2);
      for (let i = 0; i < 3; i++)
        k.beam(
          new V(-2.35 + 0.79 * Math.sin(i * 2.094), 4.51, 0.79 * Math.cos(i * 2.094)),
          new V(-2.35, 6.64, 0),
          0.032,
          iron,
          'metal',
        );
    }
  }
  if (forge) {
    k.put('rod', 'bark', oak, 0.69, 0.36, 0.53, 0.83, 0.72, 0.83);
    k.put('round', 'metal', iron, 0.69, 0.79, 0.53, 0.89, 0.16, 0.52);
    k.put('round', 'metal', iron, 0.69, 0.97, 0.53, 0.48, 0.34, 0.33);
    k.put('round', 'metal', iron, 0.69, 1.15, 0.53, 1.12, 0.164, 0.44);
    k.lib.geo.set('horn', new T.ConeGeometry(0.19, 0.55, 24));
    k.put('horn', 'metal', iron, 1.46, 1.124, 0.53, 1, 1, 1, 0, 0, -pi / 2);
    p.block(0.78, 0.53, 1.48, 0.56);
    use('forge', 'Temper a blade', 0.7, 1.2, 0.5);
    bench(k, -2.69, -d + 0.81, 2.62, 0.87);
    for (let i = 0; i < 7; i++) {
      const x = -3.69 + i * 0.332;
      k.box('wood', honey, x, 1.64, -d + 0.27, 0.056, 0.78, 0.065);
      k.put('round', 'metal', iron, x, 2, -d + 0.27, 0.29, 0.15, 0.12);
    }
    for (const s of [-1, 1]) {
      k.box('stone', 0xb9aa92, -w + 0.94 + s * 0.43, 0.39, 0.78, 0.128, 0.78, 2.26);
      k.box('stone', 0xb9aa92, -w + 0.94, 0.39, 0.78 + s * 1.07, 0.88, 0.78, 0.12);
    }
    k.box('plain', 0x204853, -w + 0.94, 0.705, 0.78, 0.84, 0.023, 2.08);
    k.box('glass', 0x659396, -w + 0.94, 0.72, 0.78, 0.84, 0.03, 2.11);
    p.block(-w + 0.94, 0.78, 0.95, 2.26);
    barrel(k, 3.39, 2.56);
  }
}
