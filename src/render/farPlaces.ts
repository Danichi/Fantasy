import * as T from 'three';
import { plainer } from './settled';
import { beforeView } from './view';

// A camp, a mill or a tomb is a dozen or more materials, so a dozen or more
// draws, however far off it stands. From the far side of the valley each of its
// textures is down to its one average colour anyway. So beyond FAR a place is
// drawn as a single mesh in those colours, and its own meshes step aside.
//
// The far mesh is made when a place is first far off, from what stands there
// then, and made again if anything there has moved, come or gone. What
// glows, is see-through or has its own shader is still drawn by itself.

const AFAR = ', from afar';
/** Metres from the edge of a place, and how much nearer it must be to turn back. */
const FAR = 380, BACK = 350;
/** Out of the camera's sight without touching `visible`, which belongs to the game. */
const ASIDE = 30;

interface Place {
  /** one group, or odd pieces that stand near each other */
  roots: T.Object3D[];
  box: T.Box3;
  far: T.Mesh | null;
  aside: T.Mesh[];
  mark: number;
  /** how often the far mesh was made: a place that keeps changing is left alone */
  times: number;
  on: boolean;
}
const places: Place[] = [], colours = new Map<T.Texture, T.Color | null>();
let turn = 0;

/** What a texture comes down to from afar: its average, in linear light. */
function average(map: T.Texture): T.Color | null {
  if (colours.has(map)) return colours.get(map)!;
  let c: T.Color | null = null;
  try {
    const n = 32, canvas = document.createElement('canvas');
    canvas.width = canvas.height = n;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(map.image as CanvasImageSource, 0, 0, n, n);
    const d = ctx.getImageData(0, 0, n, n).data, one = new T.Color();
    c = new T.Color(0, 0, 0);
    for (let i = 0; i < d.length; i += 4) c.add(one.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, map.colorSpace === T.SRGBColorSpace ? T.SRGBColorSpace : T.LinearSRGBColorSpace));
    c.multiplyScalar(1 / (n * n));
  } catch {
    // (not a picture the canvas can read: that mesh stays as it is)
  }
  colours.set(map, c);
  return c;
}

/** Plain, solid and lit like everything else: may be part of the far mesh. */
function plain(m: T.Mesh) {
  const a = m.material as T.MeshStandardMaterial, g = m.geometry;
  if (Array.isArray(a) || !a.isMeshStandardMaterial || (m as T.InstancedMesh).isInstancedMesh || (m as T.SkinnedMesh).isSkinnedMesh) return false;
  if (a.transparent || a.alphaTest > 0 || a.alphaMap || a.wireframe || !a.colorWrite || (a.emissiveIntensity > 0 && a.emissive.r + a.emissive.g + a.emissive.b > 0)) return false;
  if (m.layers.mask !== 1 || !m.frustumCulled || g.morphAttributes.position || g.drawRange.count !== Infinity) return false;
  const p = g.attributes.position as T.BufferAttribute, n = g.attributes.normal as T.BufferAttribute;
  return !!p?.array && !!n?.array && (!g.index || !!g.index.array) && (!a.map || !!a.map.image);
}

/** Changes when a mesh of the place moves, comes, goes or takes another look. */
function markOf(roots: T.Object3D[]) {
  let sum = 0;
  for (const root of roots) root.traverseVisible((o) => {
    const m = o as T.Mesh, e = o.matrixWorld.elements;
    if (m.isMesh) sum = sum * 1.0000001 + m.id * 1.31 + ((m.material as unknown as { id?: number }).id ?? 0) * 2.17 + e[12] * 3.7 + e[13] * 5.3 + e[14] * 7.9 + e[0] * 11.3 + e[5] * 13.1 + e[2] * 17.9 + e[6] * 19.7;
  });
  return sum;
}

function build(p: Place) {
  const at: number[] = [], look: number[] = [], index: number[] = [], aside: T.Mesh[] = [], v = new T.Vector3(), base = new T.Color(), turned = new T.Matrix3();
  for (const root of p.roots) root.traverseVisible((o) => {
    const m = o as T.Mesh;
    if (!m.isMesh || !plain(m)) return;
    const a = m.material as T.MeshStandardMaterial, tone = a.map ? average(a.map) : WHITE, { position, normal, color } = m.geometry.attributes, first = at.length / 3, flip = m.matrixWorld.determinant() < 0;
    if (!tone) return;
    base.copy(a.color).multiply(tone);
    turned.getNormalMatrix(m.matrixWorld);
    const own = a.vertexColors ? color : null;
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(m.matrixWorld);
      at.push(v.x, v.y, v.z);
      v.fromBufferAttribute(normal, i).applyMatrix3(turned).normalize();
      look.push(v.x, v.y, v.z, base.r * (own ? own.getX(i) : 1), base.g * (own ? own.getY(i) : 1), base.b * (own ? own.getZ(i) : 1));
    }
    const list = m.geometry.index?.array, n = list?.length ?? position.count, from = index.length;
    for (let i = 0; i < n; i++) index.push(first + (list ? list[i] : i));
    // (mirrored parts are wound the other way round)
    if (flip) for (let i = from; i < index.length; i += 3) [index[i], index[i + 1]] = [index[i + 1], index[i]];
    aside.push(m);
  });
  drop(p);
  if (aside.length < 3) return;
  const mark = p.mark, all = Uint32Array.from(index);
  // It is never seen from nearer than BACK, so only a plain version is kept (true to 12 cm), and only its own points.
  plainer(Float32Array.from(at), Float32Array.from(look), all.slice(), [BACK / 3000], ([level]) => {
    if (p.mark !== mark || !places.includes(p)) return; // (it changed meanwhile)
    const kept = level ?? all, seat = new Map<number, number>(), order = Uint32Array.from(kept, (k) => (seat.has(k) || seat.set(k, seat.size), seat.get(k)!)), n = seat.size;
    const points = new Float32Array(n * 3), facing = new Int8Array(n * 4), tint = new Uint16Array(n * 4);
    for (const [k, i] of seat) for (let c = 0; c < 3; c++) {
      points[i * 3 + c] = at[k * 3 + c];
      facing[i * 4 + c] = Math.round(look[k * 6 + c] * 127);
      tint[i * 4 + c] = Math.round(Math.min(1, look[k * 6 + 3 + c]) * 65535);
    }
    for (let i = 3; i < tint.length; i += 4) tint[i] = 65535;
    const g = new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(points, 3)).setAttribute('normal', new T.BufferAttribute(facing, 4, true)).setAttribute('color', new T.BufferAttribute(tint, 4, true));
    g.setIndex(new T.BufferAttribute(n < 65536 ? Uint16Array.from(order) : order, 1));
    p.far = new T.Mesh(g, material());
    p.far.name = (p.roots[0].name || 'A place') + AFAR;
    p.far.visible = false;
    p.far.raycast = () => {};
    p.aside = aside;
    scene!.add(p.far);
  });
}
/** Back to its own meshes, and no far mesh. */
function drop(p: Place) {
  if (p.on) show(p, false);
  p.aside = [];
  p.far?.removeFromParent();
  p.far?.geometry.dispose();
  p.far = null;
}
let scene: T.Object3D | null = null;
const WHITE = new T.Color(1, 1, 1);
let shared: T.MeshStandardMaterial | null = null;
const material = () => (shared ??= new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: T.DoubleSide }));

function show(p: Place, on: boolean) {
  p.on = on;
  p.far!.visible = on;
  for (const m of p.aside) m.layers.set(on ? ASIDE : 0);
}

/** Every building, camp and ruin that stands by itself in the world: neither a town nor a few odd pieces, and nothing that walks. */
export function farPlaces(world: T.Object3D) {
  const size = new T.Vector3();
  scene = world;
  const odd = new Map<string, T.Object3D[]>();
  for (const o of [...world.children]) {
    if ((o as T.Light).isLight || o.name.endsWith(AFAR)) continue;
    if ((o as T.Mesh).isMesh) {
      if (o.children.length || !plain(o as T.Mesh)) continue;
      const b = new T.Box3().setFromObject(o), c = b.getCenter(new T.Vector3());
      if (b.getSize(size).length() > 150) continue;
      const cell = Math.floor(c.x / 120) + ',' + Math.floor(c.z / 120);
      if (!odd.has(cell)) odd.set(cell, []);
      odd.get(cell)!.push(o);
      continue;
    }
    let solid = 0, walks = false;
    o.traverse((c) => {
      if ((c as T.SkinnedMesh).isSkinnedMesh) walks = true;
      if ((c as T.Mesh).isMesh && plain(c as T.Mesh)) solid++;
    });
    if (walks || solid < 6) continue;
    const across = new T.Box3().setFromObject(o).getSize(size).length();
    if (across > 5 && across < 190) farPlace([o]);
  }
  for (const l of odd.values()) if (l.length > 3) farPlace(l);
}

/** Draw these as one mesh from afar. */
function farPlace(roots: T.Object3D[]) {
  const box = new T.Box3();
  for (const o of roots) o.updateMatrixWorld(true), box.expandByObject(o);
  if (box.isEmpty()) return;
  // (its points are read again whenever the far mesh is made: render/settled.ts)
  for (const root of roots) root.traverse((o) => {
    const m = o as T.Mesh;
    if (m.isMesh && plain(m)) m.geometry.userData.keep = true;
  });
  places.push({ roots, box, far: null, aside: [], mark: NaN, times: 0, on: false });
}

beforeView((eye) => {
  turn++;
  for (let i = 0; i < places.length; i++) {
    const p = places[i];
    if (p.times > 6 || !p.roots.some((o) => o.parent)) {
      drop(p);
      places.splice(i--, 1);
      continue;
    }
    const far = p.roots.some((o) => o.visible && o.parent) && p.box.distanceToPoint(eye) > (p.on ? BACK : FAR);
    // (one place a frame is looked over for changes)
    if (far && turn % places.length === i) {
      const mark = markOf(p.roots);
      if (mark !== p.mark) {
        p.mark = mark;
        p.times++;
        build(p);
      }
    }
    const on = far && !!p.far;
    if (on !== p.on) show(p, on);
  }
});
