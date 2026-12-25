// The rock of the Scar in orc country: the photographed cliff faces of the
// King's Road, set as the walls of the Kings' Hollow and as ledges wherever the
// scarp stands steep. Full scans beside the path, folded down to a few hundred
// faces across the valley.
import { thinned } from '../thinned';
import * as T from 'three';
import { mulberry32, fbm } from '../../core/math';
import { surveyHeightAt as ground } from '../terrainHeight';
import { landscapeTrailDistance } from '../landscape/layout';
import { Scatter } from '../scatter';
import { rockScan, rockSkin } from './scanStone';
import type { RockContacts } from './rockCollision';
import { CRYPT_AT, HOLLOW, hollowHalf, reserved } from './glenlands';
import { wayGap } from './woods';
const { PI, atan, atan2, hypot, sin, max, min } = Math;
const V = T.Vector3;

/** Where this rock replaces the plain outcrops. */
export const inScar = (x: number, z: number) => (x > -470 && x < 40 && z > -640 && z < -286) || (x > -850 && x <= -470 && z > -620 && z < -300);

/** x, z, foot (absolute metres), width, height, depth, yaw of the photographed side, lean */
export type Slab = [key: 'cliff' | 'boulder', x: number, z: number, y: number, w: number, h: number, d: number, yaw: number, lean: number];
export function scarSlabs() {
  const out: Slab[] = [], r = mulberry32(52107), [cx, cz] = CRYPT_AT, H = HOLLOW;
  const wall = (dx: number, dz: number, yaw: number, w: number, h: number, lift: number, d = 6 + 3 * r()) =>
    out.push(['cliff', cx + dx, cz + dz, H.floor + lift, w, h, d, yaw + 0.22 * (r() - 0.5), 0.1 * (r() - 0.5)]);
  for (const side of [-1, 1]) {
    for (let dz = 0; dz < H.mouth + 4; dz += 4.8 + 1.5 * r()) {
      // Both beds follow the wall as it closes on the gate.
      const pinch = hollowHalf(dz + 1.5) - hollowHalf(dz - 1.5), yaw = -side * (PI / 2) - side * atan(pinch / 3) * 0.8, half = hollowHalf(dz);
      wall(side * (half + 1.2), dz, yaw, 9 + 4 * r(), 9.5 + 4 * r(), -1.4, 6);
      wall(side * (half + 4.6), dz + 2.2, yaw, 12 + 5 * r(), 13 + 4 * r() - (dz > 34 ? 3 : 0), 6.5, 9);
      if (dz < 30) wall(side * (half + 8.4), dz + 0.8, yaw, 13 + 5 * r(), 9 + 3 * r(), 16, 9);
      for (let k = 0; k < 6; k++) {
        const s = 0.4 + 2.3 * r() ** 2.6, x = cx + side * (half - 0.3 - 2.2 * r()), z = cz + dz + 6 * (r() - 0.5);
        if (z > cz + 4) out.push(['boulder', x, z, ground(x, z) - 0.3 * s, s, s * 0.75, s * 0.85, r() * 6.28, 0]);
      }
    }
    // The shoulders behind the gate, looking back up the court.
    wall(side * 17.5, 37.5, -side * 2.3, 13, 13, -1.5);
    wall(side * 21, 40, -side * 2.3, 15, 14, 7);
    // Bluff ends, turned to face the traveller coming up the road.
    wall(side * 13.5, H.mouth + 5, side * 0.35, 12, 13, -3);
    wall(side * 21, H.mouth + 4, side * 0.1, 15, 14, -4);
    wall(side * 24, H.mouth - 2, side * 0.2, 16, 12, 6);
    wall(side * 33, H.mouth, side * 0.4, 14, 12, -4);
    // Rock shouldering up round the temple front.
    wall(side * 19.4, -4, -side * 0.75, 11, 16, 0);
    wall(side * 20.5, -8, -side * 0.3, 14, 25, 4);
    wall(side * 13.5, -13.5, 0, 13, 13, 16);
    wall(side * 7.5, -15.5, side * 0.12, 13, 12, 25);
  }
  wall(0, -17, 0, 16, 13, 26);
  // The bank between the gate and the road comes down in two broken steps.
  wall(24, H.mouth + 7.5, 0.45, 15, 12, -4, 7);
  wall(31.5, H.mouth + 5, 0.6, 15, 11.5, -5, 7);
  wall(28, H.mouth + 1.5, 0.35, 14, 9, 4, 7);
  // Everywhere else the scarp breaks out in beds, one line of ledges over another.
  const taken: number[][] = [], q = mulberry32(8117);
  for (let i = 0; i < 16000 && taken.length < 330; i++) {
    const x = -840 + 870 * q(), z = -630 + 330 * q(), a = q(), b = q(), turn = q();
    const y = ground(x, z);
    if (y < 10 || hypot(x - cx, z - cz - 16) < 44 || reserved(x, z, 11) || wayGap(x, z) < 8 || landscapeTrailDistance(x, z) < 8) continue;
    const dx = ground(x + 5, z) - ground(x - 5, z), dz = ground(x, z + 5) - ground(x, z - 5), steep = hypot(dx, dz) / 10;
    const seam = 0.5 + 0.5 * sin(y * 0.62 + 0.8 * sin(x * 0.021) + 0.6 * sin(z * 0.03));
    if (steep < 0.52 || a > (steep - 0.4) * (0.25 + 2.1 * seam) || fbm(x / 60 + 3, z / 60, 2) < 0.36) continue;
    const w = 13 + 12 * b;
    if (taken.some((t) => hypot(t[0] - x, t[1] - z) < (t[2] + w) * 0.32)) continue;
    taken.push([x, z, w]);
    const u = -dx / (steep * 10), v = -dz / (steep * 10), toe = ground(x + u * 5, z + v * 5), rear = ground(x - u * 6, z - v * 6);
    const top = min(rear + 1.6, y + 3 + 6 * a), foot = toe - 1.6;
    out.push(['cliff', x, z, foot, w, max(4.5, (top - foot) * 1.1), 7 + 4 * b, atan2(u, v) + (turn - 0.5) * 0.4, (turn - 0.5) * 0.08]);
    for (let k = 0; k < 5; k++) {
      const s = 0.5 + 2.6 * q() ** 2.4, run = 5 + 11 * q(), cross = (q() - 0.5) * w, X = x + u * run - v * cross, Z = z + v * run + u * cross;
      if (!reserved(X, Z, 2) && wayGap(X, Z) > 3) out.push(['boulder', X, Z, ground(X, Z) - 0.3 * s, s, s * 0.72, s * 0.85, q() * 6.28, 0]);
    }
  }
  return out;
}

/** The rock of the Scar, and `coast`, the same faces weathered pale and gold by the sea. */
export function scarStone(root: T.Group, contacts: RockContacts, rain: { value: number }, coast: Slab[] = []) {
  const scatter = new Scatter('Rock of the Scar', 48, 40), scar = scarSlabs(), slabs = [...scar, ...coast];
  const files = { cliff: 'namaqualand_cliff_02', boulder: 'rock_face_02' } as const;
  void Promise.all((['cliff', 'boulder'] as const).map(async (key, id) => {
    const rock = await rockScan(files[key]), { full, half, far } = rock;
    scatter.kind(id, { name: 'Scar ' + key, material: rockSkin(rock, rain, [1.4, 1.6, 1.66]), reach: key === 'cliff' ? 1100 : 190, shadowFrom: 1, tiers: [
      ...(key === 'cliff' ? [{ geometry: thinned(far, 0.3) }, { geometry: far, within: 420 }] : [{ geometry: far }]),
      { geometry: half, within: key === 'cliff' ? 170 : 46 },
      { geometry: full, within: key === 'cliff' ? 44 : 14 },
    ] });
    const turn = new T.Quaternion();
    slabs.forEach(([k, x, z, y, w, h, d, yaw, lean], i) => {
      if (k !== key) return;
      const m = new T.Matrix4().compose(new V(x, y, z), turn.setFromEuler(new T.Euler(0, yaw, lean, 'YXZ')).clone(), new V(w, h, d));
      const light = 0.76 + (0.42 * ((i * 97) % 23)) / 23;
      scatter.add(id, m, i < scar.length ? new T.Color().setScalar(light) : new T.Color(1.34 * light, 1.12 * light, 0.86 * light));
      contacts.add(half, m);
    });
  })).then(() => {
    scatter.build();
    root.add(scatter.group);
  }).catch((e) => console.warn('Could not load the rock of the Scar', e));
}
