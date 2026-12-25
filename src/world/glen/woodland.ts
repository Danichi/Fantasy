import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { baseLitter } from './litter';
import { Surface } from './surfaceGeometry';
import * as T from 'three';
import { mulberry32 } from '../../core/math';
import { surveyHeightAt } from '../terrainHeight';
import { fieldTime, countrySoil } from './fields';
import { windGL } from './air.js';
import { scan } from './masonry';
import { woodPath, woodland, planWood, expanded, setCover, cover, forest } from './woodlot';
import type { RockContacts } from './rockCollision';
const V = T.Vector3;
const { sin, cos, abs, PI, hypot } = Math;
const point = (a: number, d: number, y: number) => new V(d * cos(a), y, d * sin(a));
const floor = (x: number, z: number) => countrySoil(x, z, surveyHeightAt)[0];
const up = new V(0, 1, 0);
function spray(seed: number, lod: number, each = 1) {
  const r = mulberry32(seed),
    s = new Surface(forest !== 'birch');
  for (let j = 0; j < 11; j += each) {
    const a = j * 2.4,
      run = 0.55 + r() * 0.68;
    const start = point(a, 0.23 * r(), 0.25 * r() - 0.12);
    if (lod === 2) {
      // Preserve the same eleven shoot directions when individual leaves
      // become subpixel. A folded blade encloses each entire shoot.
      s.leaf(
        start,
        point(a, run + 0.18, 0.49 - 0.065 * j),
        point(a + 1.57, 0.29 * (each > 1 ? 1.75 : 1), 0.09 * sin(j)),
        new T.Color(0.71, 0.81, 0.54),
        0.18,
      );
      continue;
    }
    for (let k = 0; k < 13; k++) {
      const t = k / 13,
        theta = a + (k % 2 ? 1 : -1) * (0.52 + r() * 0.94);
      const base = start.clone().add(point(a, t * run, t * (0.49 - 0.065 * j) + 0.16 * sin(PI * t)));
      const tint = new T.Color(0.55 + r() * 0.43, 0.68 + r() * 0.27, 0.39 + r() * 0.5).multiplyScalar(0.6 + 0.55 * t);
      const dir = point(theta, 0.19 + r() * 0.19, 0.19 * r() - 0.12);
      const side = point(theta + PI / 2, 0.067 + 0.057 * r(), 0.09 * r() - 0.045);
      if (lod === 1) {
        if (k % 3 === 0) s.leaf(base, dir.multiplyScalar(1.35), side.multiplyScalar(1.88), tint, 0.076);
      } else s.leaf(base, dir, side, tint, 0.042);
    }
  }
  return s.build();
}
const windCode =
  windGL +
  `
uniform float forestTime,forestWind;
attribute float flex;
void sway(inout vec3 v){
 #ifdef USE_INSTANCING
 vec3 p=(instanceMatrix*vec4(v,1.)).xyz;
 float h=max(0.,p.y-8.);
 #else
 vec3 p=v;
 float h=flex;
 #endif
 vec3 air=breeze(p.xz*.36,forestTime);
 vec2 offset=air.xy*min(.34,.0011*h*h)*forestWind;
 #ifdef USE_INSTANCING
 offset+=flex*vec2(.041,.018)*sin(dot(p,vec3(3.,2.,1.))+forestTime*5.3)*(.3+air.z)*forestWind;
 v+=transpose(mat3(instanceMatrix))*vec3(offset.x,0.,offset.y)/dot(instanceMatrix[0].xyz,instanceMatrix[0].xyz);
 #else
 v.xz+=offset;
 #endif
}`;
function moving(m: T.Material, wind: { value: number }, leaf = false) {
  m.customProgramCacheKey = () => (leaf ? 'woodLeaves' : 'woodLimbs');
  m.onBeforeCompile = (sh) => {
    sh.uniforms.forestTime = fieldTime;
    sh.uniforms.forestWind = wind;
    sh.vertexShader =
      windCode +
      '\n' +
      sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nsway(transformed);');
    if (m instanceof T.MeshStandardMaterial) {
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <color_fragment>',
        `
        #include <color_fragment>
        // Birch has light papery bark punctured by short horizontal lenticels.
        float birchBand = smoothstep(2.45,4.6,vColor.r);
        vec2 bands=vMapUv*vec2(2.8,13.);
        float stripes=texture2D(map,bands+vec2(.0,.21*diffuseColor.g)).r;
        vec3 paper=vec3(.61,.57,.47)*(.62+.62*diffuseColor.g);
        paper*=.31+.69*smoothstep(.019,.055,stripes);
        diffuseColor.rgb=mix(diffuseColor.rgb,paper,birchBand);
      `,
      );
    }
    if (leaf)
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
 // Soft transmission on the underside of backlit leaves.
 if(!gl_FrontFacing)outgoingLight+=.62*reflectedLight.directDiffuse*vec3(1.28,1.,.54)+.36*reflectedLight.indirectDiffuse;
 #include <opaque_fragment>`,
      );
  };
  return m;
}
// Small patches follow the ground plane. Share the meshes across the wood
// and stream only nearby instances, tapering them into the ground at distance.
function undergrowth(group: T.Group, material: T.Material) {
  const rand = mulberry32(90174);
  const batches = baseLitter(rand, forest !== 'birch').map((geometry) => ({ geometry, spots: [] as T.Matrix4[] }));
  // Scatter in colonies with open seams between them. Restrict to the shaded
  // part of the wood and leave the worn track and its shoulders unobstructed.
  for (let i = 0; i < (expanded ? 6600 : 3300); i++) {
    const x = 181 + 122 * rand(),
      z = expanded ? -125 + 178 * rand() : -68 + 119 * rand();
    if (cover(x, z) < 0.24 + 0.64 * rand()) continue;
    const damp = sin(x * 0.47 + cos(z * 0.58)) + cos(z * 0.36 + x * 0.23);
    const family = damp > 0.42 ? 0 : damp < -0.53 ? 4 : 2;
    for (let j = 0; j < 5; j++) {
      const a = rand() * 6.28,
        r = 1.48 * rand();
      const u = x + r * cos(a),
        v = z + r * sin(a);
      if (abs(u - woodPath(v)) < 1.36 || cover(u, v) < 0.22) continue;
      const [y, dx, dz, wear] = countrySoil(u, v, surveyHeightAt);
      if (wear > 0.22) continue;
      const size = 0.49 + rand() * 0.87;
      const matrix = new T.Matrix4().makeRotationY(rand() * 6.28);
      // Shear the patch into the terrain tangent plane.
      const e = matrix.elements;
      e[1] = dx * e[0] + dz * e[2];
      e[9] = dx * e[8] + dz * e[10];
      matrix.scale(new V(size, size, size)).setPosition(u, y + 0.008, v);
      const id = rand() < 0.26 ? Math.floor(rand() * 6) : family + Math.floor(rand() * 2);
      batches[id].spots.push(matrix);
    }
  }
  const cushion = new T.MeshStandardMaterial({
    map: scan('grass'),
    normalMap: scan('grass', true),
    normalScale: new T.Vector2(0.44, 0.44),
    roughness: 0.96,
    vertexColors: true,
    side: T.DoubleSide,
    color: new T.Color(5.6, 6.8, 9),
  });
  const layers = batches.map(({ geometry, spots }, index) => {
    const mesh = new T.InstancedMesh(geometry, index < 2 ? cushion : material, spots.length);
    mesh.name = 'Understory';
    mesh.count = 0;
    mesh.receiveShadow = true;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.boundingSphere = new T.Sphere(new V(242, 22, -33), 124);
    group.add(mesh);
    return { mesh, spots };
  });
  const last = new V(Infinity, 0, 0),
    m = new T.Matrix4(),
    scale = new V();
  return (eye: T.Vector3) => {
    if (last.distanceToSquared(eye) < 0.64) return;
    last.copy(eye);
    for (const { mesh, spots } of layers) {
      mesh.count = 0;
      if (abs(eye.x - 242) < 102 && abs(eye.z + 33) < 142)
        for (const spot of spots) {
          const e = spot.elements;
          const d = (eye.x - e[12]) ** 2 + (eye.z - e[14]) ** 2;
          if (d >= 1024) continue;
          const fade = 1 - T.MathUtils.smoothstep(d, 324, 1024);
          mesh.setMatrixAt(mesh.count++, m.copy(spot).scale(scale.setScalar(fade)));
        }
      mesh.visible = mesh.count > 0;
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = true;
    }
  };
}

export function makeWood(
  root: T.Group,
  contacts: RockContacts,
  allowed: (x: number, z: number, pad: number) => boolean,
  shade: (x: number, z: number, r: number, s: number) => void,
) {
  const group = new T.Group();
  group.name = forest === 'birch' ? 'Silver Wood' : expanded ? 'Deepwood' : 'Hazelwood';
  root.add(group);
  const trees = planWood(allowed),
    wind = { value: 1 };
  setCover(trees);
  const bark = new T.MeshStandardMaterial({
    map: scan('bark'),
    normalMap: scan('bark', true),
    vertexColors: true,
    roughness: 0.92,
    side: T.DoubleSide,
  });
  const leaves = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  const depth = moving(new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide }), wind);
  moving(bark, wind);
  moving(leaves, wind, true);
  const sprigs: { m: T.Matrix4; c: T.Color }[][] = [[], [], []];
  const ground = new Surface(forest !== 'birch'),
    dead = new Surface(forest !== 'birch');
  // Trunks are drawn a stand at a time (one draw for each kind in 45 m), but
  // each keeps its own shape for climbing and bumping into.
  const stands = new Map<string, { name: string; parts: T.BufferGeometry[] }>();
  function trunkOf(s: Surface, name: string, x: number, z: number) {
    const geo = s.build(), key = `${name} ${Math.floor(x / 45)} ${Math.floor(z / 45)}`;
    contacts.add(geo, new T.Matrix4());
    if (!stands.has(key)) stands.set(key, { name, parts: [] });
    stands.get(key)!.parts.push(geo);
  }
  function timber(s: Surface, name: string) {
    const geo = s.build();
    limbs(geo, name);
    contacts.add(geo, new T.Matrix4());
  }
  function limbs(geo: T.BufferGeometry, name: string) {
    geo.computeBoundingSphere();
    const mesh = new T.Mesh(geo, bark);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.customDepthMaterial = depth;
    mesh.name = name;
    group.add(mesh);
  }
  for (const { x, z, h, r, kind, seed } of trees) {
    const random = mulberry32(seed),
      s = new Surface(forest !== 'birch'),
      oak = kind === 'oak',
      birch = kind === 'birch';
    const y = floor(x, z),
      origin = new V(x, y, z),
      phase = random() * 6.28;
    shade(x, z, h * (oak ? 0.51 : birch ? 0.33 : 0.43), 0.78);
    const tone = birch
      ? new T.Color(4.9, 4.7, 4.25)
      : oak
        ? new T.Color(1.5, 1.24, 0.97)
        : new T.Color(1.82, 1.8, 1.54);
    const crotch = (oak ? 0.215 : birch ? 0.33 : 0.256) + random() * 0.146;
    const lean = 0.04 + 0.092 * random();
    const trunk = [-0.065, 0.012, 0.057, 0.16, crotch, 0.53, 0.66, 0.79, 0.93].map((t) =>
      origin.clone().add(point(phase + (oak ? 2.4 : 1.15) * t, h * t * (lean + 0.032 * sin(t * 10 + phase)), h * t)),
    );
    s.limb(
      trunk,
      [1.6, 1.44, 1.11, 1, 0.84, 0.68, 0.46, 0.28, 0.047].map((n) => r * n),
      tone,
      13,
      y,
    );
    for (let j = 0; j < 7; j++) {
      const a = phase + j * 0.9,
        run = r * (2.5 + random() * 2.2);
      const path = [0, 0.33, 0.64, 1].map((t, i) => {
        const v = origin.clone().add(point(a + 0.23 * sin(t * 5 + j), t * run, 0));
        v.y = floor(v.x, v.z) + [1.55, 0.52, 0.17, -0.21][i] * r;
        return v;
      });
      s.limb(
        path,
        [0.57, 0.41, 0.23, 0.07].map((n) => r * n),
        tone,
        7,
        y,
      );
    }
    const green = new T.Color(birch ? 0x92af61 : oak ? 0x557438 : 0x708e43).multiplyScalar(0.75 + 0.36 * random());
    const whorls = h < 6 ? 6 : h < 11 ? 9 : 13;
    for (let j = 0; j < whorls; j++) {
      const a = phase + 2.39996 * j,
        t = j / whorls;
      const node = 4 + Math.floor(t * 4);
      const base = trunk[node].clone().lerp(trunk[node + 1], 0.73 * ((j * 1.33) % 1)),
        extent = h * (oak ? 0.33 : birch ? 0.19 : 0.246) * (0.77 + 0.35 * random()) * (1 - 0.58 * t * t);
      const end = base.clone().add(point(a, extent, h * (0.16 + 0.14 * random()) * (1 - 0.58 * t)));
      const fork = base
        .clone()
        .lerp(end, 0.5)
        .add(point(a + 1.6, (0.31 * random() - 0.155) * extent, (0.18 * random() - 0.166) * extent));
      const snapped = j === 0 && random() < 0.42;
      s.limb(
        [
          base,
          base
            .clone()
            .lerp(fork, 0.46)
            .addScaledVector(up, 0.12 * extent),
          fork,
          ...(snapped ? [] : [end]),
        ],
        [0.44, 0.34, 0.22, 0.041].map((n) => r * n * (1 - 0.54 * t)),
        tone,
        7,
        y,
      );
      if (snapped) continue;
      for (let k = 0; k < 5; k++) {
        const start = k === 0 ? end : fork.clone().lerp(end, random() * 0.79);
        const theta = a + (k % 2 ? -1 : 1) * (0.55 + random() * 1.4);
        const tip = start
          .clone()
          .add(point(theta, extent * (0.18 + random() * 0.34), h * (0.04 + 0.08 * random()) - (birch ? 0.22 : 0)));
        s.limb(
          [start, start.clone().lerp(tip, 0.5).addScaledVector(up, 0.18), tip],
          [0.118 * r, 0.068 * r, 0.013],
          tone,
          4,
          y,
        );
        const size = (0.77 + 0.42 * random()) * Math.min(1.74, h / 11) * (oak ? 1.24 : 1);
        const m = new T.Matrix4()
          .makeRotationFromEuler(new T.Euler(random() - 0.5, theta, random() - 0.5))
          .scale(new V(size, size, size))
          .setPosition(tip);
        sprigs[j % 3].push({ m, c: green.clone().multiplyScalar(0.68 + 0.62 * t + 0.22 * random()) });
      }
    }
    // Short broken snags below the living crown retain their thicker collar.
    if (h > 9)
      for (let i = 0; i < 2; i++) {
        const base = trunk[3].clone().lerp(trunk[4], 0.22 + 0.69 * random());
        const a = phase + 2.5 * i;
        s.limb(
          [
            base,
            base.clone().add(point(a, r * 1.4, 0.12)),
            base.clone().add(point(a, r * (1.7 + 1.6 * random()), 0.19 + random() * 0.24)),
          ],
          [r * 0.34, r * 0.25, r * 0.14],
          tone,
          7,
          y,
        );
      }
    trunkOf(s, kind, x, z);
  }
  for (const { name, parts } of stands.values()) {
    limbs(mergeGeometries(parts)!, name);
    // (a trunk's own shape is only for bumping into from here on)
    for (const p of parts) for (const k of Object.keys(p.attributes)) if (k !== 'position') p.deleteAttribute(k);
  }
  // Stagger changes per spray. Stable world-space matrices and a wide
  // transition zone keep neighbouring crowns from changing in unison.
  const lastEye = new V(Infinity, Infinity, Infinity);
  const batches = sprigs.map((items, i) =>
    [0, 1, 2, 3].map((level) => {
      // (from across a valley, half the shoots of a spray, broader)
      const mesh = new T.InstancedMesh(level === 3 ? spray(43 + i, 2, 2) : spray(43 + i, level), leaves, items.length);
      mesh.name = 'Folded leaf sprays';
      mesh.customDepthMaterial = depth;
      mesh.castShadow = level < 2;
      mesh.receiveShadow = true;
      mesh.boundingSphere = new T.Sphere(new V(242, 22, -33), 119);
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.count = 0;
      group.add(mesh);
      return mesh;
    }),
  );
  function canopy(eye: T.Vector3) {
    if (eye.distanceToSquared(lastEye) < 4) return;
    lastEye.copy(eye);
    const tip = new V();
    sprigs.forEach((items, i) => {
      const layers = batches[i];
      for (const mesh of layers) mesh.count = 0;
      items.forEach(({ m, c }, index) => {
        const d = tip.setFromMatrixPosition(m).distanceTo(eye);
        const variation = (index * 0.61803399) % 1;
        const layer = layers[d < 19 + 26 * variation ? 0 : d < 58 + 61 * variation ? 1 : d < 170 + 60 * variation ? 2 : 3];
        layer.setMatrixAt(layer.count, m);
        layer.setColorAt(layer.count++, c);
      });
      for (const mesh of layers) {
        mesh.visible = mesh.count > 0;
        if (!mesh.visible) continue;
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor!.needsUpdate = true;
      }
    });
  }
  const random = mulberry32(6171);
  for (let j = 0; j < (expanded ? 3950 : 2300); j++) {
    const z = expanded ? -125 + 178 * random() : -68 + 119 * random();
    const x = j < 112 ? woodPath(z) + (j % 2 ? 1 : -1) * (1.8 + 2.5 * random()) : 181 + 122 * random();
    if (woodland(x, z) < random() || abs(x - woodPath(z)) < 1.7) continue;
    const base = new V(x, floor(x, z) + 0.024, z);
    if (j < (expanded ? 780 : 530) && cover(x, z) < 0.93) {
      const scale = 0.65 + random() * 0.82;
      for (let k = 0; k < 8; k++) {
        const a = k * 2.4 + j,
          run = scale * (0.4 + 0.37 * random());
        const green = new T.Color(0x679038).multiplyScalar(0.51 + random() * 0.65);
        ground.limb(
          [0, 0.33, 0.65, 1].map((t) => base.clone().add(point(a, t * run, scale * (0.25 * t + 0.24 * sin(t * 2.94))))),
          [0.012, 0.009, 0.006, 0.003],
          green,
          3,
          base.y,
        );
        for (let l = 0; l < 10; l++) {
          const t = l / 10,
            centre = base.clone().add(point(a, t * run, scale * (0.25 * t + 0.24 * sin(t * 2.94))));
          for (const sign of [-1, 1]) {
            const theta = a + sign * 0.98;
            ground.leaf(
              centre,
              point(theta, scale * (0.148 - 0.099 * t), 0.052 * (1 - t)),
              point(theta + 1.57, 0.024 * scale, 0),
              green,
              0.018,
            );
          }
        }
      }
    }
    for (let k = 0; k < 9; k++) {
      const p = base.clone().add(point(random() * 6.28, random() * 1.8, 0));
      p.y = floor(p.x, p.z) + 0.014;
      const a = random() * 6.28;
      ground.fallen(
        p,
        point(a, 0.09 + 0.11 * random(), 0.017),
        point(a + 1.57, 0.05, 0.009),
        new T.Color([0x855428, 0x65452c, 0xbd883e, 0x9a782d][j % 4]),
        0.015,
      );
    }
  }
  // Scatter in small windrows at the verge. Keep the worn centre mostly bare.
  for (let j = 0; j < (expanded ? 780 : 520); j++) {
    const z = expanded ? random() * 164 - 121 : random() * 105 - 62,
      x = woodPath(z) + (j % 2 ? 1 : -1) * (0.49 + random() * 0.99);
    for (let n = 0; n < 7; n++) {
      const a = random() * 6.28,
        px = x + random() * 0.69 - 0.34,
        pz = z + random() * 0.83;
      const base = new V(px, floor(px, pz) + 0.014, pz);
      const dir = point(a, 0.075 + random() * 0.094, 0);
      dir.y = floor(px + dir.x, pz + dir.z) - base.y + 0.023;
      if (!n && j % 4 === 0) {
        const tip = base.clone().add(point(a, 0.21 + random() * 0.43, 0));
        tip.y = floor(tip.x, tip.z) + 0.025;
        ground.limb(
          [
            base,
            base
              .clone()
              .lerp(tip, 0.59)
              .add(point(a + 0.94, 0.04, 0.014)),
            tip,
          ],
          [0.02, 0.015, 0.009],
          new T.Color(0.13, 0.064, 0.026),
          5,
          base.y,
          false,
        );
      } else
        ground.fallen(
          base,
          dir,
          point(a + 1.57, 0.025 + random() * 0.022, 0.006),
          new T.Color([0xb78247, 0x724634, 0x906239, 0xb59c47, 0x785032][j % 5]),
          0.017,
        );
    }
  }
  // Leaves and snapped sticks accumulate beneath mature crowns, with gaps
  // where damp moss or packed earth shows through.
  const duff = new Surface(forest !== 'birch');
  for (let i = 0; i < (expanded ? 2500 : 1100); i++) {
    const x = 182 + 120 * random(),
      z = -126 + 178 * random();
    if (cover(x, z) < random() || abs(x - woodPath(z)) < 1.1) continue;
    const a = random() * 6.28;
    for (let j = 0; j < 10; j++) {
      const p = new V(x + random() * 2, 0, z + random() * 2);
      p.y = floor(p.x, p.z) + 0.017;
      const dir = point(a + random() * 4, 0.085 + 0.123 * random(), 0);
      dir.y = floor(p.x + dir.x, p.z + dir.z) - p.y + 0.022;
      if (!j && i % 3 === 0) {
        const tip = p.clone().add(point(a, 0.38 + 0.56 * random(), 0));
        tip.y = floor(tip.x, tip.z) + 0.024;
        const mid = tip
          .clone()
          .lerp(p, 0.57)
          .add(point(a + 1.57, 0.072, 0.025));
        duff.limb([p, mid, tip], [0.032, 0.019, 0.009], new T.Color(0.12, 0.071, 0.045), 5, p.y, false);
      } else
        duff.fallen(
          p,
          dir,
          point(Math.atan2(dir.z, dir.x) + 1.57, 0.026 + 0.024 * random(), 0.012),
          new T.Color([0x80553c, 0x94663e, 0xb77938, 0x716033, 0x4c3426][i % 5]),
          0.018,
        );
    }
  }
  const logs: { a: T.Vector3; b: T.Vector3 }[] = [];
  for (const [x, z, a] of [
    [233, 7, 0.57],
    [254, -5, 1.1],
    [228, -25, 0.25],
    [236, 32, 2.75],
    [260, 23, 1.55],
  ]) {
    const path = [0, 1.7, 3.5, 5].map((d) => {
      const p = new V(x, 0, z).add(point(a, d, 0));
      p.y = floor(p.x, p.z) + 0.18;
      return p;
    });
    dead.limb(path, [0.36, 0.32, 0.25, 0.22], new T.Color(1.15, 0.96, 0.65), 12, path[0].y - 0.06);
    dead.limb(
      [path[1], path[1].clone().add(point(a - 1.5, 0.53, 0.58))],
      [0.16, 0.083],
      new T.Color(0.92, 0.78, 0.55),
      7,
      path[0].y,
    );
    logs.push({ a: path[0], b: path[3] });
  }
  timber(dead, 'Windfall');
  const ferns = new T.Mesh(ground.build(), new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }));
  ferns.name = 'Bracken and leaf litter';
  ferns.receiveShadow = true;
  group.add(ferns);
  const litter = new T.Mesh(duff.build(), ferns.material);
  litter.name = 'Forest floor';
  litter.receiveShadow = true;
  group.add(litter);
  const updateFloor = undergrowth(group, ferns.material);
  // Journey mode bypasses the player controller. Slide around the same stems and logs on foot.
  function slide(p: T.Vector3) {
    if (Math.abs(p.x - 242) > 65 || Math.abs(p.z + 33) > 105) return;
    function push(x: number, z: number, r: number) {
      const dx = p.x - x,
        dz = p.z - z,
        d = hypot(dx, dz);
      if (d < r) {
        p.x = x + r * (d ? dx / d : 1);
        p.z = z + r * (d ? dz / d : 0);
      }
    }
    for (const t of trees) push(t.x, t.z, t.r * 1.14 + 0.32);
    for (const { a, b } of logs) {
      const dx = b.x - a.x,
        dz = b.z - a.z;
      const t = T.MathUtils.clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz), 0, 1);
      push(a.x + t * dx, a.z + t * dz, 0.58);
    }
  }
  root.userData.woodWalk = slide;
  return (eye: T.Vector3, gust: number, wet: number) => {
    const d = hypot(eye.x - 242, eye.z + 8);
    group.visible = d < 1050;
    if (group.visible) canopy(eye);
    updateFloor(eye);
    wind.value = 0.63 + 0.52 * gust + 0.27 * wet;
    bark.roughness = 0.92 - 0.36 * wet;
    ferns.visible = litter.visible = d < 207;
  };
}
