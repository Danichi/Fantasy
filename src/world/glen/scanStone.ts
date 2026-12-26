// Photographed rock from the King's Road pack: each scan loaded once, closed at
// the back, stood in a unit box, and folded down to coarser versions for further
// off. Whoever sets it in the land (roadside.ts, scarStone.ts) shares them.
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { solidScan } from './solidScan';
import { weatherScan } from './limestone';
const { floor } = Math, V = T.Vector3;

/**
 * Fold a scan onto a coarse grid. Corners in one cell share a place, but keep a
 * vertex for each piece of the photograph that meets there, so no seam smears.
 */
export function folded(g: T.BufferGeometry, nx: number, ny: number, nz: number) {
  const p = g.getAttribute('position'), uv = g.getAttribute('uv'), face = g.getAttribute('scanFace'), index = g.index!;
  const cells = new Map<number, number[]>(), corners = new Map<string, number[]>(), cell = new Float64Array(p.count), corner: string[] = [];
  for (let i = 0; i < p.count; i++) {
    const k = floor((p.getX(i) + 1) * nx) + 512 * (floor((p.getY(i) + 1) * ny) + 512 * floor((p.getZ(i) + 1) * nz));
    const id = k + '|' + (face.getX(i) > 0.5 ? floor(uv.getX(i) * 14) + ',' + floor(uv.getY(i) * 14) : 'cut');
    cell[i] = k;
    corner.push(id);
    const s = cells.get(k) ?? [0, 0, 0, 0], c = corners.get(id) ?? [0, 0, 0, face.getX(i), k];
    s[0] += p.getX(i); s[1] += p.getY(i); s[2] += p.getZ(i); s[3]++;
    c[0] += uv.getX(i); c[1] += uv.getY(i); c[2]++;
    cells.set(k, s);
    corners.set(id, c);
  }
  const ids = new Map<string, number>(), pos: number[] = [], coords: number[] = [], scan: number[] = [], faces: number[] = [], seen = new Set<string>();
  for (const [id, [u, v, n, f, k]] of corners) {
    const s = cells.get(k)!;
    ids.set(id, scan.length);
    pos.push(s[0] / s[3], s[1] / s[3], s[2] / s[3]);
    coords.push(u / n, v / n);
    scan.push(f);
  }
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((j) => index.getX(i + j));
    if (cell[a] === cell[b] || cell[b] === cell[c] || cell[a] === cell[c]) continue;
    const key = [cell[a], cell[b], cell[c]].sort((m, n) => m - n).join();
    if (seen.has(key)) continue;
    seen.add(key);
    faces.push(ids.get(corner[a])!, ids.get(corner[b])!, ids.get(corner[c])!);
  }
  const out = new T.BufferGeometry();
  out.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  out.setAttribute('uv', new T.Float32BufferAttribute(coords, 2));
  out.setAttribute('scanFace', new T.Float32BufferAttribute(scan, 1));
  out.setIndex(faces);
  // One normal to a place, whichever pieces of the photograph meet there.
  out.computeVertexNormals();
  const n = out.getAttribute('normal'), sum = new Map<string, T.Vector3>(), at = (i: number) => pos[i * 3] + ',' + pos[i * 3 + 1] + ',' + pos[i * 3 + 2];
  for (let i = 0; i < n.count; i++) sum.set(at(i), (sum.get(at(i)) ?? new V()).add(new V().fromBufferAttribute(n, i)));
  for (let i = 0; i < n.count; i++) { const v = sum.get(at(i))!.clone().normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  return out;
}


export type Rock = 'namaqualand_cliff_02' | 'coastal_cliff_01' | 'rock_face_01' | 'rock_face_02';
/** Grids for the two coarser versions: across, up, deep. */
const GRIDS: Record<Rock, [number, number, number][]> = {
  namaqualand_cliff_02: [[30, 24, 7], [11, 9, 3]],
  coastal_cliff_01: [[30, 24, 7], [11, 9, 3]],
  rock_face_01: [[12, 10, 8], [5, 4, 3]],
  rock_face_02: [[10, 9, 8], [4, 4, 3]],
};
interface Scan { full: T.BufferGeometry; half: T.BufferGeometry; far: T.BufferGeometry; surface: T.MeshStandardMaterial }
const scans = new Map<Rock, Promise<Scan>>();
export function rockScan(key: Rock) {
  let p = scans.get(key);
  if (!p) scans.set(key, (p = read(key)));
  return p;
}
async function read(key: Rock): Promise<Scan> {
  const { scene } = await new GLTFLoader().loadAsync('/assets/kings-road/' + key + '.glb');
  scene.updateMatrixWorld(true);
  const parts: T.BufferGeometry[] = [];
  let surface!: T.MeshStandardMaterial;
  scene.traverse((o) => { if (o instanceof T.Mesh) { surface = o.material as T.MeshStandardMaterial; parts.push(o.geometry.clone().applyMatrix4(o.matrixWorld)); } });
  if (surface.map) surface.map.anisotropy = 4;
  const g = parts.length === 1 ? parts[0] : mergeGeometries(parts)!;
  g.computeBoundingBox();
  const box = g.boundingBox!, size = box.getSize(new V()), mid = box.getCenter(new V());
  g.translate(-mid.x, -box.min.y, -mid.z).scale(1 / size.x, 1 / size.y, 1 / size.z);
  const full = solidScan(g), [half, far] = GRIDS[key].map((n) => folded(full, ...n));
  if (new URLSearchParams(location.search).has('debug')) console.info('rock scan', key, [full, half, far].map((q) => q.index!.count / 3).join(' / '));
  return { full, half, far, surface };
}
/** Its photograph, wet in the rain and lit to suit the country. */
export function rockSkin(scan: Scan, rain: { value: number }, light: [number, number, number]) {
  const m = scan.surface.clone();
  weatherScan(m, rain);
  m.color.setRGB(...light);
  m.side = T.DoubleSide;
  return m;
}
