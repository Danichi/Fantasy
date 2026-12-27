// What lies under the trees: moss, woodrush, leaf drift, ferns, needles and
// windfall with fungi. Twelve-metre plots are grown around the walker from the
// canopy survey and let go again behind them.
import { Scatter, type Block } from '../scatter';
import { sparser, thinned } from '../thinned';
import * as T from 'three';
import { mulberry32, fbm } from '../../core/math';
import { surveyHeightAt } from '../terrainHeight';
import { countrySoil } from './fields';
import { litterModels } from './litter';
import { scan } from './masonry';
import { inValley } from './layout.js';
import { GRAVEWOOD_AT } from './glenlands';
import { canopy, damp, deadwoodAt, woodAt } from './woods';
import { reserved } from './glenlands';
const V = T.Vector3, PLOT = 12;

export function forestFloor(root: T.Group, fast: boolean) {
  const models = litterModels();
  const leaf = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  const cushion = new T.MeshStandardMaterial({
    map: scan('grass'), normalMap: scan('grass', true), normalScale: new T.Vector2(0.44, 0.44),
    roughness: 0.96, vertexColors: true, side: T.DoubleSide, color: new T.Color(5.6, 6.8, 9),
  });
  const bark = new T.MeshStandardMaterial({ map: scan('bark'), normalMap: scan('bark', true), vertexColors: true, roughness: 0.94, color: new T.Color(1.5, 1.35, 1.2) });
  const far = fast ? 26 : 38;
  // Sink the smallest things into the ground before they are dropped.
  for (const m of [leaf, cushion, bark]) {
    m.customProgramCacheKey = () => 'glen-floor-' + (m === leaf ? 'leaf' : m === cushion ? 'moss' : 'bark');
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      transformed*=1.-smoothstep(${(far * 0.55).toFixed(1)},${(far - 1).toFixed(1)},distance(cameraPosition.xz,instanceMatrix[3].xz));`);
    };
  }
  // One crowd for the whole floor: plain versions beyond a few steps, and nothing behind the walker.
  const crowd = new Scatter('Forest floor plots', PLOT, 0), white = new T.Color(1, 1, 1);
  models.forEach((geometry, id) => {
    // (one leaf in three, or six, and larger; the solid ones simply plainer)
    const less = (n: number) => ([2, 3, 6, 8, 9].includes(id) ? sparser(geometry, n) : thinned(geometry, 0.9 / n));
    crowd.kind(id, { name: 'Glen understory', material: id < 2 ? cushion : id === 7 ? [bark, leaf] : leaf, reach: 999, shadowFrom: 9, tiers: id === 7 ? [{ geometry }] : [{ geometry: less(6) }, { geometry: less(3), within: 27 }, { geometry, within: 13 }] });
  });
  root.add(crowd.build().group);
  const plots = new Map<string, Block | null>();
  function grow(i: number, j: number) {
    const r = mulberry32(Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ 611), spots = new Map<number, { m: T.Matrix4; c: T.Color }[]>();
    const cx = (i + 0.5) * PLOT, cz = (j + 0.5) * PLOT;
    if (canopy(cx, cz) + canopy(cx - 5, cz) + canopy(cx + 5, cz) + canopy(cx, cz - 5) + canopy(cx, cz + 5) > 0.08)
      for (let k = 0; k < (fast ? 90 : 170); k++) {
        const x = (i + r()) * PLOT, z = (j + r()) * PLOT, chance = r(), pick = r(), turn = r() * 6.28, bulk = r();
        const shade = canopy(x, z);
        if (shade < 0.12 + 0.6 * chance || inValley(x, z) || reserved(x, z)) continue;
        const [y, dx, dz, wear] = countrySoil(x, z, surveyHeightAt);
        if (wear > 0.2 || Math.hypot(dx, dz) > 0.95) continue;
        const wet = damp(x, z) + 0.7 * (fbm(x / 9, z / 9, 2) - 0.3), dead = deadwoodAt(x, z) > 0.4;
        const pines = !dead && woodAt(x, z) > 0.3 && z < -480;
        let id: number;
        if (dead) id = pick < 0.24 ? 4 : pick < 0.42 ? 3 : pick < 0.6 ? 6 : pick < 0.6 + 0.24 * wet ? 0 : pick < 0.9 ? 1 : pick < 0.955 ? 7 : 9;
        else if (pines) id = pick < 0.46 ? 6 : pick < 0.6 ? 0 : pick < 0.74 ? 1 : pick < 0.93 ? 9 : pick < 0.96 ? 7 : 2;
        else id = pick < 0.24 + 0.2 * wet ? (bulk < 0.5 ? 0 : 1) : pick < 0.56 ? 4 : pick < 0.72 ? 5 : pick < 0.8 ? 2 : pick < 0.972 ? 8 + (wet > 0.25 ? 1 : 0) : 7;
        const s = id >= 8 ? 0.6 + 0.8 * bulk : id === 7 ? 0.9 + 1.3 * bulk : 0.6 + 0.95 * bulk;
        const m = new T.Matrix4().makeRotationY(turn), e = m.elements;
        // Shear flat things into the slope. Ferns still stand upright.
        e[1] = dx * e[0] + dz * e[2];
        e[9] = dx * e[8] + dz * e[10];
        if (!spots.has(id)) spots.set(id, []);
        spots.get(id)!.push({ m: m.scale(new V(s, s, s)).setPosition(x, y + 0.008, z), c: white });
      }
    return spots.size ? crowd.plant(spots) : null;
  }
  let at = '';
  const queue: [string, number, number][] = [];
  return (eye: T.Vector3, wet: number) => {
    bark.roughness = 0.94 - 0.34 * wet;
    const a = Math.floor(eye.x / PLOT), b = Math.floor(eye.z / PLOT), key = a + ',' + b;
    if (key !== at) {
      at = key;
      queue.length = 0;
      const keep = new Set<string>(), n = Math.ceil(far / PLOT);
      if ((eye.x < 330 && eye.x > -810) || Math.hypot(eye.x - GRAVEWOOD_AT[0], eye.z - GRAVEWOOD_AT[1]) < 320 || Math.hypot(eye.x - 2284, eye.z + 986) < 330)
        for (let i = a - n; i <= a + n; i++) for (let j = b - n; j <= b + n; j++) {
          if (Math.hypot((i + 0.5) * PLOT - eye.x, (j + 0.5) * PLOT - eye.z) > far + PLOT * 0.8) continue;
          const id = i + ',' + j;
          keep.add(id);
          if (!plots.has(id)) queue.push([id, i, j]);
        }
      for (const [id, made] of plots) if (!keep.has(id)) {
        if (made) crowd.lift(made);
        plots.delete(id);
      }
      queue.sort((p, q) => Math.hypot(q[1] - a, q[2] - b) - Math.hypot(p[1] - a, p[2] - b));
    }
    // A few plots a frame: nearest first, so a sprint never stalls on moss.
    for (let n = plots.size === 0 ? 99 : 3; n > 0 && queue.length; n--) {
      const [id, i, j] = queue.pop()!;
      plots.set(id, grow(i, j));
    }
  };
}
