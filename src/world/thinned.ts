import * as T from 'three';
import { MeshoptSimplifier as S } from 'meshoptimizer/simplifier';

await S.ready;
/**
 * A model with about `share` of its triangles, for further off. Points keep
 * their places and everything they carry; loose leaves and small islands go
 * first. What is left is packed into arrays of its own.
 */
export function thinned(g: T.BufferGeometry, share: number, normals = 0.25) {
  const p = g.getAttribute('position'), n = g.getAttribute('normal'), index = g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: p.count }, (_, i) => i);
  const at = new Float32Array(p.count * 3), look = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    at.set([p.getX(i), p.getY(i), p.getZ(i)], i * 3);
    if (n) look.set([n.getX(i), n.getY(i), n.getZ(i)], i * 3);
  }
  const [kept] = S.simplifyWithAttributes(index, at, 3, look, 3, [normals, normals, normals], null, Math.floor((index.length * share) / 3) * 3, 1, ['Permissive', 'Prune']);
  return packed(g, kept);
}

/** Only the points `index` uses. */
export function packed(g: T.BufferGeometry, index: ArrayLike<number>) {
  const seat = new Int32Array(g.getAttribute('position').count).fill(-1), order: number[] = [], faces: number[] = [];
  for (let i = 0; i < index.length; i++) {
    const v = index[i];
    if (seat[v] < 0) (seat[v] = order.length), order.push(v);
    faces.push(seat[v]);
  }
  const out = new T.BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes) as [string, T.BufferAttribute][]) {
    // (loaded models may keep everything about a point side by side)
    const mixed = a as unknown as T.InterleavedBufferAttribute, side = mixed.isInterleavedBufferAttribute;
    const size = a.itemSize, src = side ? mixed.data.array : a.array, step = side ? mixed.data.stride : size, from = side ? mixed.offset : 0;
    const arr = new (src.constructor as Float32ArrayConstructor)(order.length * size);
    order.forEach((v, i) => { for (let k = 0; k < size; k++) arr[i * size + k] = src[from + v * step + k]; });
    out.setAttribute(name, new T.BufferAttribute(arr, size, a.normalized));
  }
  out.setIndex(faces);
  out.computeBoundingSphere();
  return out;
}

/**
 * A tree or bush with one leaf in `each`, and those larger, so the crown keeps
 * its bulk from further off. Leaves are the loose pieces of up to 12 triangles
 * that are small next to the whole, and not wood.
 */
export function sparser(g: T.BufferGeometry, each: number, grow = Math.sqrt(each)) {
  const p = g.getAttribute('position'), index = g.index!.array, root = Int32Array.from({ length: p.count }, (_, i) => i);
  const top = (v: number) => {
    while (root[v] !== v) v = root[v] = root[root[v]];
    return v;
  };
  for (let i = 0; i < index.length; i += 3) (root[top(index[i + 1])] = top(index[i])), (root[top(index[i + 2])] = top(index[i]));
  const pieces = new Map<number, number[]>();
  for (let i = 0; i < index.length; i += 3) {
    const k = top(index[i]);
    if (!pieces.has(k)) pieces.set(k, []);
    pieces.get(k)!.push(index[i], index[i + 1], index[i + 2]);
  }
  g.computeBoundingBox();
  const most = g.boundingBox!.getSize(new T.Vector3()).length() * 0.5, size = new T.Vector3(), box = new T.Box3();
  const wood = g.getAttribute('botany'); // (the glen's trees say which points are trunk and branch: glen/branchGeometry.ts)
  const kept: number[] = [], out = g.clone(), q = out.getAttribute('position'), c = new T.Vector3(), v = new T.Vector3();
  let n = 0;
  for (const piece of pieces.values()) {
    box.makeEmpty();
    for (const i of piece) box.expandByPoint(v.fromBufferAttribute(p, i));
    const leaf = piece.length <= 36 && box.getSize(size).length() < most && !(wood && Math.abs(wood.getY(piece[0]) - 1) < 0.1);
    if (leaf && n++ % each) continue;
    kept.push(...piece);
    if (!leaf) continue;
    const points = [...new Set(piece)];
    c.set(0, 0, 0);
    for (const i of points) c.add(v.fromBufferAttribute(p, i));
    c.divideScalar(points.length);
    for (const i of points) {
      v.fromBufferAttribute(p, i).sub(c).multiplyScalar(grow).add(c);
      q.setXYZ(i, v.x, v.y, v.z);
    }
  }
  return packed(out, kept);
}
