import * as T from 'three';
import { mulberry32 } from '../../core/math';
import { Surface } from './surfaceGeometry';
const V = T.Vector3;
const { sin, cos, PI } = Math;
const point = (a: number, d: number, y: number) => new V(d * cos(a), y, d * sin(a));
export function baseLitter(rand: () => number, lobed: boolean) {
  const batches = Array.from({ length: 6 }, (_, variant) => {
    const s = new Surface(lobed);
    if (variant < 2) {
      // Overlapping irregular moss cushions, shaded at the base.
      for (let j = 0; j < 6; j++) {
        const base = point(j * 2.4, j * 0.067, -0.025);
        const radius = 0.12 + rand() * 0.19;
        const moss = new T.Color(variant ? 0x75813b : 0x586736).multiplyScalar(0.89 + 0.57 * rand());
        const start = s.flex.length;
        for (let ring = 0; ring < 3; ring++)
          for (let i = 0; i < 9; i++) {
            const a = (i * PI * 2) / 9;
            const d = radius * [1, 0.74, 0.32][ring] * (0.75 + 0.45 * rand());
            const p = base.clone().add(point(a, d, radius * ([-0.08, 0.16, 0.29][ring] + rand() * 0.115)));
            p.z *= 0.74;
            const tone = moss.clone().multiplyScalar([0.26, 0.79, 1.22][ring] * (0.72 + 0.49 * rand()));
            const k = s.add(p, 0, 0, tone),
              n = i === 8 ? k - 8 : k + 1;
            if (ring) s.faces.push(k - 9, k, n - 9, n - 9, k, n);
            if (ring === 2 && i > 1) s.faces.push(start + 18, k, k - 1);
          }
        for (let i = 0; i < 12; i++) {
          const a = i * 2.4;
          const p = base.clone().add(point(a, radius * 0.82 * rand(), radius * 0.21));
          p.z *= 0.74;
          s.leaf(p, point(a, 0.04, 0.017 + rand() * 0.029), point(a + 1.57, 0.012, 0), moss, 0.022);
        }
      }
      for (let i = 0; i < s.flex.length; i++) {
        s.uv[i * 2] = s.p[i * 3] * 2.43;
        s.uv[i * 2 + 1] = -s.p[i * 3 + 2] * 2.43;
      }
    } else if (variant < 4) {
      // Woodrush and fine, bent straw emerge from tight, dark crowns.
      for (let i = 0; i < 60; i++) {
        const a = i * 2.4,
          h = (0.06 + 0.19 * rand()) * (variant === 2 ? 1 : 0.63);
        const p = point(a, 0.205 * rand(), -0.014);
        const tone = new T.Color(variant === 2 ? 0x657636 : 0xa78550).multiplyScalar(0.51 + 0.69 * rand());
        s.leaf(p, point(a, 0.06 + rand() * 0.17, h * 0.49), point(a + 1.57, 0.006 + rand() * 0.009, 0), tone, h * 0.62);
      }
    } else {
      // Loose drifts of curled leaves with seedlings breaking through.
      for (let i = 0; i < 26; i++) {
        const a = rand() * 6.28;
        const p = point(i * 2.4, 0.42 * rand(), 0.008 + rand() * 0.025);
        s.fallen(
          p,
          point(a, 0.09 + rand() * 0.12, 0.014),
          point(a + 1.57, 0.045, 0.008),
          new T.Color([0x956538, 0x71432b, 0x543721, 0xaf7b42][i % 4]),
          0.025,
        );
      }
      if (variant === 5)
        for (let i = 0; i < 7; i++) {
          const p = point(i * 2.4, 0.36 * rand(), 0);
          for (let j = 0; j < 7; j++) {
            const a = j * 2.4 + i;
            s.leaf(
              p,
              point(a, 0.07 + 0.105 * rand(), 0.04 + 0.12 * rand()),
              point(a + 1.57, 0.038, 0.008),
              new T.Color(0x66833c),
              0.045,
            );
          }
        }
    }
    return s.build();
  });
  return batches;
}
export function litterModels(lobed = true) {
  const rand = mulberry32(90174);
  const batches = baseLitter(rand, lobed);
  // Regional floor templates. Place the fungi by the broken end of a
  // fallen limb and vary the leaves and litter by the parent species.
  for (let id = 6; id <= 9; id++) {
    const s = new Surface(lobed);
    let timber = 0;
    if (id === 6) {
      for (let i = 0; i < 85; i++) {
        const a = 6.28 * rand();
        s.leaf(
          point(i * 2.4, 0.53 * rand(), 0.006),
          point(a, 0.13, 0.009),
          point(a + 1.57, 0.006, 0),
          new T.Color(i % 2 ? 0x774625 : 0x9a753d),
          0.013,
        );
      }
    } else if (id === 7) {
      const bark = new T.Color(0xb9916a);
      s.limb(
        [new V(-1, 0.06, 0), new V(0, 0.13, 0.09), new V(0.85, 0.05, 0)],
        [0.145, 0.12, 0.071],
        bark,
        19,
        0,
        false,
      );
      s.limb(
        [new V(0, 0.11, 0.08), new V(0.21, 0.32, 0.25), new V(0.26, 0.36, 0.31)],
        [0.06, 0.037, 0.023],
        bark,
        7,
        0,
        false,
      );
      timber = s.faces.length;
      for (let i = 0; i < 7; i++) {
        const p = new V(-0.83 + i * 0.078, 0, 0.24 + rand() * 0.12),
          h = 0.052 + 0.113 * rand();
        const top = p.clone().setY(h);
        top.x += rand() * 0.04 - 0.02;
        s.limb([p, p.clone().lerp(top, 0.24), top], [0.016, 0.013, 0.009], new T.Color(0xdec492), 10, 0, false);
        const r = 0.024 + rand() * 0.036;
        s.limb(
          [-0.19, -0.09, 0.12, 0.42, 0.6, 0.66].map((v) => top.clone().setY(h + r * v)),
          [0.51, 1, 0.98, 0.74, 0.4, 0.07].map((v) => v * r),
          new T.Color(0xb46636).multiplyScalar(0.67 + 0.55 * rand()),
          16,
          0,
          false,
        );
      }
    } else {
      for (let j = 0; j < 8; j++) {
        const a = j * 2.4,
          l = 0.41 + rand() * 0.45,
          at = (u: number) => point(a, l * u, l * (1.68 * u - 1.28 * u * u) - 0.012);
        s.limb([at(0), at(0.33), at(0.66), at(1)], [0.009, 0.007, 0.006, 0.003], new T.Color(0x627b32), 4, 0, false);
        for (let i = 3; i < 14; i++) {
          const u = i / 14,
            b = a + (i % 2 ? -1 : 1) * (id === 8 ? 1.16 : 1.46);
          s.leaf(
            at(u),
            point(b, (1 - u) * 0.21 + 0.071, 0.043),
            point(b + 1.57, id === 8 ? 0.029 : 0.065, 0),
            new T.Color(id === 8 ? 0x729135 : 0x425d29),
            0.028,
          );
        }
      }
    }
    const geometry = s.build();
    if (timber) {
      geometry.addGroup(0, timber, 0);
      geometry.addGroup(timber, s.faces.length - timber, 1);
    }
    batches.push(geometry);
  }
  return batches;
}
