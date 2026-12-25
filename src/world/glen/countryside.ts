import { tracks } from './tracks';
import { margins } from './margins';
import { landAt, siteAt } from './environment';
import { makeWood } from './woodland';
import { woodland, tread } from './woodlot';
import { RockContacts } from './rockCollision';
import { habitats, habitatAt } from './habitat';
import { roadside } from './roadside';
import { inScar, scarStone } from './scarStone';
import { dressTradeRoute } from './wayside';
import { scan } from './masonry';
import { distantGrass } from './sward';
import * as T from 'three';
import { Scatter } from '../scatter';
import { physics } from '../../physics/physics';
import { mulberry32 } from '../../core/math';
import { surveyHeightAt } from '../terrainHeight';
import { inValley } from './layout.js';
import { landscapeTrailDistance, landscapeWaterAt, WATERCOURSES } from '../landscape/layout';
import { channel, bankWidth, roadZ, inCountry, ROAD_END } from './country';
import { coastRoadAt } from '../coast/land';
import { plantCoast } from '../coast/planting';
import { plots, prepareFields, fieldTime, roadMask, fieldIndex, grainAt } from './fields';
import { cragModel } from './limestone';
import { greenery } from './greenery';
import { shrubModel } from './botany';
import { species, type Species } from './species';
import { groves } from './groves';
import { forestFloor } from './forestFloor';
import { meadowFlowers } from './beckMeadow';
import { crops } from './crops';
import { farmstead, hedgerows, orchardStems } from './farmstead';
import { fieldAt } from './cropland';
import { deadwoodAt, layCanopy, planWoods, woodAt } from './woods';
import { CRYPT_AT, dampness, glenlandWeight, graveyardGap, quarryLake, reserved } from './glenlands';
const { sin, cos, abs, hypot, floor, max, min } = Math;
const V = T.Vector3;
type Instance = { matrix: T.Matrix4; colour: T.Color };
type Solid = { pos: T.Vector3; half: T.Vector3; angle: number; collider?: ReturnType<typeof physics.addBox> };
type Cell = {
  x: number;
  z: number;
  items: Map<number, Instance[]>;
  solids: Solid[];
  active: boolean;
};
const unitY = new V(0, 1, 0);
const reserves = [
  [330, -21, 36],
  [303, 82, 9],
  [610, 84, 17],
  [632, 84, 12],
  [668, 184, 30],
  [1072, 46, 27],
  [1952, -182, 40],
  [2234, 108, 23],
  [1556, 124, 25],
  [820, 113, 45],
  [754, 100, 20],
  [246, -378, 29],
  [1376, 89, 44],
  [637, 78, 97],
];
export function countryside(parent: T.Group, clearings: number[][], fast: boolean) {
  const root = new T.Group();
  root.name = 'Elder Glen to Port Aurelle';
  parent.add(root);
  // Turf and flowers grow on past the borders of the country.
  const open = new T.Group();
  open.name = 'Turf';
  parent.add(open);
  const { shade, finish } = prepareFields();
  const r = mulberry32(623092),
    { sun, night, rain, film, breath, leaves, stone } = greenery();
  const contacts = new RockContacts();
  // One crowd for the whole country: a draw for each model and distance, not
  // for each patch of land (world/scatter.ts).
  const scatter = new Scatter('Trees, hedges and stone', 72);
  root.add(scatter.group);
  const crag = Array.from({ length: 14 }, (_, kind) => cragModel(kind + 7, 30));
  for (let k = 0; k < 14; k++)
    if (k > 3 && k !== 7)
      scatter.kind(k, { name: 'Limestone', material: stone, reach: 1000, tiers: [
        { geometry: cragModel(k + 7, 5) },
        { geometry: cragModel(k + 7, 10), within: 150 },
        { geometry: crag[k], within: 46 },
      ] });
  scatter.kind(3, { name: 'Hedgerow', material: leaves, reach: 620, tiers: [
    { geometry: shrubModel(-1) },
    { geometry: shrubModel(0), within: 105 },
    { geometry: shrubModel(1), within: 34 },
  ] });
  const cells = new Map<number, Cell>();
  const span = 72;
  const get = (x: number, z: number) => {
    const a = floor(x / span),
      b = floor(z / span),
      id = a * 1000 + b;
    if (!cells.has(id))
      cells.set(id, { x: (a + 0.5) * span, z: (b + 0.5) * span, items: new Map(), solids: [], active: false });
    return cells.get(id)!;
  };
  function add(kind: number, x: number, y: number, z: number, w: number, h: number, d: number, angle: number, hex: number) {
    const group = get(x, z);
    if (!group.items.has(kind)) group.items.set(kind, []);
    const colour = new T.Color(hex).convertLinearToSRGB().multiplyScalar(0.85 + 0.29 * r());
    const matrix = new T.Matrix4().compose(new V(x, y, z), new T.Quaternion().setFromAxisAngle(unitY, angle), new V(w, h, d));
    group.items.get(kind)!.push({ matrix, colour });
    return group;
  }
  const clear = [...reserves, ...clearings];
  function allowed(x: number, z: number, pad: number) {
    if (
      inValley(x, z) ||
      !inCountry(x, z) ||
      roadMask(fieldIndex(x, z)) > 0.08 ||
      reserved(x, z, pad) ||
      graveyardGap(x, z) < 5 + pad ||
      (x > 160 && x < ROAD_END && abs(z - roadZ(x)) < 5.4 + pad) ||
      (x > 2380 && (coastRoadAt(x, z, 40)?.d ?? 99) < 5.6 + pad)
    )
      return false;
    for (const [a, b, w] of clear)
      if (abs(x - a) < w + pad && abs(z - b) < w + pad && hypot(x - a, z - b) < w + pad) return false;
    if (abs(x - 1575) < 90 && z > -450 && z < 187 && Math.abs(x - (1556 + 0.15 * (124 - z))) < 24) return false;
    const stream = landscapeWaterAt(x, z);
    return !stream || stream.distance > stream.half + pad;
  }
  const shades = [0x517332, 0x69843b, 0x79913c, 0x546f35, 0x365e39, 0x768443, 0x60813e, 0x8b963c];
  const occupied = new Set<number>();
  // The named woods are planned whole. Loose trees then keep out of them.
  const stems = planWoods((x, z, pad) => allowed(x, z, pad) && !grainAt(fieldIndex(x, z)));
  layCanopy(stems);
  function plant(x: number, z: number, h: number, type: number, hedge = false) {
    const key = floor(x / 3.8) * 5000 + floor(z / 3.8);
    if ((!hedge && occupied.has(key)) || !allowed(x, z, hedge ? 0.25 : 1)) return;
    if (!hedge && (woodAt(x, z) > 0.12 || deadwoodAt(x, z) > 0.02)) return;
    if (hedge && deadwoodAt(x, z) > 0.1) return;
    const y = surveyHeightAt(x, z);
    if (y < 0.69) return;
    if (!hedge) occupied.add(key);
    const w = h * (0.83 + 0.34 * r());
    const cell = add(
      type,
      x,
      y - 0.08,
      z,
      w,
      h,
      w * (0.91 + 0.15 * r()),
      type === 7 ? 2.96 + r() * 0.49 : r() * 6.28,
      type > 13 ? species[type as Species].foliage : type === 7 ? 0x46582b : shades[floor(r() * shades.length)],
    );
    // Consume the original placement rolls before substituting this patch.
    if (!hedge && (woodland(x, z) > 0.01 || tread(x, z) > 0.02 || fieldAt(x, z, 1))) {
      cell.items.get(type)!.pop();
      if (!cell.items.get(type)!.length) cell.items.delete(type);
      return;
    }
    if (!hedge) cell.solids.push({ pos: new V(x, y + h * 0.19, z), half: new V(0.027 * w, h * 0.26, 0.027 * w), angle: 0 });
    shade(x, z, hedge ? 1.8 : w * 0.57, 0.78);
    if (!hedge) shade(x + h * 0.16, z + h * 0.19, w * 0.5, 0.56);
  }
  // Fixed sites and independent rolls keep edits in one patch from
  // reshuffling the rest of the woods. Keep clearings and cropland intact.
  const sites = mulberry32(78129);
  for (let k = 0; k < 54800; k++) {
    const x = sites() * 3275 - 739,
      z = sites() * 1358 - 747,
      chance = sites(),
      height = sites(),
      species = sites();
    if (inValley(x, z) || grainAt(fieldIndex(x, z))) continue;
    const cover = habitatAt(x, z);
    // The Glen's trees stand in its named woods; its pastures keep only a few.
    const near = glenlandWeight(x, z);
    if (chance >= habitats[cover].trees * (1 - 0.8 * near)) continue;
    const site = siteAt(x,z);
    // Water, height and exposure choose the species.
    const kind = cover === 'heath' ? (site.exposure < 0.62 && species < 0.4 ? 16 : 7)
      : cover === 'bank' ? (species < 0.46 ? 14 : species < 0.72 ? 15 : 2)
      : site.height > 46 && species < 0.45 ? (species < 0.2 ? 16 : 7)
      : species < 0.12 ? 2 : species < 0.65 ? 0 : 1;
    const vigor = .93 + .24*site.moisture - .16*site.exposure;
    plant(x, z, ((cover === 'grove' ? 8 : 5) + height * (kind === 7 ? 6 : 8))*vigor, kind);
  }
  function outcrop(x: number, z: number, w: number, h: number, d: number, yaw: number, wall = false) {
    if (!allowed(x, z, Math.max(w, d) * 0.58)) return;
    const y = surveyHeightAt(x, z);
    if (y < -0.35) return;
    // Broad ledges run across the grade. Keep the original footprint near
    // protected areas and let small talus retain its independent orientation.
    const ledge = !wall && w >= 5 && z < -155;
    let tint = wall ? 0xaea18a : 0xd0c3ab;
    if (ledge) {
      const dx = surveyHeightAt(x + 4, z) - surveyHeightAt(x - 4, z);
      const dz = surveyHeightAt(x, z + 4) - surveyHeightAt(x, z - 4);
      const grade = min(1, hypot(dx, dz) / 10);
      if (grade > 0.2) yaw = Math.atan2(dx, dz) + 0.11 * sin(yaw * 5);
      const length = w * (1 + grade * (0.92 + 0.31 * cos(0.11 * x + 0.054 * z)));
      if (allowed(x, z, max(length, d) * 0.68)) w = length;
      h *= 0.8 + 0.67 * grade;
      d *= 0.81;
      const band = sin(y * 0.42 + x * 0.021 + z * 0.046);
      tint = band > 0.6 ? 0x827968 : band < -0.45 ? 0x545758 : 0x68675d;
    }
    if (!wall) {
      const site=landAt(x,z);
      if(site.geology==='slate') tint=0x686d75;
      if(site.geology==='sandstone') tint=0xb88c6a;
      if(w>4 && !ledge) {
        const relief=site.erosion;
        const scale=.38+.62*relief;
        w*=scale; d*=scale; h*=scale*(.6+.4*relief);
      }
    }
    // The Scar is pale limestone; elsewhere the older tones stay.
    if (!wall && glenlandWeight(x, z) > 0.3) tint = [0xbccbd2, 0xb0bec4, 0xc9d0cc][floor(abs(sin(y * 0.42 + x * 0.021)) * 2.99)];
    let pale = !wall && glenlandWeight(x, z) > 0.3 ? 1.75 : 1;
    if (!wall && x > 2260) { tint = 0xd9c39a; pale = 1.5; }
    const base = y + h * (wall ? 0.28 : ledge ? -0.14 : 0.058);
    // Keep three batches per cell, alternating between nine profiles.
    const family = ((floor(x / span) + 2 * floor(z / span)) % 3 + 3) % 3;
    const kind = (family === 0 ? 4 : family === 1 ? 8 : 11) + floor(r() * 3);
    const cell = add(kind, x, base, z, w, h, d, yaw, tint);
    cell.items.get(kind)!.at(-1)!.colour.multiplyScalar(pale);
    if (!wall && fieldAt(x, z, 0.5)) return void cell.items.get(kind)!.pop(); // (picked off the plough land)
    shade(x, z, max(w, d) * (ledge ? 0.47 : 0.79), 0.74);
    contacts.add(crag[kind], cell.items.get(kind)!.at(-1)!.matrix);
  }
  // Field boundaries have openings for carts. Wall stones and trees have matching static bodies nearby.
  for (const plot of plots) {
    const { edge } = plot;
    for (let side = 0; side < 2; side++) {
      const start = side ? Math.min(9, edge.length - 2) : 0,
        end = side ? Math.min(10, edge.length - 1) : Math.min(9, edge.length - 2),
        wall = r() < 0.31;
      let dist = 0;
      for (let i = start; i < end; i++) {
        const [a, b] = edge[i],
          [X, Z] = edge[i + 1],
          dx = X - a,
          dz = Z - b,
          L = hypot(dx, dz);
        const angle = Math.atan2(-dz, dx);
        for (let j = 0; j < L; j += wall ? 1.82 : 1.36) {
          const x = a + (dx * j) / L,
            z = b + (dz * j) / L;
          if ((dist + j) % 59 < 6) continue;
          if (wall) outcrop(x, z, 2.05, 1.15 + 0.25 * r(), 0.88, angle, true);
          else if (r() > 0.047) plant(x, z, 1.46 + 0.85 * r(), 3, true);
          if (r() < 0.065) plant(x + 1.12, z - 0.7, 7 + 6 * r(), r() < 0.36 ? 2 : 0);
        }
        dist += L;
      }
    }
    if (plot.orchard && edge.length === 20)
      for (let i = 1; i < 9; i++)
        for (let j = 0.12; j < 0.93; j += 0.16) {
          const [x, z] = edge[i],
            [X, Z] = edge[19 - i];
          plant(x + (X - x) * j, z + (Z - z) * j, 4.4 + r() * 2, 1);
        }
  }
  // Striated limestone on the scarp and broken talus around the two lips of Northspring.
  for (let n = 0; n < 1860; n++) {
    const x = n < 670 ? r() * 1080 - 549 : r() * 2430 + 51;
    const z = -251 - 38 * cos(0.014 * x) - 15 * sin(0.038 * x) + 24 * (r() - 0.5);
    if (x < 183 || (x > 515 && sin(0.014 * x) < 0.43) || cos(0.047 * x) + 0.45 * sin(0.079 * x) < -0.1) continue;
    outcrop(x, z, 7 + 11 * r(), 2 + 7 * r(), 6 + 10 * r(), 0.48 * sin(0.015 * x) + r() * 0.44);
  }
  for (let j = 0; j < 280; j++) {
    const z = -540 + r() * 350,
      x = 232 - (z + 240) * 0.14 + (r() < 0.5 ? -1 : 1) * (8 + 19 * r());
    if ((z < -415 && z > -501) || cos(z * 0.091) > 0.05) outcrop(x, z, 5 + 9 * r(), 3 + r() * 8, 6 + r() * 9, r() * 3);
  }
  for (let j = 0; j < 1300; j++) {
    const z = -581 + 1120 * r(),
      x = channel(z) + (r() < 0.5 ? -1 : 1) * (bankWidth(z) - 1 + r() * 6);
    const w = 0.38 + 2.38 * r() ** 3;
    outcrop(x, z, w, w * 0.68, w * 0.86, r() * 6.28);
  }
  for (let j = 0; j < 580; j++) {
    const x = 205 + 2300 * r(),
      z = roadZ(x) + (r() < 0.5 ? -1 : 1) * (7 + 68 * r());
    if (!allowed(x, z, 3) || grainAt(fieldIndex(x, z))) continue;
    const habitat = habitatAt(x, z),
      profile = habitats[habitat];
    if (r() < profile.trees) plant(x, z, 6 + 7 * r(), habitat === 'heath' ? 7 : habitat === 'bank' ? 2 : 0);
    else if (r() < profile.stone)
      for (let i = 0; i < 4; i++) {
        let w = 0.35 + r() ** 3 * 2.9;
        outcrop(x + r() * 4, z + r() * 3, w, w * 0.74, w * 0.71, r() * 6.28);
      }
  }
  for (let i = 0; i < 7; i++) {
    const x = 2301 + i * 14.6,
      z = roadZ(x) + (i % 2 ? 1 : -1) * (10 + sin(i * 0.88) * 2);
    plant(x, z, 9 + r() * 5, 2);
  }
  // A damp, wooded ravine. Leave the channel and the footbridge clear.
  const beck = WATERCOURSES.find((w) => w.id === 'northspring')!;
  for (let i = 1; i < beck.knots.length; i++) {
    const [a, b] = beck.knots[i - 1],
      [u, v] = beck.knots[i];
    if (b > -250) break;
    const count = Math.ceil(Math.hypot(u - a, v - b) * 1.6);
    for (let k = 0; k < count; k++) {
      const t = k / count,
        side = r() < 0.5 ? -1 : 1;
      const z = b + t * (v - b),
        x = a + t * (u - a);
      const distance = 7 + r() ** 2 * 32;
      if (k % 3 === 0) {
        const w = 1.5 + r() * 5;
        outcrop(x + side * distance, z, w, w * (0.56 + 0.44 * r()), w * 0.86, r() * 6.28);
      } else if (distance > 16 && r() < 0.36) {
        plant(x + side * distance, z, 5 + 10 * r(), r() < 0.48 ? 2 : 1);
      } else plant(x + side * distance, z, 1.5 + 3.6 * r(), 3, true);
    }
  }
  // Break up the open scarp with broad, staggered ledges and small stands on the shoulders.
  for (let i = 0; i < 1550; i++) {
    const x = r() * 967 - 482,
      z = -195 - r() * 424;
    if (inValley(x, z) || glenlandWeight(x, z) > 0.4) continue;
    const y = surveyHeightAt(x, z);
    if (y < 7) continue;
    const drop = y - surveyHeightAt(x, z + 8);
    if (drop > 6 && drop < 27) outcrop(x, z, 9 + r() * 12, 5 + r() * 8, 10 + r() * 7, r() * 0.55);
    else if (drop < 5 && cos(0.056 * x + sin(z * 0.048)) > 0.07) plant(x, z, 6 + 10 * r(), r() < 0.4 ? 2 : 0);
  }
  // The Scar and the Downs: ledges crop out wherever the ground is steep, run
  // along the slope, and drop their broken stone below.
  const scar = mulberry32(60217);
  for (let i = 0; i < 9000; i++) {
    const x = -768 + scar() * 985, z = -760 + scar() * 1390, chance = scar(), a = scar(), h = scar(), turn = scar();
    if (glenlandWeight(x, z) < 0.35 || inValley(x, z)) continue;
    const y = surveyHeightAt(x, z);
    if (y < 7 || deadwoodAt(x, z) > 0.1) continue;
    const dx = surveyHeightAt(x + 4, z) - surveyHeightAt(x - 4, z), dz = surveyHeightAt(x, z + 4) - surveyHeightAt(x, z - 4);
    const steep = hypot(dx, dz) / 8;
    // Harder beds, one above another, so outcrops line up along the face.
    const seam = 0.5 + 0.5 * sin(y * 0.74 + 0.8 * sin(x * 0.021) + 0.6 * sin(z * 0.03));
    if (steep < 0.44 || chance > (steep - 0.4) * (0.35 + 1.7 * seam) || landscapeTrailDistance(x, z) < 6) continue;
    const yaw = Math.atan2(dx, dz) + (turn - 0.5) * 0.4, w = 6 + 11 * a;
    // (orc country has its own scanned rock: scarStone.ts)
    if (inScar(x, z)) continue;
    outcrop(x, z, w, 2.6 + 6 * h * min(1.3, steep), 4.5 + 4 * a, yaw);
    const l = hypot(dx, dz), u = -dx / l, v = -dz / l;
    for (let j = 0; j < 4; j++) {
      const run = 4 + scar() ** 1.4 * 15, cross = (scar() - 0.5) * w * 1.4, size = 0.35 + 2.7 * scar() ** 2.4;
      outcrop(x + u * run - v * cross, z + v * run + u * cross, size, size * 0.7, size * 0.8, scar() * 6.28);
    }
  }
  // Spoil and dressed blocks round the workings, and rubble under the crypt's bluffs.
  for (let i = 0; i < 150; i++) {
    const a = scar() * 6.28, out = scar(), d = 20 + 34 * out, w = 0.5 + 3.2 * scar() ** 2.5;
    outcrop(quarryLake.at[0] + cos(a) * d, quarryLake.at[1] + sin(a) * d, w, w * 0.8, w * 0.9, scar() * 6.28);
    if (i % 3) continue;
    // Blocks shed from the bluffs either side of the road into the Hollow.
    const side = scar() < 0.5 ? -1 : 1, s = 0.5 + 2.6 * scar() ** 2;
    outcrop(CRYPT_AT[0] + side * (9 + 26 * scar()), CRYPT_AT[1] + 50 + 18 * scar(), s, s * 0.7, s * 0.9, scar() * 6.28);
  }
  // Boulders and scrub down the Grey Beck.
  for (let i = 0; i < 2600; i++) {
    const x = -470 + 520 * scar(), z = -270 + 690 * scar(), k = scar(), s = scar();
    const wet = dampness(x, z);
    if (wet < 0.35 || k > wet) continue;
    if (s < 0.45) outcrop(x, z, 0.4 + 5 * s * s, 0.3 + 2.8 * s * s, 0.4 + 4 * s * s, k * 40);
    else if (s < 0.62) plant(x, z, 1.4 + 6 * (s - 0.45), 3, true);
  }
  // Fractured shelves rise above the cuttings. Keep the bridge channel open.
  for (const [a, b, side] of [
    [348, 445, -1],
    [844, 1021, -1],
    [1005, 1090, -1],
    [1105, 1213, 1],
    [1695, 1825, 1],
    [1902, 2045, -1],
    [2270, 2369, 1],
  ]) {
    for (let i = 0; i < (b - a) * 1.36; i++) {
      const x = a + r() * (b - a),
        z = roadZ(x) + side * (21 + 88 * r());
      const y = surveyHeightAt(x, z),
        rise = y - surveyHeightAt(x, z - side * 10);
      if (rise > 3.7 && sin(0.083 * x + 0.027 * z) > 0.51) {
        if (r() < 0.59) plant(x, z, 6 + 7 * r(), 1);
        else plant(x, z, 2 + 3 * r(), 3, true);
      } else if (rise < 5.4 && r() < 0.75) plant(x, z, 8 + 11 * r(), r() < 0.26 ? 2 : 1);
    }
  }
  // The two pillars at Gull Ridge are remnants of one tilted seam. Bury the
  // foot in a fan of broken slabs, keeping the roadward face open.
  for (const [x, z, w, h, d, yaw] of [
    [2214, 111, 6.8, 11.8, 5.2, 0.34],
    [2219, 114, 5.1, 7.6, 4.2, 0.52],
  ]) {
    const y = surveyHeightAt(x, z);
    const cell = add(x === 2214 ? 6 : 4, x, y + h * 0.31, z, w, h, d, yaw, 0xa49b8a);
    cell.solids.push({ pos: new V(x, y + h * 0.31, z), half: new V(w * 0.39, h * 0.46, d * 0.4), angle: yaw });
    shade(x, z, w, 0.81);
  }
  for (const x of [2058, 2090, 2159, 2206, 2281, 2372]) {
    for (let j = 0; j < 4; j++) plant(x + r() * 19, roadZ(x) - 19 - r() * 27, 8 + r() * 7, 7);
  }
  const talus = mulberry32(4732);
  for (let i = 0; i < 38; i++) {
    const theta = talus() * 6.28,
      size = 1 - talus() ** 0.7;
    const radius = 3 + (1 - size) * 6;
    const x = 2216 + cos(theta) * radius * 1.2,
      z = 112 + sin(theta) * radius;
    if (abs(roadZ(x) - z) > 9) outcrop(x, z, 0.6 + 5 * size, 0.5 + 4.6 * size, 0.5 + 3.5 * size, 0.31 + 0.69 * talus());
  }
  // Tributary shelves follow the widening channel. Scatter in groups so
  // that rock faces alternate with wooded gaps along the water.
  const shelf = mulberry32(87419);
  const tributary = WATERCOURSES.find(w => w.id === 'lantern')!;
  for (let i = 0; i < 104; i++) {
    const z = 78 - i * 3.65;
    const side = i % 2 ? -1 : 1;
    const k = tributary.knots.findIndex(point => point[1] >= z);
    const a = tributary.knots[k-1], b = tributary.knots[k];
    const centre = a[0] + (b[0]-a[0]) * (z-a[1])/(b[1]-a[1]);
    const half = landscapeWaterAt(centre,z,true,'lantern')!.half;
    const seam = sin(.091*z+side*1.6);
    for (let j=0;j<8;j++) {
      const offset = 1.8 + shelf()**1.5*24;
      const x = centre+side*(half+offset), b = z+8*shelf()-4;
      if (z < -190 && landscapeTrailDistance(x,b) < 8) continue;
      if (seam+shelf()>.57) {
        const size = min(offset,1.2+shelf()**2*9);
        outcrop(x,b,size,size*(.54+.55*shelf()),size*1.19,.22+shelf()*.51);
      } else if (offset>6 && shelf()<.49) plant(x,b,5+shelf()*10,shelf()<.56?2:1);
      else plant(x,b,1.1+2.6*shelf(),3,true);
    }
  }
  // Follow the contours from an exposed headwall down to its apron.
  // Sample relief on both sides so isolated flat fields never grow cliffs.
  const stoneSeed = mulberry32(19721);
  for (let i = 0; i < 1250; i++) {
    const z = i < 300 ? 75 - stoneSeed() * 288 : -497 + stoneSeed() * 889;
    const x =
      i < 300
        ? 820 + Math.max(0, 60 - z) * 0.25 + (i % 2 ? 1 : -1) * (22 + stoneSeed() * 66)
        : 211 + stoneSeed() * 2280;
    if (!allowed(x, z, 9) || landscapeTrailDistance(x, z) < 15) continue;
    const h = surveyHeightAt(x, z);
    if (h < 8) continue;
    const dx = surveyHeightAt(x - 5, z) - surveyHeightAt(x + 5, z);
    const dz = surveyHeightAt(x, z - 5) - surveyHeightAt(x, z + 5);
    const rise = hypot(dx, dz);
    if (rise < 6.3 || stoneSeed() > 0.65) continue;
    const u = dx / rise,
      v = dz / rise,
      yaw = Math.atan2(u, v);
    const length = 7 + stoneSeed() * 9;
    outcrop(x, z, length, Math.min(14, 3 + rise * 0.52), 5 + stoneSeed() * 3, yaw);
    for (let j = 0; j < 9; j++) {
      const run = 3 + stoneSeed() ** 1.3 * 12;
      const cross = (stoneSeed() - 0.5) * length;
      const a = x + u * run - v * cross,
        b = z + v * run + u * cross;
      if (landscapeTrailDistance(a, b) < 6 || surveyHeightAt(a, b) > h - 1) continue;
      const w = (0.26 + stoneSeed() ** 2 * 3.7) * (1 - run * 0.047);
      outcrop(a, b, w, w * (0.44 + 0.37 * stoneSeed()), w * 0.7, yaw + stoneSeed() * 1.4);
    }
  }
  const seaRock = plantCoast({ plant, shade, allowed });
  // Bake soft shade under projecting eaves even outside the sun shadow map.
  for (const [x, z, w] of [
    [304, 81, 4],
    [631, 85, 4],
    [607, 80, 10],
    [614, 85, 6],
    [754, 99, 6],
    [1371, 96, 3],
    [1385, 86, 11],
    [1390, 93, 6],
    [1359, 90, 6],
  ]) {
    shade(x, z, w * 1.6, 0.85);
    shade(x + 1.5, z + 1.4, w * 1.36, 0.8);
  }
  for (const mat of ['s', 'paving', 'damp', 'moss']) {
    scan(mat);
    scan(mat, true);
  }
  const scenery = roadside(root, contacts, film);
  scarStone(root, contacts, film, seaRock);

  const orchard = orchardStems((x, z, pad) => allowed(x, z, pad) && !occupied.has(floor(x / 3.8) * 5000 + floor(z / 3.8)));
  for (const t of orchard) shade(t.x, t.z, t.h * 0.42, 0.6);
  const grove = groves(scatter, [...stems, ...orchard], leaves);
  hedgerows((x, z, h, a, b) => {
    const w = h * (0.9 + 0.4 * a), y = surveyHeightAt(x, z) - 0.08, tint = new T.Color(shades[floor(b * shades.length)]).convertLinearToSRGB().multiplyScalar(0.9 + 0.2 * a);
    scatter.add(3, new T.Matrix4().compose(new V(x, y, z), new T.Quaternion().setFromAxisAngle(unitY, a * 6.28), new V(w, h, w)), tint);
    shade(x, z, 1.5, 0.6);
  });
  farmstead(root);
  const wood = makeWood(root, contacts, (x, z, pad) => allowed(x, z, pad) && !grainAt(fieldIndex(x, z)), shade);
  dressTradeRoute(root);
  finish();
  const litter = forestFloor(root, fast);
  for (const cell of cells.values()) {
    for (const [k, items] of cell.items) for (const { matrix, colour } of items) scatter.add(k, matrix, colour);
    cell.items.clear();
  }
  scatter.build();
  const sward = distantGrass(open);
  const banks = margins(root, film, fast);
  const flowers = meadowFlowers(open), sown = crops(root);
  const foam = fallSpray(root, r, night);
  let wasX = Infinity,
    wasZ = Infinity,
    wasHere = true;
  function update(dt: number, p: T.Vector3, dark: number, wet: number, light: T.Vector3, moisture = wet, gust = 1, here = true) {
    fieldTime.value += dt;
    sun.copy(light);
    night.value = dark;
    rain.value = wet;
    film.value = Math.max(wet, moisture);
    breath.value = gust;
    sward(p);
    flowers(p);
    // Out of sight of it all: one last round, to take up what was laid for the walker, and rest.
    root.visible = here;
    if (!here && !wasHere) return;
    wasHere = here;
    foam(p);
    grove(p);
    litter(p, moisture);
    scenery(p);
    wood(p, gust, moisture);
    contacts.update(p);
    banks(p);
    sown(p);
    if(tracks.begin(dt,p,moisture) && Math.abs(p.y-surveyHeightAt(p.x,p.z))<2.65)
      tracks.press(p.x,p.z,.49,.89);
    if (Math.abs(p.x - wasX) + Math.abs(p.z - wasZ) < 4) return;
    wasX = p.x;
    wasZ = p.z;
    for (const c of cells.values()) {
      const distance = hypot(p.x - c.x, p.z - c.z);
      const active = distance < 94;
      if (c.active !== active) {
        c.active = active;
        for (const s of c.solids) {
          if (active) s.collider = physics.addBox(s.pos, s.half, new T.Quaternion().setFromAxisAngle(unitY, s.angle));
          else if (s.collider) {
            physics.removeStatic(s.collider);
            s.collider = undefined;
          }
        }
      }
    }
  }
  return { root, update };
}
function fallSpray(root: T.Group, r: () => number, night: { value: number }) {
  const group = new T.Group();
  group.name = 'Northspring Falls';
  root.add(group);
  const course = WATERCOURSES.find((w) => w.id === 'northspring')!;
  const sheet = new T.PlaneGeometry(1, 1, 48, 18);
  const sprayGeometry = new T.BufferGeometry();
  sprayGeometry.setAttribute(
    'position',
    new T.BufferAttribute(
      Float32Array.from({ length: 380 * 3 }, () => r()),
      3,
    ),
  );
  // Use the two steep reaches of the actual beck. A free sheet accelerates over the
  // ledge, while the strip beneath it still follows the surveyed water level.
  for (let i = 1; i < course.knots.length; i++) {
    const [x, z, y] = course.knots[i - 1],
      [X, Z, Y] = course.knots[i];
    if (y - Y < 10 || y - Y < Math.hypot(x - X, z - Z)) continue;
    const uniforms = {
      night,
      clock: fieldTime,
      lip: { value: new V(x, y, z) },
      pool: { value: new V(X, Y, Z) },
      width: { value: course.width },
    };
    const arc = `uniform float clock, width;
 uniform vec3 lip,pool;
 vec3 cascade(float u,float t){
 vec3 axis=normalize(vec3(pool.z-lip.z,0.,lip.x-pool.x));
 vec3 p=mix(lip,pool,vec3(t,t*t,t));
 p+=axis*(u*width*(.98+.09*t+.048*sin(t*13.+clock)));
 p.y+=.17+.12*sin(u*15.+t*8.)+.055*sin(u*51.+t*12.-clock*7.);
 p.z+=.19*t*sin(u*21.+t*3.);
 return p;
 }`;
    const water = new T.Mesh(
      sheet,
      new T.ShaderMaterial({
        uniforms,
        side: T.DoubleSide,
        transparent: true,
        depthWrite: false,
        vertexShader:
          arc +
          `
 varying vec2 v;
 void main(){
 v=vec2(uv.x*2.-1.,1.-uv.y);
 gl_Position=projectionMatrix*viewMatrix*vec4(cascade(v.x,v.y),1.);
 }`,
        fragmentShader: `varying vec2 v;uniform float clock,night;
 void main(){
 float u=v.x+.024*sin(17.*v.x+v.y*3.)+.006*sin(v.y*18.-clock*8.+v.x*21.);
 float t=v.y-clock*.71;
 float stream=sin(41.*u+sin(17.*u)+t*4.)+.52*sin(78.*u-7.*t)+.48*cos(117.*u+5.*t);
 float fleck=sin(91.*u+29.*t+sin(47.*u-t*12.));
 float beads=sin(130.*u+41.*t+2.*fleck)+cos(83.*t+6.*stream);
 float froth=smoothstep(-.94,1.37,stream+.71*fleck+.4*beads)+.64*smoothstep(.69,1.,v.y);
 vec3 color=mix(vec3(.22,.396,.426),vec3(.88,.965,.973),min(1.,.17+.81*froth));
 float alpha=(1.-smoothstep(.62,1.,abs(u)-.1*stream))*(.64+.23*froth);
 gl_FragColor=sRGBTransferEOTF(vec4(color*mix(vec3(1.),vec3(.31,.42,.59),night),alpha));
 #include <colorspace_fragment>
 }`,
      }),
    );
    water.frustumCulled = false;
    group.add(water);
    const spray = new T.Points(
      sprayGeometry,
      new T.ShaderMaterial({
        uniforms,
        transparent: true,
        depthWrite: false,
        vertexShader:
          arc +
          `varying float fade;
 void main(){
 float t=fract(position.z+clock*.79);
 vec3 p=cascade(position.x*2.-1.,.73+.29*t);
 p.y+=position.y*2.9*t;
 p.z+=position.y*t*1.6;
 vec4 mv=viewMatrix*vec4(p,1.);
 fade=.49*sin(t*3.14159);
 gl_Position=projectionMatrix*mv;
 gl_PointSize=clamp(610./max(1.,-mv.z),1.,34.);
 }`,
        fragmentShader: `varying float fade;uniform float night;void main(){
 float v=length(gl_PointCoord-.5);
 gl_FragColor=vec4(vec3(.84,.95,.98)*(1.-night*.82),fade*(1.-smoothstep(.06,.5,v)));}`,
      }),
    );
    spray.frustumCulled = false;
    group.add(spray);
  }
  return (p: T.Vector3) => {
    group.visible = hypot(p.x - 265, p.z + 450) < 950;
  };
}
