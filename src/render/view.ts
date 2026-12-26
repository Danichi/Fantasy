import * as T from 'three';
import { Q } from '../core/settings';

// What the coming frame can see. The renderer opens a view before it draws and
// closes it after; in between:
// - parts of the world that are standing still, far off and out of sight are
//   taken out whole, so nothing walks through their thousands of pieces;
// - anything that would be a speck on screen is not drawn;
// - whoever keeps a crowd of copies (world/scatter.ts) is told where to look.

/** The camera's sight for this frame. */
export const VIEW = { eye: new T.Vector3(), frustum: new T.Frustum(), open: false, /** drawing a small reflection: leave out what would be tiny in it, and towns over the hills */ small: false };
/** Things nearer than this are never taken out for being off screen: they may cast a shadow into it. */
const NEAR = 105;
/** Still things nearer than this have their positions refreshed every frame anyway. */
const CLOSE = 60;

const lookers = new Set<(eye: T.Vector3, frustum: T.Frustum) => void>();
/** Call `fn` before each frame is drawn, with the camera's place and sight. */
export function beforeView(fn: (eye: T.Vector3, frustum: T.Frustum) => void) {
  lookers.add(fn);
  return () => lookers.delete(fn);
}

// Three asks the frustum about every mesh it might draw: answer "no" for specks too.
const sphere = new T.Sphere();
const inside = T.Frustum.prototype.intersectsObject;
T.Frustum.prototype.intersectsObject = function (object: T.Object3D) {
  if (!VIEW.open) return inside.call(this, object);
  const own = (object as T.InstancedMesh).boundingSphere;
  if (own === null) (object as T.InstancedMesh).computeBoundingSphere();
  const geometry = (object as T.Mesh).geometry;
  if (own === undefined && geometry.boundingSphere === null) geometry.computeBoundingSphere();
  sphere.copy(((own === undefined ? geometry.boundingSphere : (object as T.InstancedMesh).boundingSphere) as T.Sphere)).applyMatrix4(object.matrixWorld);
  const e = VIEW.eye, c = sphere.center, x = c.x - e.x, y = c.y - e.y, z = c.z - e.z, d2 = x * x + y * y + z * z, s = sphere.radius / (VIEW.small ? Q.speck * 3 : Q.speck);
  if (d2 > s * s && d2 > 100) return false;
  if (VIEW.small && d2 > 810000 && sphere.radius < 150) return false;
  return this.intersectsSphere(sphere);
};

interface Unit {
  /** frame of the next look at whether it moved */
  due: number;
  /** sum over its transforms when last looked at */
  mark: number;
  still: boolean;
  /** drawn sizes known, no lights and nothing that must always be drawn: may be taken out */
  bounded: boolean;
  x: number;
  y: number;
  z: number;
  r: number;
  /** a big gathering: its children are looked after one by one */
  open: boolean;
  /** how many children it had when that was decided */
  kids: number;
}
const units = new WeakMap<T.Object3D, Unit>();
let frame = 0, stagger = 0;
const EVERY = 30;

let sum = 0, count = 0;
function measure(o: T.Object3D) {
  const p = o.position, q = o.quaternion, s = o.scale;
  // (weights keep swaps from cancelling out)
  sum = sum * 1.0000001 + p.x * 1.31 + p.y * 2.17 + p.z * 3.7 + q.x * 5.3 + q.y * 7.9 + q.z * 11.3 + q.w * 13.1 + s.x * 17.9 + s.y * 19.7 + s.z * 23.3;
  count++;
  const kids = o.children;
  for (let i = 0; i < kids.length; i++) measure(kids[i]);
}
const box = new T.Box3(), ball = new T.Box3();
function bound(o: T.Object3D, u: Unit) {
  box.makeEmpty();
  u.bounded = true;
  o.traverse((c) => {
    const m = c as T.InstancedMesh & T.Light & T.SkinnedMesh;
    if (m.isLight || (c as T.LOD).isLOD || m.isSkinnedMesh) u.bounded = false;
    if (!m.geometry) return;
    if (!m.frustumCulled) return void (u.bounded = false);
    if (!u.bounded) return;
    if (m.boundingSphere === null) m.computeBoundingSphere();
    if (m.boundingSphere === undefined && m.geometry.boundingSphere === null) m.geometry.computeBoundingSphere();
    const b = (m.boundingSphere ?? m.geometry.boundingSphere) as T.Sphere;
    if (!(b.radius >= 0)) return; // (empty)
    box.union(sphere.copy(b).applyMatrix4(c.matrixWorld).getBoundingBox(ball));
  });
  if (!u.bounded || box.isEmpty() || !Number.isFinite(box.min.x + box.max.x)) return void (u.bounded = false);
  box.getBoundingSphere(sphere);
  [u.x, u.y, u.z, u.r] = [sphere.center.x, sphere.center.y, sphere.center.z, sphere.radius];
}

const taken: T.Object3D[] = [];
function tend(parent: T.Object3D, force: boolean, cull: boolean) {
  const eye = VIEW.eye, kids = parent.children;
  for (let i = 0; i < kids.length; i++) {
    const o = kids[i];
    let u = units.get(o);
    if (!u) units.set(o, (u = { due: frame + 1 + (stagger = (stagger + 7) % EVERY), mark: NaN, still: false, bounded: false, x: 0, y: 0, z: 0, r: 0, open: false, kids: -1 }));
    const n = o.children.length;
    if (n !== u.kids) {
      u.kids = n;
      let total = 0;
      if (n > 12) o.traverse(() => total++);
      u.open = total > 200;
    }
    if (u.open && !(o as T.Mesh).geometry) {
      // The gathering's own place, then each child in turn.
      if (o.matrixAutoUpdate) o.updateMatrix();
      if (o.matrixWorldAutoUpdate) o.matrixWorld.multiplyMatrices(parent.matrixWorld, o.matrix);
      o.matrixWorldNeedsUpdate = false;
      const p = o.matrixWorld.elements, moved = u.x !== p[12] || u.y !== p[13] || u.z !== p[14] || u.r !== p[0] + p[2] * 3;
      [u.x, u.y, u.z, u.r] = [p[12], p[13], p[14], p[0] + p[2] * 3];
      tend(o, force || moved, cull && o.visible);
      continue;
    }
    const x = u.x - eye.x, y = u.y - eye.y, z = u.z - eye.z, d2 = x * x + y * y + z * z;
    if (!force && u.still && u.bounded && frame < u.due && d2 > (u.r + CLOSE) * (u.r + CLOSE)) {
      // (nothing to do: it stands where it stood)
    } else {
      o.updateMatrixWorld(force);
      if (frame >= u.due || force) {
        u.due = frame + EVERY;
        sum = count = 0;
        measure(o);
        const mark = sum + count * 1009;
        u.still = mark === u.mark && !force;
        if (!u.still || !u.bounded) u.bounded = false;
        if (u.still && !u.bounded) bound(o, u);
        u.mark = mark;
      }
    }
    if (!cull || !o.visible || !u.still || !u.bounded) continue;
    const speck = u.r / Q.speck;
    if (d2 > speck * speck || (d2 > (u.r + NEAR) * (u.r + NEAR) && !seen(u))) {
      o.visible = false;
      taken.push(o);
    }
  }
}
function seen(u: Unit) {
  const planes = VIEW.frustum.planes;
  for (let i = 0; i < 6; i++) {
    const p = planes[i], n = p.normal;
    if (n.x * u.x + n.y * u.y + n.z * u.z + p.constant < -u.r - 2) return false;
  }
  return true;
}

// What stands in front should be drawn first, so that the card can skip whatever
// it hides. Three groups by material before distance; here it is a rough distance
// first (four bands), then material, so there is little more switching than before.
// The ground comes after everything standing on it, the sky after the ground.
export const GROUND_ORDER = 900;
type Item = { id: number; z: number; groupOrder: number; renderOrder: number; material: T.Material & { id: number } };
let far = 1;
/** Depth after projection says how far off a thing is, crowded toward 1: undo that for the bands. */
const band = (z: number) => {
  const metres = far / Math.max(1e-4, 1 - z);
  return metres < 9 ? 0 : metres < 30 ? 1 : metres < 100 ? 2 : 3;
};
export function nearFirst(a: Item, b: Item) {
  return a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || band(a.z) - band(b.z) || a.material.id - b.material.id || a.z - b.z || a.id - b.id;
}

const vp = new T.Matrix4();
/** Get the scene ready for this frame's drawing. Pair with `closeView`. `mirrored`: a reflection will also be drawn, so keep what the camera itself can't see. */
export function openView(scene: T.Scene, camera: T.PerspectiveCamera, mirrored: boolean) {
  frame++;
  camera.updateMatrixWorld();
  VIEW.eye.setFromMatrixPosition(camera.matrixWorld);
  VIEW.frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  for (const fn of lookers) fn(VIEW.eye, VIEW.frustum);
  far = 2 * camera.near; // (1 - z is nearly 2 near / metres)
  scene.matrixWorldAutoUpdate = false; // (each pass would do it all again)
  if (scene.matrixAutoUpdate) scene.updateMatrix();
  scene.matrixWorld.copy(scene.matrix);
  tend(scene, false, !mirrored);
  VIEW.open = true;
}
export function closeView(scene: T.Scene) {
  VIEW.open = false;
  scene.matrixWorldAutoUpdate = true;
  for (const o of taken) o.visible = true;
  taken.length = 0;
}
