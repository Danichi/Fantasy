import * as T from 'three';

// Scans are normalized to a unit box with the photographed face toward +Z.
// Retain the original UV islands on the face. Weld positions only for finding
// exposed edges, since lighting and UV seams are not holes in the stone.
export function solidScan(g: T.BufferGeometry) {
  const p = g.getAttribute('position'),
    uv = g.getAttribute('uv'),
    normal = g.getAttribute('normal');
  const ids = new Map<string, number>(),
    weld: number[] = [];
  const positions: number[] = [],
    normals: number[] = [],
    coords: number[] = [],
    scan: number[] = [];
  const indices: number[] = [],
    edges = new Map<number, number>();
  function vertex(x: number, y: number, z: number) {
    positions.push(x, y, z);
    coords.push(0, 0);
    scan.push(0);
    return scan.length - 1;
  }
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const key = [x, y, z].join(',');
    if (!ids.has(key)) ids.set(key, i);
    weld.push(ids.get(key)!);
    vertex(x, y, 0.76 * z + 0.12);
    coords[2 * i] = uv.getX(i);
    coords[2 * i + 1] = uv.getY(i);
    scan[i] = 1;
    normals.push(normal.getX(i), normal.getY(i), normal.getZ(i) / 0.76);
  }
  // Recess and taper the reverse face. Minimum thickness is 0.24 of
  // placement depth even at the deepest point on the photographed side.
  for (let i = 0; i < p.count; i++) {
    vertex(0.66 * p.getX(i), 0.7 * p.getY(i) + 0.105, -0.38 - 0.24 * p.getZ(i));
  }
  function edge(a: number, b: number) {
    const key = a * p.count + b,
      rev = b * p.count + a;
    if (edges.get(rev)) edges.set(rev, edges.get(rev)! - 1);
    else edges.set(key, (edges.get(key) ?? 0) + 1);
  }
  const at = (i: number) => (g.index ? g.index.getX(i) : i);
  for (let i = 0; i < (g.index?.count ?? p.count); i += 3) {
    const a = at(i),
      b = at(i + 1),
      c = at(i + 2);
    const u = weld[a],
      v = weld[b],
      w = weld[c];
    if (u === v || v === w || u === w) continue;
    indices.push(a, b, c, w + p.count, v + p.count, u + p.count);
    edge(u, v);
    edge(v, w);
    edge(w, u);
  }
  // Duplicate the rim for a hard crease and independent world-space texture.
  const rims = new Map<number, number>();
  function rim(i: number) {
    if (!rims.has(i)) rims.set(i, vertex(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]));
    return rims.get(i)!;
  }
  // Break the cut into two sloping facets. Cache one shoulder per
  // welded rim vertex so adjacent facets share their entire edge.
  const shoulders = new Map<number, number>();
  function shoulder(i: number) {
    if (!shoulders.has(i)) {
      const x = p.getX(i),
        y = p.getY(i) - 0.5;
      const fault = Math.sin(13 * x + 7 * y) * Math.cos(11 * y - 5 * x);
      const scale = 0.93 + 0.12 * fault;
      const z = positions[3 * i + 2];
      shoulders.set(
        i,
        vertex(x * scale, 0.47 + y * scale, z + (0.48 + 0.18 * fault) * (positions[3 * (i + p.count) + 2] - z)),
      );
    }
    return shoulders.get(i)!;
  }
  for (const [key, count] of edges) {
    const a = Math.floor(key / p.count),
      b = key % p.count;
    for (let n = 0; n < count; n++) {
      const u = shoulder(a),
        v = shoulder(b);
      indices.push(rim(b), rim(a), u, rim(b), u, v, v, u, a + p.count, v, a + p.count, b + p.count);
    }
  }
  const solid = new T.BufferGeometry();
  solid.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  solid.setAttribute('uv', new T.Float32BufferAttribute(coords, 2));
  solid.setAttribute('scanFace', new T.Float32BufferAttribute(scan, 1));
  solid.setIndex(indices);
  solid.computeVertexNormals();
  const out = solid.getAttribute('normal');
  for (let i = 0; i < p.count; i++) out.setXYZ(i, normals[i * 3], normals[i * 3 + 1], normals[i * 3 + 2]);
  solid.normalizeNormals();
  solid.computeBoundingBox();
  return solid;
}
