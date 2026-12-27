import * as THREE from 'three';
import { fbm } from '../../../core/math';
import { PORT_ORIGIN, pavedIn } from '../../portCity';
import { heightAt, worldHeightFn } from '../../terrainHeight';
import { CHALK_CLIFFS, browAt, chalkInland } from '../coast';
import type { PortYard } from './context';
import { mix, type V3 } from './mason';
import { builtOver } from './town';

// The white cliffs across the bay. The terrain is chalk there too, but from
// the city it is a kilometre and more away, where the ground is drawn far too
// coarsely for a sheer face. This hangs a carved face just seaward of the real
// one, and (only from afar) the downs above it. Nothing here is solid.
const STEP = 6, BLOCK = 24;
const F = (v: number, k: number) => fbm(v * 0.021 + k * 7.3, k * 3.1 + v * 0.004, 4) - 0.5;
const clamp = (v: number) => Math.max(0, Math.min(1, v));

/** Chalk by the pixel: fluted faces, faint flint beds, turf wherever it is not too steep to hold. */
function chalkMaterial() {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 });
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float ledge; varying vec3 vChalk; varying float vLedge; varying vec3 vUp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvChalk = (modelMatrix * vec4(position, 1.0)).xyz; vLedge = ledge; vUp = normalize(mat3(modelMatrix) * normal);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */ `#include <common>
      varying vec3 vChalk; varying float vLedge; varying vec3 vUp;
      float cHash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float cNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(cHash(i), cHash(i + vec2(1,0)), f.x), mix(cHash(i + vec2(0,1)), cHash(i + vec2(1,1)), f.x), f.y); }
      float cFbm(vec2 p){ return cNoise(p) * .5 + cNoise(p * 2.07 + 3.1) * .27 + cNoise(p * 4.3 + 7.7) * .15 + cNoise(p * 8.9) * .08; }`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      {
        float along = vChalk.x * .83 + vChalk.z * .56, h = vChalk.y;
        float flute = cFbm(vec2(along * .16, h * .028)), broad = cFbm(vec2(along * .035 + 9., h * .02)), grain = cFbm(vec2(along * .5, h * .4));
        vec3 chalk = mix(vec3(.60,.585,.53), vec3(.93,.91,.85), smoothstep(.26, .58, flute));
        chalk = mix(chalk, vec3(.70,.64,.51), .55 * smoothstep(.52, .74, broad));
        chalk *= .9 + .2 * grain;
        chalk *= 1. - .1 * smoothstep(.35, .5, abs(fract((h + broad * 7.) * .13) - .5));
        chalk = mix(vec3(.25,.27,.21), chalk, smoothstep(.0, 5., h + flute * 5. - 1.5));
        float tuft = cFbm(vec2(along * .09 + 4., h * .09));
        float green = smoothstep(.42, .72, normalize(vUp).y + (tuft - .5) * .75) + smoothstep(.72, 1.02, vLedge + (tuft - .45) * .8);
        vec3 turf = mix(vec3(.135,.19,.05), vec3(.30,.31,.115), cFbm(vChalk.xz * .021)) * (.75 + .5 * cFbm(vChalk.xz * .11));
        diffuseColor.rgb = mix(chalk, turf, clamp(green, 0., 1.) * smoothstep(3., 9., h));
      }`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
      {
        float along = vChalk.x * .83 + vChalk.z * .56, steep = 1. - smoothstep(.45, .8, normalize(vUp).y);
        float e = cFbm(vec2((along + 1.2) * .16, vChalk.y * .028)) - cFbm(vec2((along - 1.2) * .16, vChalk.y * .028));
        normal = normalize(normal - normalize(mat3(viewMatrix) * vec3(.83, 0., .56)) * e * 4.2 * steep);
      }`);
  };
  mat.customProgramCacheKey = () => 'aurelle-chalk';
  return mat;
}

/** The city's own crags. Wherever the hill inside the walls stands too steep for turf, rock comes through it:
 * a skin over the terrain, pushed out in ledges and ribs, that dives back under the grass at its edges. */
function crags(y: PortYard) {
  const { m } = y, S = 2.5, N = 24, ground = (u: number, v: number) => heightAt(u + PORT_ORIGIN[0], v + PORT_ORIGIN[1]), noise = (x: number, q: number) => Math.sin(x * 1.7 + q * 0.9) * 0.5 + Math.sin(x * 0.63 - q * 1.3 + 2) * 0.35 + Math.sin(x * 3.1 + q * 2.6) * 0.15;
  for (let v0 = -560; v0 < 280; v0 += S * N) for (let u0 = -330; u0 < 230; u0 += S * N) {
    const W = N + 1, pos = new Float32Array(W * W * 3), out = new Float32Array(W * W), idx: number[] = []; let any = false;
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      const u = u0 + i * S, v = v0 + j * S, h = ground(u, v), a = (ground(u + 1.5, v) - ground(u - 1.5, v)) / 3, b = (ground(u, v + 1.5) - ground(u, v - 1.5)) / 3, steep = Math.hypot(a, b), k = clamp((steep - 0.82) / 0.35) * clamp((h - 3.5) / 2) * (pavedIn(u, v).in > -1.4 || builtOver(u, v, 0.8) ? 0 : 1), l = Math.hypot(a, 1, b), along = (u * -b + v * a) / (steep || 1);
      const ledge = 0.5 + 0.5 * Math.sin(h * 1.15 + noise(along * 0.16, 3) * 2.2), rib = noise(along * 0.42, h * 0.12), push = k > 0 ? -0.7 + k * (1.15 + ledge * 0.55 + rib * 0.7 + clamp((steep - 1.2) / 0.9) * 1.7) : -0.7; // (the ground is drawn coarsely up there, and bulges)
      out[j * W + i] = k; if (k > 0) any = true;
      pos.set([u - (a / l) * push, h + (1 / l) * push, v - (b / l) * push], (j * W + i) * 3);
    }
    if (!any) continue;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const p = j * W + i; for (const t of [[p, p + W, p + 1], [p + 1, p + W, p + W + 1]]) if (Math.max(out[t[0]], out[t[1]], out[t[2]]) > 0) idx.push(...t); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    m.mesh('rock', g, 0, 0, 0, { tint: 0xd8ccb2 });
  }
}

export function buildCliffs(y: PortYard) {
  crags(y);
  const { m } = y, stations: { foot: [number, number]; n: [number, number]; top: number; s: number }[] = [];
  let s = 0;
  for (let i = 1; i < CHALK_CLIFFS.length; i++) {
    const [ax, az] = CHALK_CLIFFS[i - 1], [bx, bz] = CHALK_CLIFFS[i], len = Math.hypot(bx - ax, bz - az), steps = Math.max(1, Math.round(len / STEP));
    const p = CHALK_CLIFFS[Math.max(0, i - 2)], q = CHALK_CLIFFS[Math.min(CHALK_CLIFFS.length - 1, i + 1)];
    for (let k = 0; k < steps; k++) {
      const t = k / steps, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
      // Seaward normal, turned smoothly through the corners.
      const dx0 = (bx - p[0]), dz0 = (bz - p[1]), dx1 = (q[0] - ax), dz1 = (q[1] - az), dx = dx0 * (1 - t) + dx1 * t, dz = dz0 * (1 - t) + dz1 * t, l = Math.hypot(dx, dz) || 1;
      const n: [number, number] = [-dz / l, dx / l];
      let r = 70; // walk in from the bay until the chalk begins
      while (r > -60 && chalkInland(x + n[0] * r, z + n[1] * r) < 1) r -= 2;
      stations.push({ foot: [x + n[0] * r, z + n[1] * r], n, top: browAt(x, z), s });
      s += STEP;
    }
  }
  // The foot line, eased, so buttresses come from the carving and not from the walk above.
  const foot = stations.map((_, i) => { let x = 0, z = 0, w = 0; for (let k = -4; k <= 4; k++) { const q = stations[i + k]; if (q) { x += q.foot[0]; z += q.foot[1]; w++; } } return [x / w, z / w] as const; });
  // Up the face: share of the brow's height, metres back from the foot; then inland over the downs.
  const face: [number, number][] = [[-0.12, 4], [0.02, 2], [0.12, -1], [0.24, -2.2], [0.36, -3.4], [0.48, -4.4], [0.6, -5.6], [0.72, -7], [0.83, -8.6], [0.92, -11], [0.98, -15], [1, -21]];
  const inland = [34, 54, 84, 124, 176, 240, 320, 420], rows = face.length + inland.length;
  const grid: V3[][] = stations.map((q, i) => {
    // Buttress and gully run the whole height of the face; here and there it has slumped to a green slope.
    const buttress = F(q.s * 0.9, 1) * 34 + F(q.s * 2.6, 2) * 15, gully = Math.pow(clamp(F(q.s * 1.7, 3) * 2.2), 1.5) * 30, slump = clamp((F(q.s * 0.55, 5) - 0.06) * 7);
    const high = q.top * (1 + F(q.s * 1.2, 6) * 0.5) * (1 - 0.25 * slump);
    const line = face.map(([h, back], j) => {
      const k = j / (face.length - 1), b = back + buttress * (1 - 0.35 * k) - gully * (0.35 + k * 0.65) - slump * k * (30 + high * 0.5) + F(q.s * 2 + j * 9, 7) * 5;
      return [foot[i][0] + q.n[0] * (b + 6) - PORT_ORIGIN[0], j ? h * high : -5, foot[i][1] + q.n[1] * (b + 6) - PORT_ORIGIN[1]] as V3;
    });
    const brow = line[line.length - 1];
    for (const d of inland) {
      const x = brow[0] - q.n[0] * (d - 21), z = brow[2] - q.n[1] * (d - 21), g = worldHeightFn(x + PORT_ORIGIN[0], z + PORT_ORIGIN[1]), k = clamp((d - 21) / 90);
      line.push([x, brow[1] * (1 - k) + Math.max(2, g + 1.5) * k, z]);
    }
    return line;
  });
  const mat = y.own(chalkMaterial());
  // The faces in long pieces, the downs above them in short ones (each comes and goes by itself).
  for (const long of [true, false]) for (let a = 0, step = long ? BLOCK * 5 : BLOCK; a < stations.length - 1; a += step) {
    const b = Math.min(stations.length - 1, a + step), mid = foot[(a + b) >> 1], ox = mid[0] - PORT_ORIGIN[0], oz = mid[1] - PORT_ORIGIN[1];
    const piece = (from: number, to: number) => {
      const pos: number[] = [], nor: number[] = [], ledge: number[] = [], idx: number[] = [], W = to - from + 1;
      for (let i = a; i <= b; i++) for (let j = from; j <= to; j++) {
        const p = grid[i][j], l = grid[Math.max(0, i - 1)][j], r = grid[Math.min(grid.length - 1, i + 1)][j], d = grid[i][Math.max(0, j - 1)], u = grid[i][Math.min(rows - 1, j + 1)];
        const e = [r[0] - l[0], r[1] - l[1], r[2] - l[2]], f = [u[0] - d[0], u[1] - d[1], u[2] - d[2]];
        let nx = e[1] * f[2] - e[2] * f[1], ny = e[2] * f[0] - e[0] * f[2], nz = e[0] * f[1] - e[1] * f[0];
        const q = stations[i].n, out = nx * q[0] + nz * q[1] + ny * 1.4 < 0 ? -1 : 1, len = (Math.hypot(nx, ny, nz) || 1) * out;
        nx /= len; ny /= len; nz /= len;
        pos.push(p[0] - ox, p[1], p[2] - oz); nor.push(nx, ny, nz); ledge.push(j >= face.length - 1 ? 1.5 : j / (face.length - 1));
      }
      for (let i = 0; i < b - a; i++) for (let j = 0; j < W - 1; j++) { const p = i * W + j; idx.push(p, p + W, p + W + 1, p, p + W + 1, p + 1); }
      const geo = y.own(new THREE.BufferGeometry());
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('ledge', new THREE.Float32BufferAttribute(ledge, 1));
      // Wind the triangles to agree with the normals.
      const A = new THREE.Vector3().fromArray(pos, 0), B = new THREE.Vector3().fromArray(pos, W * 3), C = new THREE.Vector3().fromArray(pos, (W + 1) * 3);
      if (B.sub(A).cross(C.sub(A)).dot(new THREE.Vector3(nor[0], nor[1], nor[2])) < 0) for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
      geo.setIndex(idx);
      return new THREE.Mesh(geo, mat);
    };
    if (long) { const wall = piece(0, face.length - 1); wall.position.set(ox, 0, oz); m.root.add(wall); continue; }
    // The downs, only beyond the terrain's own fine ring.
    const lod = new THREE.LOD(); lod.addLevel(new THREE.Object3D(), 0); lod.addLevel(piece(face.length - 1, rows - 1), 720);
    lod.position.set(ox, 0, oz); m.root.add(lod);
  }
  // Fallen chalk at the foot.
  const white = 0xe6e2d4, wet = 0x9aa08e;
  for (let i = 4; i < stations.length; i += 5) {
    const q = stations[i], k = F(q.s * 5, 20);
    if (k < 0.02) continue;
    const r = 3 + k * 16, x = foot[i][0] + q.n[0] * (14 + k * 30) - PORT_ORIGIN[0], z = foot[i][1] + q.n[1] * (14 + k * 30) - PORT_ORIGIN[1];
    m.mesh('plain', new THREE.IcosahedronGeometry(r, 1), x, -2, z, { ry: i, scale: [1.3, 0.8 + k, 1], tint: (h) => (h < 0 ? wet : mix(white, wet, 0.25)) });
  }
}
