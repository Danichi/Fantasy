// Draws the planted woods. Far hillsides are frozen 96 m blocks of cheap
// silhouettes, culled as blocks. Around the walker each stem is lifted out of
// its block into one of three detailed sets shared by the whole district.
import * as T from 'three';
import { physics } from '../../physics/physics';
import { surveyHeightAt } from '../terrainHeight';
import { mulberry32 } from '../../core/math';
import { species, type Species } from './species';
import { woodModel, type TreeKind } from './deadwood';
import type { Stem } from './woods';
const V = T.Vector3;
const BLOCK = 96, PLOT = 32;
type Placed = { m: T.Matrix4; c: T.Color; at: T.Vector3; kind: TreeKind; r: number; tall: number };

export function groves(root: T.Group, stems: Stem[], material: T.Material, fast: boolean) {
  const group = new T.Group();
  group.name = 'Glen woods';
  root.add(group);
  const reach = fast ? [58, 21, 6] : [84, 30, 9];
  const horizon = fast ? 820 : 1200;
  const blocks = new Map<string, { x: number; z: number; sets: Map<TreeKind, { all: Placed[]; mesh: T.InstancedMesh; whole: boolean }> }>();
  const plots = new Map<string, { trees: Placed[]; solids: ReturnType<typeof physics.addBox>[] | null; x: number; z: number }>();
  const kinds = new Set<TreeKind>();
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
    const p: Placed = { m: new T.Matrix4().compose(at, spin, size.set(w, t.h, w)), c, at, kind: t.kind, r: (t.kind === 19 || t.kind === 22 ? 0.05 : 0.031) * w, tall: t.h };
    kinds.add(t.kind);
    const bx = Math.floor(t.x / BLOCK), bz = Math.floor(t.z / BLOCK), id = bx + ',' + bz;
    if (!blocks.has(id)) blocks.set(id, { x: (bx + 0.5) * BLOCK, z: (bz + 0.5) * BLOCK, sets: new Map() });
    const sets = blocks.get(id)!.sets;
    if (!sets.has(t.kind)) sets.set(t.kind, { all: [], mesh: null!, whole: true });
    sets.get(t.kind)!.all.push(p);
    const px = Math.floor(t.x / PLOT), pz = Math.floor(t.z / PLOT), pid = px + ',' + pz;
    if (!plots.has(pid)) plots.set(pid, { trees: [], solids: null, x: (px + 0.5) * PLOT, z: (pz + 0.5) * PLOT });
    plots.get(pid)!.trees.push(p);
  }
  const far = new Map<TreeKind, T.BufferGeometry>();
  for (const k of kinds) far.set(k, woodModel(k, 0));
  for (const b of blocks.values())
    for (const [kind, set] of b.sets) {
      const mesh = (set.mesh = new T.InstancedMesh(far.get(kind)!, material, set.all.length));
      set.all.forEach((p, i) => { mesh.setMatrixAt(i, p.m); mesh.setColorAt(i, p.c); });
      mesh.computeBoundingSphere();
      mesh.boundingSphere!.radius += 2;
      mesh.name = 'Glen woods, distant';
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  const room = fast ? [420, 90, 14] : [760, 150, 24];
  const near = new Map<TreeKind, T.InstancedMesh[]>();
  for (const k of kinds)
    near.set(k, [1, 2, 3].map((tier) => {
      const mesh = new T.InstancedMesh(woodModel(k, tier), material, room[tier - 1]);
      mesh.setColorAt(0, new T.Color());
      mesh.count = 0;
      mesh.name = k >= 19 ? 'Dead timber' : 'Glen woods';
      mesh.castShadow = tier > 1 || !fast;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      group.add(mesh);
      return mesh;
    }));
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
    for (const tiers of near.values()) for (const m of tiers) m.count = 0;
    for (const b of blocks.values()) {
      const d = Math.hypot(eye.x - b.x, eye.z - b.z), shown = d < horizon, mixed = d < reach[0] + BLOCK * 0.71;
      for (const [kind, set] of b.sets) {
        set.mesh.visible = shown;
        if (!mixed) {
          if (!set.whole) {
            set.all.forEach((p, i) => { set.mesh.setMatrixAt(i, p.m); set.mesh.setColorAt(i, p.c); });
            set.mesh.count = set.all.length;
            set.mesh.instanceMatrix.needsUpdate = set.mesh.instanceColor!.needsUpdate = true;
            set.whole = true;
          }
          continue;
        }
        const tiers = near.get(kind)!;
        let n = 0;
        for (const p of set.all) {
          const q = Math.hypot(eye.x - p.at.x, eye.z - p.at.z);
          let tier = q < reach[2] ? 2 : q < reach[1] ? 1 : q < reach[0] ? 0 : -1;
          while (tier >= 0 && tiers[tier].count >= room[tier]) tier--;
          const mesh = tier < 0 ? set.mesh : tiers[tier], i = tier < 0 ? n++ : mesh.count++;
          mesh.setMatrixAt(i, p.m);
          mesh.setColorAt(i, p.c);
        }
        set.mesh.count = n;
        set.mesh.visible = n > 0;
        set.mesh.instanceMatrix.needsUpdate = set.mesh.instanceColor!.needsUpdate = true;
        set.whole = false;
      }
    }
    for (const tiers of near.values())
      for (const m of tiers) {
        m.visible = m.count > 0;
        if (m.visible) m.instanceMatrix.needsUpdate = m.instanceColor!.needsUpdate = true;
      }
  };
}
