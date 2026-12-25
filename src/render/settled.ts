import * as T from 'three';
import { Q } from '../core/settings';
import { beforeView } from './view';
import type { FarAnswer, FarAsk } from './farShape.worker';

// Scenery that has been built and will not change again. Two things are done to it:
// - Its big meshes get versions for further off: the same points with fewer
//   triangles between them. How far off each may be used follows from how much
//   of its surface it moved, so that is always less than a pixel. A worker works
//   them out while the game runs; until then the full mesh is drawn.
// - Once a shape is on the graphics card, the copy of it in memory is dropped.
//
// A geometry that something will read again (to build collision, merge or edit)
// says so with `userData.keep = true`, and keeps its arrays.

/** How far a surface may move in each version (metres), and how far off that is too little to see. */
const SLACK = [0.03, 0.1, 0.32], PIXELS = 1500;
/** Meshes with fewer triangles than this are left as they are. */
const LEAST = 1200;

interface Entry {
  mesh: T.Mesh;
  shapes: T.BufferGeometry[];
  /** use shapes[i] from this many metres */
  from: number[];
  now: number;
}
const entries: Entry[] = [], waiting: { shape: T.BufferGeometry; meshes: T.Mesh[] }[] = [], known = new WeakSet<T.BufferGeometry>();
let worker: Worker | null = null, asked = 0;

/** `far: false` only drops the memory copies; `drop: false` only makes the far versions. */
export function settle(root: T.Object3D, { far = true, drop = true } = {}) {
  root.updateMatrixWorld(true);
  const byShape = new Map<T.BufferGeometry, T.Mesh[]>();
  root.traverse((o) => {
    const m = o as T.Mesh, g = m.geometry;
    if (!m.isMesh || !g?.attributes.position || (m as T.SkinnedMesh).isSkinnedMesh || (m as T.BatchedMesh).isBatchedMesh) return;
    if (!byShape.has(g)) byShape.set(g, []);
    byShape.get(g)!.push(m);
  });
  for (const [shape, meshes] of byShape) {
    if (known.has(shape)) continue;
    known.add(shape);
    if (drop) for (const a of parts(shape)) a.onUpload(sent);
    if (far && simple(shape) && meshes.every((m) => !(m as T.InstancedMesh).isInstancedMesh)) {
      waiting.push({ shape, meshes });
      if (drop) shape.userData.settled = true;
    } else if (drop) letGo(shape);
  }
  next();
}
const simple = (g: T.BufferGeometry) =>
  !!g.index && g.index.count >= LEAST * 3 && g.groups.length < 2 && !Object.keys(g.morphAttributes).length && g.drawRange.count === Infinity && !(g as T.InstancedBufferGeometry).isInstancedBufferGeometry && Object.values(g.attributes).every((a) => (a as T.BufferAttribute).isBufferAttribute);

/** One shape at a time, so there is never a pile of copies on the way to the worker. */
function next() {
  if (asked || !waiting.length) return;
  worker ??= new Worker(new URL('./farShape.worker.ts', import.meta.url), { type: 'module' });
  const { shape, meshes } = waiting.shift()!, p = shape.attributes.position, n = shape.attributes.normal, c = shape.attributes.tint ?? shape.attributes.color;
  if (!p.array || !meshes.some((m) => m.parent)) return next();
  // (only the points this shape uses: tiles of a bigger surface share theirs)
  const seat = new Int32Array(p.count).fill(-1), used: number[] = [], index = Uint32Array.from(shape.index!.array, (v) => (seat[v] < 0 && (seat[v] = used.push(v) - 1), seat[v]));
  const at = new Float32Array(used.length * 3), look = new Float32Array(used.length * 6);
  used.forEach((v, i) => {
    at[i * 3] = p.getX(v); at[i * 3 + 1] = p.getY(v); at[i * 3 + 2] = p.getZ(v);
    if (n) look[i * 6] = n.getX(v), look[i * 6 + 1] = n.getY(v), look[i * 6 + 2] = n.getZ(v);
    if (c) look[i * 6 + 3] = c.getX(v), look[i * 6 + 4] = c.getY(v), look[i * 6 + 5] = c.getZ(v);
  });
  const scale = Math.max(...meshes.map((m) => m.matrixWorld.getMaxScaleOnAxis())) || 1, id = ++asked;
  worker.onmessage = ({ data }: MessageEvent<FarAnswer>) => {
    if (data.id !== id) return;
    asked = 0;
    ready(shape, meshes, data.levels.map((l) => l && (p.count < 65536 ? Uint16Array.from(l, (v) => used[v]) : l.map((v) => used[v]))));
    if (shape.userData.settled) letGo(shape);
    setTimeout(next, 4);
  };
  worker.onerror = (e) => {
    console.warn('No far shapes', e.message);
    asked = 0;
    waiting.length = 0;
  };
  worker.postMessage({ id, at, look, index, slack: SLACK.map((s) => s / scale) } satisfies FarAsk, [at.buffer, look.buffer, index.buffer]);
}

function ready(shape: T.BufferGeometry, meshes: T.Mesh[], levels: (Uint16Array | Uint32Array | null)[]) {
  if (!shape.boundingSphere) shape.computeBoundingSphere();
  const shapes = [shape], from = [0];
  levels.forEach((index, i) => {
    if (!index) return;
    const g = new T.BufferGeometry();
    for (const [name, a] of Object.entries(shape.attributes)) g.setAttribute(name, a);
    g.setIndex(new T.BufferAttribute(index, 1));
    g.index!.onUpload(forget);
    g.boundingSphere = shape.boundingSphere;
    g.boundingBox = shape.boundingBox;
    g.userData = shape.userData;
    shapes.push(g);
    from.push(SLACK[i] * PIXELS);
  });
  if (shapes.length < 2) return;
  for (const mesh of meshes) if (mesh.geometry === shape) entries.push({ mesh, shapes, from, now: 0 });
  // Taken down: whichever version was on show, the rest go with it.
  let ended = false;
  const end = () => {
    if (ended) return;
    ended = true;
    for (const g of shapes) g.dispose();
    for (let i = entries.length - 1; i >= 0; i--) if (entries[i].shapes === shapes) entries.splice(i, 1);
  };
  for (const g of shapes) g.addEventListener('dispose', end);
}

const ball = new T.Sphere();
beforeView((eye) => {
  for (const e of entries) {
    if (e.mesh.geometry !== e.shapes[e.now]) continue; // (somebody gave it another shape)
    const d = Math.max(0, ball.copy(e.shapes[0].boundingSphere!).applyMatrix4(e.mesh.matrixWorld).distanceToPoint(eye)) / Math.min(1, Q.detail + 0.15);
    let to = e.from.length - 1;
    // (a little further to go plain than to come back)
    while (to > 0 && d < e.from[to] * (to > e.now ? 1.08 : 1)) to--;
    if (to !== e.now) e.mesh.geometry = e.shapes[(e.now = to)];
  }
});

const onCard = new WeakSet<T.BufferAttribute>();
const sent = function (this: T.BufferAttribute) {
  onCard.add(this);
};
const forget = function (this: T.BufferAttribute) {
  (this as { array: unknown }).array = null;
};
const parts = (g: T.BufferGeometry) => ([g.index, ...Object.values(g.attributes)] as (T.BufferAttribute | null)[]).filter((a): a is T.BufferAttribute => !!a?.isBufferAttribute && !!a.array && a.usage === T.StaticDrawUsage);
/** Drop the memory copy of a shape once it has been sent to the graphics card. Small ones are left: builders like to reuse those. */
function letGo(g: T.BufferGeometry, least = 24000) {
  if (g.userData.keep) return;
  if (!g.boundingSphere) g.computeBoundingSphere();
  if (!g.boundingBox) g.computeBoundingBox();
  for (const a of parts(g)) if (a.array.byteLength >= least) onCard.has(a) ? forget.call(a) : a.onUpload(forget);
}
