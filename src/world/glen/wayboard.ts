import * as T from 'three';
import { mulberry32 } from '../../core/math';
import { heightAt } from '../terrainHeight';
import { block, finish, scan } from './masonry';
import { StaticBatch } from '../cityKit';
import { physics } from '../../physics/physics';

// The waykeeper repaints lettering on the weathered board. Only the paint
// is a decal. The oak grain remains visible in the letters and exposed gaps.
function lettering(title: string, sub: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const g = canvas.getContext('2d')!;
  const paint = new T.CanvasTexture(canvas);
  paint.colorSpace = T.SRGBColorSpace;
  paint.anisotropy = 8;
  const draw = () => {
    const r = mulberry32(5938);
    g.clearRect(0, 0, 1024, 256);
    g.strokeStyle = '#ddad58';
    g.lineWidth = 4;
    g.strokeRect(20, 18, 984, 220);
    for (const x of [76, 948]) {
      g.beginPath();
      g.moveTo(x, 85);
      g.lineTo(x + 15, 128);
      g.lineTo(x, 171);
      g.lineTo(x - 15, 128);
      g.closePath();
      g.stroke();
    }
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '400 102px "IM Fell English SC", Georgia, serif';
    g.fillStyle = '#ffdc8d';
    g.fillText(title, 512, sub ? 96 : 130, 756);
    if (sub) {
      g.font = '400 45px "IM Fell English", Georgia, serif';
      g.fillStyle = '#ffedbc';
      g.fillText(sub, 512, 186, 750);
    }
    for (let j = 0; j < 1230; j++) g.clearRect(r() * 1024, r() * 256, 1 + r() ** 2 * 12, 0.25 + r() * 1.4);
    paint.needsUpdate = true;
  };
  draw();
  void Promise.all([document.fonts.load('400 102px "IM Fell English SC"'), document.fonts.load('400 45px "IM Fell English"')])
    .then(draw)
    .catch(() => {});
  return new T.MeshStandardMaterial({
    map: paint,
    transparent: true,
    depthWrite: false,
    normalMap: scan('w', true),
    normalScale: new T.Vector2(0.26, 0.26),
    roughness: 0.82,
  });
}

export function wayboard(scene: T.Scene, title: string, sub: string, x: number, z: number, yaw: number, width = 3.2) {
  const board = new T.Group(),
    oak = finish('w', 0x925834),
    trim = finish('w', 0xd19e60),
    iron = finish('', 0x403635);
  const w = width * 0.78,
    h = w * 0.25,
    base = heightAt(x, z),
    centre = 1.87;
  board.position.set(x, base, z);
  board.rotation.y = yaw;
  for (const side of [-1, 1]) {
    const u = side * (w * 0.5 - 0.148);
    const foot = new T.Vector3(u, 0, -0.12).applyQuaternion(board.quaternion).add(board.position);
    const low = heightAt(foot.x, foot.z) - base - 0.16;
    const high = centre + h * 0.5 + 0.17;
    block(board, oak, u, (low + high) * 0.5, -0.12, 0.155, high - low, 0.155, 0.013);
    block(board, trim, u, high, -0.12, 0.207, 0.087, 0.207, 0.018);
    block(board, iron, u, high - 0.087, -0.12, 0.168, 0.071, 0.168, 0.008);
    block(board, iron, u, low + 0.265, -0.12, 0.172, 0.31, 0.172, 0.017);
    physics.addBox(
      new T.Vector3(foot.x, base + (high + low) * 0.5, foot.z),
      new T.Vector3(0.08, (high - low) * 0.5, 0.08),
      board.quaternion,
    );
    block(board, trim, 0, centre + side * (h * 0.5 + 0.035), 0, w + 0.18, 0.072, 0.174, 0.012);
    block(board, iron, side * (w * 0.5 + 0.024), centre, 0, 0.061, h + 0.06, 0.138, 0.011);
    for (const t of [-1, 1]) {
      const nail = new T.Mesh(new T.SphereGeometry(0.026, 10, 6), iron);
      nail.position.set(side * (w * 0.5 - 0.105), centre + t * h * 0.31, 0.049);
      board.add(nail);
    }
  }
  block(board, oak, 0, centre, 0, w + 0.04, h, 0.096, 0.012, 1.48);
  const batch = new StaticBatch();
  batch.addObject(board);
  batch.build(scene);
  const paint = new T.Mesh(new T.PlaneGeometry(w, h), lettering(title, sub));
  paint.position.set(0, centre, 0.052).applyQuaternion(board.quaternion).add(board.position);
  paint.rotation.y = yaw;
  scene.add(paint);
}
