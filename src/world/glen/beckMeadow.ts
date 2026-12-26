// The wildflower meadows (the Beck Meadow, and the hidden one on the Road to
// Riches): daisies, poppies, cornflowers, buttercups and
// clover, in drifts of a kind. Modelled flowers near by; beyond them tufts of
// colour, so the drifts still show from the Downs.
import * as T from 'three';
import { fbm, mulberry32, smoothstep as s } from '../../core/math';
import { onGraphics, Q } from '../../core/settings';
import { heightAt } from '../terrainHeight';
import { landscapeWaterAt } from '../landscape/layout';
import { Scatter } from '../scatter';
import { windGL } from './air.js';
import { countrySoil, facet, fieldTime } from './fields';
import { countryEdge, inCountry } from './country';
import { coverOver, landReady } from '../groundCover';
import { dug, fieldAt } from './cropland';
import { canopy } from './woods';
import { meadowAt } from './glenlands';

const { sin, cos, PI, hypot, floor } = Math;
/** Where flowers grow this thickly: middle, reach, and how much of a meadow each point is. */
const RICHES = { x: 36, z: -190, r: 29 };
const MEADOWS: { x: number; z: number; r: number; at: (x: number, z: number) => number }[] = [
  { x: -340, z: 330, r: 235, at: meadowAt },
  { ...RICHES, at: (x, z) => 1.5 * s(RICHES.r, RICHES.r * 0.72, hypot(x - RICHES.x, z - RICHES.z)) * s(4.4, 5.6, hypot(x - 44, z + 199)) },
];
const CELL = 20, TUFT = 5, NEAR = 42, FAR = 180;
export interface Kind { petal: number; back: number; disc: number; petals: number; reach: number; cup: number; tall: number }
export const FLOWERS: Kind[] = [
  { petal: 0xfbf8ee, back: 0xe4dfcf, disc: 0xf0b41e, petals: 9, reach: 0.05, cup: 0.12, tall: 0.5 }, // ox-eye daisy
  { petal: 0xe03a1c, back: 0xb0240f, disc: 0x1d1612, petals: 4, reach: 0.062, cup: 0.75, tall: 0.55 }, // poppy
  { petal: 0x4a6be0, back: 0x3148a8, disc: 0x3b2a78, petals: 7, reach: 0.044, cup: 0.45, tall: 0.56 }, // cornflower
  { petal: 0xffd21f, back: 0xe0ae10, disc: 0xd79a12, petals: 5, reach: 0.034, cup: 0.6, tall: 0.42 }, // buttercup
  { petal: 0xd987ac, back: 0xb45f88, disc: 0xc06a94, petals: 8, reach: 0.03, cup: 1.5, tall: 0.33 }, // red clover
];

/** One flower: a bent stem, two leaves and a head of separate petals, facing up and a little out. */
export function bloom(k: Kind, plain = false) {
  const pos: number[] = [], col: number[] = [], stem = new T.Color(0x5d8a34), petal = new T.Color(k.petal), back = new T.Color(k.back), disc = new T.Color(k.disc);
  const tri = (a: number[], b: number[], c: number[], ca: T.Color, cb = ca, cc = cb) => { pos.push(...a, ...b, ...c); for (const q of [ca, cb, cc]) col.push(q.r, q.g, q.b); };
  const H = k.tall, bend = (t: number) => 0.05 * t * t;
  for (let i = 0; i < 2; i++) {
    const [a, b] = [i / 2, (i + 1) / 2], w = 0.005;
    for (const [u, v] of [[w, 0], [0, w]]) {
      tri([bend(a) - u, a * H, -v], [bend(a) + u, a * H, v], [bend(b) + u, b * H, v], stem);
      tri([bend(a) - u, a * H, -v], [bend(b) + u, b * H, v], [bend(b) - u, b * H, -v], stem);
    }
  }
  if (plain) {
    // A dozen metres off: a blade of a stem and a petal to each corner.
    pos.length = col.length = 0;
    tri([-0.006, 0, -0.004], [0.006, 0, 0.004], [0.05, H, 0], stem);
  } else for (const [a, y] of [[0.6, 0.1], [3.6, 0.22]]) tri([0, y * H, 0], [0.11 * cos(a) - 0.014 * sin(a), y * H + 0.09, 0.11 * sin(a) + 0.014 * cos(a)], [0.05 * cos(a) + 0.02 * sin(a), y * H + 0.02, 0.05 * sin(a) - 0.02 * cos(a)], stem);
  const cx = bend(1), at = (a: number, r: number, y: number) => [cx + r * cos(a) + y * 0.35, H + y - r * cos(a) * 0.35, r * sin(a)];
  if (plain) for (let i = 0; i < 4; i++) {
    const a = i * PI / 2 + 0.3, w = 0.62, lift = k.reach * k.cup * 0.8;
    tri(at(a, k.reach * 0.1, 0), at(a - w, k.reach, lift), at(a + w, k.reach, lift), i % 2 ? back : petal, petal, petal);
  } else for (let i = 0; i < k.petals; i++) {
    const a = (i / k.petals) * 2 * PI, half = (PI / k.petals) * (k.petals < 6 ? 1.12 : 0.86), lift = k.reach * k.cup;
    tri(at(a, k.reach * 0.12, 0), at(a - half, k.reach * 0.86, lift * 0.8), at(a, k.reach * 1.08, lift), back, petal, petal);
    tri(at(a, k.reach * 0.12, 0), at(a, k.reach * 1.08, lift), at(a + half, k.reach * 0.86, lift * 0.8), back, petal, petal);
  }
  for (let i = 0; i < (plain ? 1 : 5); i++) tri(at(0, 0, 0.012), at((i / 5) * 2 * PI, k.reach * 0.32, 0.006), at(((i + 1) / 5) * 2 * PI, k.reach * 0.32, 0.006), disc);
  return finish(pos, col);
}
/** A handful of heads seen from far off: white, tinted by the instance. */
function tuft() {
  const pos: number[] = [], col: number[] = [], r = mulberry32(414);
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4, d = 0.14 + 0.62 * Math.sqrt(i / 7), x = d * cos(a), z = d * sin(a), y = 0.34 + 0.2 * r(), w = 0.036 + 0.016 * r(), l = 0.78 + 0.22 * r();
    // A low lozenge each way across: reads as a head from any side, and from above.
    for (const [u, v] of [[1, 0], [0, 1]]) {
      const L = [x - w * u, y, z - w * v], R = [x + w * u, y, z + w * v], up = [x + w * v * 0.5, y + w * 0.62, z - w * u * 0.5], down = [x - w * v * 0.5, y - w * 0.5, z + w * u * 0.5];
      pos.push(...L, ...R, ...up, ...R, ...L, ...down);
      for (let j = 0; j < 6; j++) col.push(l, l, l);
    }
  }
  return finish(pos, col);
}
function finish(pos: number[], col: number[]) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(new Array(pos.length / 3).fill([0, 1, 0]).flat(), 3));
  return g;
}
/** Small plants in crowds of instances: lit from above, bending by `give` in the common wind; `fade` scales each by `away`, metres off. */
export function swaying(fade: string, give = 0.5) {
  const m = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.clock = fieldTime;
    sh.vertexShader = windGL + '\nuniform float clock;\n' + sh.vertexShader
      // Lit from above whichever side is seen, like the grass they stand in.
      .replace('#include <begin_vertex>', `vec3 foot=instanceMatrix[3].xyz;float away=distance(foot,cameraPosition);
        vec3 transformed=position*(${fade});`)
      .replace('#include <project_vertex>', `vec4 mvPosition=instanceMatrix*vec4(transformed,1.);
        mvPosition.xz+=breeze(foot.xz,clock).xy*(${give.toFixed(3)}*transformed.y*transformed.y);
        mvPosition=modelViewMatrix*mvPosition;gl_Position=projectionMatrix*mvPosition;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);');
  };
  m.customProgramCacheKey = () => 'sway' + fade + give;
  return m;
}
/** How thickly flowers stand here, and which: broad drifts of one kind, frayed into the next. */
function drift(x: number, z: number, roll: number, here = Math.max(...MEADOWS.map((m) => (hypot(x - m.x, z - m.z) < m.r ? m.at(x, z) : 0)))) {
  const thick = here && s(0.4, 0.62, fbm(x / 31 + 7, z / 27 - 3, 3)) * 0.88 + 0.12;
  const n = (fbm(x / 58 - 11, z / 52 + 5, 2) - 0.18) * 8.5 + (roll - 0.5) * (hypot(x - RICHES.x, z - RICHES.z) < RICHES.r ? 5.5 : 1.5); // (Riches' own was sown by hand, everything together)
  return { thick: thick * here, kind: ((floor(n) % 5) + 5) % 5 };
}

export function meadowFlowers(root: T.Group) {
  const blooms = FLOWERS.map((k) => bloom(k)), heads = tuft();
  const close = swaying(`1.-smoothstep(${(NEAR * 0.78).toFixed(1)},${NEAR.toFixed(1)},away)`);
  const distant = swaying(`smoothstep(${(NEAR * 0.7).toFixed(1)},${NEAR.toFixed(1)},away)*(1.-smoothstep(${(FAR * 0.8).toFixed(1)},${FAR.toFixed(1)},away))*(1.+away*.011)`);
  const crowd = new Scatter('Meadow flowers', CELL * 2, 0);
  root.add(crowd.group);
  blooms.forEach((geometry, k) => crowd.kind(k, { name: 'Meadow flowers', material: close, reach: 200, shadowFrom: 9, tiers: [{ geometry: bloom(FLOWERS[k], true) }, { geometry, within: 13 }] }));
  crowd.kind(TUFT, { name: 'Meadow flowers', material: distant, reach: FAR, shadowFrom: 9, tiers: [{ geometry: heads }] });
  const near = new Set<string>(), far = new Set<string>(), o = new T.Object3D(), tone = new T.Color();
  function sow(i: number, j: number, detailed: boolean) {
    const r = mulberry32(Math.imul(i, 7919) ^ Math.imul(j, 104729) ^ (detailed ? 51 : 52));
    let beyond: ReturnType<typeof coverOver> | null = null;
    const n = CELL * CELL * (detailed ? 6.4 : 1.1) * Math.min(1, 0.25 + 0.75 * Q.grassShare);
    for (let k = 0; k < n; k++) {
      const x = (i + r()) * CELL, z = (j + r()) * CELL, chance = r(), roll = r(), size = r(), turn = r();
      const far = !inCountry(x, z), d = drift(x, z, roll, far ? (detailed ? 0.5 : 0.3) * (beyond ??= coverOver(i * CELL, j * CELL, CELL))(x, z)[1] : undefined);
      if (chance > d.thick || (!far && canopy(x, z) > 0.4) || fieldAt(x, z) || dug(x, z)) continue;
      const w = landscapeWaterAt(x, z);
      if (w && w.distance < w.half + 1.6) continue;
      const [y, dx, dz, wear] = far ? [...facet(x, z, heightAt), 0] : countrySoil(x, z, heightAt);
      if (wear > 0.2 || hypot(dx, dz) > 0.8) continue;
      o.position.set(x, y - 0.02, z);
      o.rotation.set(0.16 * (roll - 0.5), turn * 2 * PI, 0.16 * (size - 0.5));
      o.scale.setScalar(0.78 + 0.5 * size);
      o.updateMatrix();
      tone.set(detailed ? 0xffffff : FLOWERS[d.kind].petal).multiplyScalar(0.86 + 0.2 * roll);
      crowd.add(detailed ? d.kind : TUFT, o.matrix.clone(), tone.clone());
    }
    crowd.build(tag(i + ',' + j, detailed));
  }
  const tag = (id: string, detailed: boolean) => (detailed ? 'near ' : 'far ') + id;
  const drop = (from: Set<string>, id: string) => {
    crowd.drop(tag(id, from === near));
    from.delete(id);
  };
  let last = '';
  const plant = (most: number) => {
    for (let n = 0; n < most && queue.length; n++) {
      const [, i, j, detailed] = queue.pop()!, to = detailed ? near : far, id = i + ',' + j;
      if (!landReady(i * CELL, j * CELL, CELL)) last = '';
      else if (!to.has(id)) (to.add(id), sow(i, j, detailed));
    }
  };
  const queue: [d: number, i: number, j: number, detailed: boolean][] = [];
  onGraphics((changed) => {
    if (!changed.has('grass')) return;
    for (const from of [near, far]) for (const id of [...from.keys()]) drop(from, id);
    last = '';
  });
  return (p: T.Vector3) => {
    // The nearest wanting plots, a couple a frame.
    plant(2);
    const a = floor(p.x / 8), b = floor(p.z / 8), key = a + ',' + b;
    if (key === last) return;
    last = key;
    queue.length = 0;
    const first = !far.size;
    const grows = (x: number, z: number, pad: number) => !inCountry(x, z) || MEADOWS.some((m) => hypot(x - m.x, z - m.z) < m.r + (pad || (m.r > 100 ? 0 : 15)));
    const on = Q.grassShare > 0 && (countryEdge(p.x, p.z) < FAR || grows(p.x, p.z, FAR));
    for (const [to, reach, detailed] of [[far, FAR, false], [near, NEAR, true]] as const) {
      const keep = new Set<string>();
      if (on) for (let i = floor((p.x - reach) / CELL); i <= (p.x + reach) / CELL; i++) for (let j = floor((p.z - reach) / CELL); j <= (p.z + reach) / CELL; j++) {
        const x = (i + 0.5) * CELL, z = (j + 0.5) * CELL, d = hypot(x - p.x, z - p.z);
        if (d > reach + CELL || !grows(x, z, 0)) continue;
        const id = i + ',' + j;
        keep.add(id);
        if (!to.has(id)) queue.push([d + (detailed ? 0 : 30), i, j, detailed]);
      }
      for (const id of [...to.keys()]) if (!keep.has(id)) drop(to, id);
    }
    queue.sort((x, y) => y[0] - x[0]);
    // (set down in the middle of it: all at once)
    if (first) plant(400);
  };
}
