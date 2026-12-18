import * as T from 'three';
import { mulberry32 } from '../../core/math';
import { worldUV } from '../buildings';
import { heightAt } from '../terrainHeight';
import { StaticBatch } from '../cityKit';
import { block, finish } from './masonry';

// The western wall survives above the old floor sockets. On the sea side the
// lost masonry lies where it fell, leaving the bench's view unobstructed.
export function watchtower(parent: T.Object3D, x: number, z: number) {
  const tower = new T.Group(),
    r = mulberry32(1073),
    tau = 2 * Math.PI;
  const stone = [finish('s', 0xc6b9a2), finish('s', 0xa8a69d), finish('cliff', 0xc7c4c0)];
  const wet = finish('cliff', 0x938e80),
    cap = finish('s', 0xbcbbae);
  const h = heightAt(x, z);
  tower.position.set(x, h, z);
  const blocks = 22,
    angle = tau / blocks;
  for (let row = -4; row < 24; row++) {
    const y = row * 0.39;
    const belt = row === 3 || row === 12 || row === 20;
    for (let j = 0; j < blocks; j++) {
      const a = (j + (row & 1) * 0.5) * angle;
      const top = 15 - 6.8 * Math.cos(a + 0.27) + 2.2 * Math.sin(3 * a) + 1.75 * Math.sin(7 * a);
      if (row > top || (row > 20 && j % 3 === 1)) continue;
      // Offset joints prevent a line of mortar running up the whole wall.
      const radius = 2.98 + 0.045 * r() + Math.max(0, 4 - row) * 0.036 + (belt ? 0.155 : 0);
      const point = (theta: number, rad: number) => new T.Vector2(Math.cos(theta) * rad, -Math.sin(theta) * rad);
      let left = a + 0.006,
        right = a + angle - 0.006;
      if ((row >= 7 && row <= 10) || (row >= 15 && row <= 18)) {
        const mid = a + angle * 0.5;
        const slit = Math.round((mid - 0.63) / 1.571) * 1.571 + 0.63;
        const gap = 0.066;
        if (slit > mid) right = Math.min(right, slit - gap);
        else left = Math.max(left, slit + gap);
        if (right - left < 0.045) continue;
      }
      const inner = 2.24 + (r() - 0.5) * 0.05;
      const shape = new T.Shape([point(left, radius), point(right, radius), point(right, inner), point(left, inner)]);
      const depth = 0.333 + 0.018 * r(),
        chipped = row > top - 1;
      const geom = new T.ExtrudeGeometry(shape, { depth, bevelThickness: 0.021, bevelSize: 0.013, bevelSegments: 1 });
      geom.rotateX(-Math.PI / 2);
      const mat = belt ? cap : y < 1.1 || r() < 0.089 ? wet : stone[Math.floor(r() * 3)];
      const mesh = new T.Mesh(worldUV(geom, 1.42), mat);
      mesh.position.y = y + 0.019;
      if (chipped) mesh.rotation.set(0.044 * (r() - 0.5), 0.03 * (r() - 0.5), 0.048 * (r() - 0.5));
      tower.add(mesh);
    }
  }
  const beam = finish('w', 0xa88c66);
  for (let i = 0; i < 11; i++) {
    const a = (i * tau) / 11;
    if (Math.cos(a) > 0.32) continue;
    block(tower, beam, Math.cos(a) * 2.97, 4.42, Math.sin(a) * 2.97, 0.27, 0.29, 0.82 + r() * 0.45, 0.022).rotation.y =
      0.5 * Math.PI - a;
  }
  for (let i = 0; i < 74; i++) {
    const a = r() * tau,
      dist = 3.01 + 2.27 * r() ** 2;
    const u = dist * Math.cos(a),
      v = dist * Math.sin(a);
    const w = 0.16 + r() ** 2 * 0.72;
    const piece = block(
      tower,
      r() < 0.31 ? wet : stone[i % 3],
      u,
      heightAt(x + u, z + v) - h + 0.041,
      v,
      w,
      0.46 * w,
      0.69 * w,
      0.037,
      1.6,
    );
    piece.rotation.y = a;
    piece.rotation.x = r() - 0.5;
    piece.rotation.z = 0.74 * (r() - 0.5);
  }
  const batch = new StaticBatch();
  batch.addObject(tower);
  const meshes = batch.build(parent);
  for (const mesh of meshes) mesh.name = 'Gull Ridge watchtower';
}
