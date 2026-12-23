// A single shared flowering spike. Folded, midribbed leaves grow up a curved
// stem. Bells open from the bottom, with tightly closed buds at the tip.
import * as T from 'three';
import { mulberry32 } from '../../core/math';
import { heightAt } from '../terrainHeight';
import { windGL } from './air.js';
import { roadZ, ROAD_END } from './country';
import { countrySoil, fieldIndex, fieldTime, grainAt } from './fields';
import { habitatAt } from './habitat';

const V = T.Vector3;
const tau = Math.PI * 2;
function spike() {
  const pos: number[] = [],
    color: number[] = [],
    faces: number[] = [];
  const moss = new T.Color(0x6b8c34),
    stem = new T.Color(0x8f9955);
  const bud = new T.Color(0xd268ad),
    lip = new T.Color(0xffd4de);
  const point = (p: T.Vector3, c: T.Color, light = 1) => {
    pos.push(p.x, p.y, p.z);
    color.push(c.r * light, c.g * light, c.b * light);
    return pos.length / 3 - 1;
  };
  function join(a: number, sides: number) {
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      faces.push(a + i, a + j, a + sides + i, a + j, a + sides + j, a + sides + i);
    }
  }
  const axis = (t: number) => new V(0.084 * t * t, t, 0.043 * Math.sin(4 * t) * t);
  const radial = (t: number) => new V(Math.sin(t), 0, Math.cos(t));
  for (let j = 0; j <= 9; j++) {
    const t = j / 9;
    for (let k = 0; k < 4; k++) point(axis(t).addScaledVector(radial((k * tau) / 4), 0.009 - 0.006 * t), stem, 0.48 + 0.52 * t);
    if (j) join((j - 1) * 4, 4);
  }
  for (let i = 0; i < 10; i++) {
    const base = axis(0.08 + i * 0.047),
      a = i * 2.4;
    const size = 0.22 - 0.014 * i,
      dir = radial(a),
      cross = radial(a + Math.PI / 2);
    const start = pos.length / 3;
    for (let j = 0; j < 5; j++) {
      const t = j / 4,
        width = (0.015 + Math.sin(t * Math.PI)) * 0.21 * size;
      const centre = base.clone().addScaledVector(dir, t * size);
      centre.y += size * (0.46 * Math.sin(2.94 * t) + 0.065 * i * t - 0.17 * t * t);
      for (const sign of [-1, 0, 1]) {
        const v = centre.clone().addScaledVector(cross, sign * width);
        v.y += sign === 0 ? 0.16 * width : width * 0.15 * sign;
        point(v, moss, (0.53 + 0.62 * t) * (sign === 0 ? 1.21 : 0.76));
      }
      if (j)
        for (let k = 0; k < 2; k++) {
          const f = start + j * 3 + k;
          faces.push(f - 3, f - 2, f, f, f - 2, f + 1);
        }
    }
  }
  for (let i = 0; i < 17; i++) {
    const height = 0.47 + 0.031 * i,
      a = i * 2.4,
      scale = 1 - 0.64 * (i / 16) ** 2;
    const forward = radial(a),
      side = radial(a + Math.PI / 2),
      base = axis(height);
    const start = pos.length / 3;
    for (let j = 0; j < 4; j++) {
      const reach = [0, 0.033, 0.066, 0.078][j] * scale;
      const radius = [0.004, 0.019, 0.024, i > 12 ? 0.003 : 0.027][j] * scale;
      for (let k = 0; k < 7; k++) {
        const turn = (tau * k) / 7;
        const p = base.clone().addScaledVector(forward, reach + radius * (j === 3 ? 0.18 * Math.cos(3 * turn) : 0));
        p.addScaledVector(side, radius * Math.sin(turn));
        p.y += radius * Math.cos(turn) + reach * (0.16 + 0.036 * i - j * 0.19);
        point(p, j === 0 ? stem : j === 3 ? lip : bud, 0.73 + 0.13 * j + 0.19 * Math.cos(turn));
      }
      if (j) join(start + (j - 1) * 7, 7);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(color, 3));
  g.setIndex(faces);
  g.computeVertexNormals();
  return g;
}
export function foxgloves() {
  const geometry = spike();
  const material = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.85 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.clock = fieldTime;
    shader.vertexShader =
      windGL +
      '\nuniform float clock;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
      vec3 foot=instanceMatrix[3].xyz;
      float scale=1.-smoothstep(25.,46.,distance(foot,cameraPosition));
      vec3 bend=breeze(foot.xz,clock);
      vec4 mvPosition=instanceMatrix*vec4(transformed*scale,1.);
      mvPosition.xz+=bend.xy*(.12*position.y*position.y*scale);
      mvPosition=modelViewMatrix*mvPosition;
      gl_Position=projectionMatrix*mvPosition;
    `,
      );
  };
  return (section: number) => {
    const random = mulberry32(77014 + section);
    const tmp = new T.Object3D();
    const mesh = new T.InstancedMesh(geometry, material, 36);
    let count = 0;
    for (let j = 0; j < 4; j++) {
      const x = (section + random()) * 16;
      if (x < 207 || x > ROAD_END - 8 || (x > 770 && x < 871) || (x > 1534 && x < 1576)) continue;
      const side = random() < 0.5 ? -1 : 1;
      const m = (roadZ(x + 1) - roadZ(x - 1)) * 0.5;
      const z = roadZ(x) + side * (5.76 + 3.18 * random()) * Math.hypot(1, m);
      const kind = habitatAt(x, z);
      if (kind === 'water' || kind === 'scree' || grainAt(fieldIndex(x, z))) continue;
      const tint = random(),
        stems = 3 + Math.floor(7 * random());
      for (let k = 0; k < stems; k++) {
        const u = x + (random() - 0.5) * 3.8,
          v = z + (u - x) * m + random() * 1.34 - 0.67;
        const [y, dx, dz, wear, sun] = countrySoil(u, v, heightAt);
        if (wear > 0.31 || Math.hypot(dx, dz) > 0.78 || y < 1.2 || sun < 0.21) continue;
        const size = (0.48 + 0.51 * random()) * (kind === 'heath' ? 0.81 : 1);
        tmp.scale.setScalar(size);
        tmp.position.set(u, y - 0.042, v);
        tmp.rotation.set(0.24 * (random() - 0.5), tau * random(), 0.19 * (random() - 0.5));
        tmp.updateMatrix();
        mesh.setMatrixAt(count, tmp.matrix);
        mesh.setColorAt(count++, new T.Color(1, 0.72 + 0.32 * tint, 0.53 + 0.82 * tint).multiplyScalar(0.58 + 0.55 * sun));
      }
    }
    mesh.count = count;
    mesh.name = 'Foxglove colony';
    mesh.receiveShadow = true;
    return mesh;
  };
}
