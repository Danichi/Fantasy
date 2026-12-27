// The planted woods. Every stem joins the country's scatter, which draws far
// hillsides as cheap silhouettes and the trees around the walker in full; here
// they also get trunks to bump into.
import * as T from 'three';
import { physics } from '../../physics/physics';
import { surveyHeightAt } from '../terrainHeight';
import { mulberry32 } from '../../core/math';
import { kinds as living, species, type Species } from './species';
import { woodModel, type TreeKind } from './deadwood';
import type { Stem } from './woods';
import type { Scatter } from '../scatter';
import { sparser, thinned } from '../thinned';
const V = T.Vector3;
const PLOT = 32;
type Placed = { at: T.Vector3; r: number; tall: number };

export function groves(scatter: Scatter, stems: Stem[], material: T.Material) {
  const plots = new Map<string, { trees: Placed[]; solids: ReturnType<typeof physics.addBox>[] | null; x: number; z: number }>();
  for (const k of [...living, 19, 20, 21, 22] as TreeKind[]) {
    const dead = k >= 19, far = woodModel(k, 0), near = woodModel(k, 1), bare = sparser(far, 2), least = sparser(far, 5), some = thinned(near, 0.4);
    // (`some` has lost most of its twigs: good enough for a shadow, not to be looked at)
    scatter.kind(k, { name: dead ? 'Dead timber' : 'Trees', material, reach: 1250, shadowFrom: dead ? 3 : 1, shade: some, tiers: [
      // (bare trees across a valley: every other one is plenty)
      ...(dead
        ? [{ geometry: least, every: 2 }, { geometry: least, within: 420 }, { geometry: bare, within: 210 }, { geometry: far, within: 90 }]
        : [{ geometry: least }, { geometry: bare, within: 420 }, { geometry: far, within: 170 }]),
      { geometry: near, within: 70 },
      { geometry: woodModel(k, 2), within: 30 },
      { geometry: woodModel(k, 3), within: 10 },
    ] });
  }
  const spin = new T.Quaternion(), e = new T.Euler(), size = new V();
  for (const t of stems) {
    const r = mulberry32(Math.floor(t.seed * 1e9)), y = surveyHeightAt(t.x, t.z);
    if (y < 0.35) continue;
    const wood = t.kind >= 19, lean = wood ? 0.17 : 0.05;
    spin.setFromEuler(e.set((r() - 0.5) * lean, r() * 6.28, (r() - 0.5) * lean));
    const w = t.h * (wood ? 0.95 + 0.5 * r() : 0.84 + 0.32 * r());
    const at = new V(t.x, y - 0.03 * t.h * 0.4, t.z);
    const c = new T.Color(species[t.kind as Species]?.foliage ?? 0x6b6759).convertLinearToSRGB().multiplyScalar(0.8 + 0.38 * r());
    // Living trees at the border of the dead wood are failing.
    if (t.dead && !wood) c.lerp(new T.Color(0.42, 0.36, 0.2), 0.45);
    const p: Placed = { at, r: (t.kind === 19 || t.kind === 22 ? 0.05 : 0.031) * w, tall: t.h };
    scatter.add(t.kind, new T.Matrix4().compose(at, spin, size.set(w, t.h, w)), c);
    const px = Math.floor(t.x / PLOT), pz = Math.floor(t.z / PLOT), pid = px + ',' + pz;
    if (!plots.has(pid)) plots.set(pid, { trees: [], solids: null, x: (px + 0.5) * PLOT, z: (pz + 0.5) * PLOT });
    plots.get(pid)!.trees.push(p);
  }
  const last = new V(Infinity, 0, 0);
  function solidify(eye: T.Vector3) {
    for (const p of plots.values()) {
      const d = Math.max(Math.abs(eye.x - p.x), Math.abs(eye.z - p.z)) - PLOT / 2;
      if (!p.solids && d < 26)
        p.solids = p.trees.filter((t) => t.tall > 2.8).map((t) => physics.addBox(new V(t.at.x, t.at.y + t.tall * 0.22, t.at.z), new V(t.r, t.tall * 0.26, t.r)));
      else if (p.solids && d > 44) {
        for (const s of p.solids) physics.removeStatic(s);
        p.solids = null;
      }
    }
  }
  return (eye: T.Vector3) => {
    if ((eye.x - last.x) ** 2 + (eye.z - last.z) ** 2 < 6) return;
    last.copy(eye);
    solidify(eye);
  };
}
