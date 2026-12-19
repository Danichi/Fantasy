import * as T from 'three';
const V = T.Vector3;
const { sin, cos, PI } = Math;
const up = new V(0, 1, 0);
export class Surface {
  constructor(private readonly lobes = true) {}
  p: number[] = [];
  uv: number[] = [];
  colour: number[] = [];
  faces: number[] = [];
  flex: number[] = [];
  add(p: T.Vector3, u: number, v: number, c: T.Color, bend = 0) {
    this.p.push(p.x, p.y, p.z);
    this.uv.push(u, v);
    this.colour.push(c.r, c.g, c.b);
    this.flex.push(bend);
    return this.flex.length - 1;
  }
  build() {
    const g = new T.BufferGeometry();
    for (const [key, arr, n] of [
      ['position', this.p, 3],
      ['uv', this.uv, 2],
      ['color', this.colour, 3],
      ['flex', this.flex, 1],
    ] as const)
      g.setAttribute(key, new T.Float32BufferAttribute(arr, n));
    g.setIndex(this.faces);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
  // Transport the cross section along the branch instead of stacking straight segments.
  limb(path: T.Vector3[], radii: number[], colour: T.Color, sides: number, rootY: number, rooted = true) {
    let side = new V(0.74, 0, 0.67),
      len = 0;
    const width = 2 * PI * radii[0];
    for (let j = 0; j < path.length; j++) {
      const p = path[j],
        axis = path[Math.min(j + 1, path.length - 1)]
          .clone()
          .sub(path[Math.max(0, j - 1)])
          .normalize();
      if (j) len += p.distanceTo(path[j - 1]);
      const b = axis.clone().cross(side).normalize();
      side = b.clone().cross(axis).normalize();
      for (let k = 0; k <= sides; k++) {
        const a = (k * 2 * PI) / sides,
          rad = radii[j] * (1 + 0.075 * sin(5 * a + 0.44 * len) + 0.04 * cos(3 * a - len));
        const v = p
          .clone()
          .addScaledVector(side, rad * cos(a))
          .addScaledVector(b, rad * sin(a));
        const moss = 1 - T.MathUtils.smoothstep(v.y - rootY + 0.32 * sin(5 * a + len), 0.04, 1.22);
        const tone = colour.clone().lerp(new T.Color(0.32, 0.48, 0.105), rooted ? moss * 0.68 : 0);
        const i = this.add(v, (k / sides) * width * 0.78, len * 0.63, tone, Math.max(0, p.y - rootY));
        if (j && k) this.faces.push(i - sides - 2, i - sides - 1, i, i - sides - 2, i, i - 1);
      }
    }
    const end = this.flex.length - sides - 1;
    const start = end - (path.length - 1) * (sides + 1);
    for (let k = 1; k < sides - 1; k++) this.faces.push(start, start + k + 1, start + k);
    for (let k = 1; k < sides - 1; k++) this.faces.push(end, end + k, end + k + 1);
  }
  // Dried leaves curl unevenly around a pale midrib and a short petiole.
  fallen(base: T.Vector3, dir: T.Vector3, side: T.Vector3, tint: T.Color, fold: number) {
    const rib = tint.clone().multiplyScalar(1.37);
    const edge = tint.clone().multiplyScalar(0.74);
    const lobed = this.lobes && dir.x > 0;
    const widths = lobed
      ? [0.035, 0.045, 0.68, 0.49, 1, 0.72, 0.92, 0.48, 0.52, 0.04]
      : [0.035, 0.05, 0.78, 1, 0.91, 0.59, 0.35, 0.04];
    for (let k = 0; k < widths.length; k++) {
      const t = k / (widths.length - 1);
      const p = base
        .clone()
        .addScaledVector(dir, t)
        .addScaledVector(side, 0.22 * sin(4 * t));
      p.y += fold * (0.68 * sin(PI * t) + 0.58 * t * t);
      const w = widths[k];
      const a = this.add(p.clone().addScaledVector(side, -w * 0.87), 0, t, edge);
      this.add(p.clone().addScaledVector(up, fold * w * 0.53), 0.5, t, rib);
      this.add(p.clone().addScaledVector(side, w), 1, t, tint);
      if (k) this.faces.push(a - 3, a - 2, a, a, a - 2, a + 1, a - 2, a - 1, a + 1, a + 1, a - 1, a + 2);
    }
  }
  // Folded blades share a raised central vein. Their tips catch more light.
  leaf(base: T.Vector3, dir: T.Vector3, side: T.Vector3, tint: T.Color, fold: number) {
    const tip = base.clone().add(dir),
      mid = base.clone().lerp(tip, 0.48);
    mid.y += fold;
    const a = this.add(base, 0, 0, tint, 0);
    const light = tint.clone().multiplyScalar(1.24);
    this.add(mid.clone().sub(side), 0, 0.5, tint, 0.55);
    this.add(mid.clone().addScaledVector(up, fold * 0.44), 0.5, 0.5, light, 0.55);
    this.add(mid.clone().add(side), 1, 0.5, tint, 0.55);
    this.add(tip, 0.5, 1, light, 1);
    this.faces.push(a, a + 1, a + 2, a, a + 2, a + 3, a + 1, a + 4, a + 2, a + 2, a + 4, a + 3);
  }
}
