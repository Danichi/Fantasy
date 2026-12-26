// Canonical, worker-safe master plan of Port Aurelle. Terrain, water, roads,
// buildings, sailing, quests and the map all read the city from here.
//
// The city was laid out from five reference paintings (docs/design/port-aurelle.md).
// Everything is written in LOCAL metres around the fountain in the Exchange:
//   u  east (out to sea)     v  south     y  metres above datum (the sea is at -1.2)
// `at(u, v)` turns local into world. Nothing is rotated: north is -v.
//
//                 castle (-20,-500)
//                      |                      lighthouse (455,-440)
//      academy         |  north    warehouse      ) breakwater
//      (-185,-150)     |  docks    pier          /
//                 colonnade  [harbour]          /
//      market rise   PLAZA (0,0)            open sea
//         gate (-55,100)     bridge (104,30)
//                 lower town   [fishing basin]  spit
//             approach hill (4,247)
export type P2 = [number, number];
/** A street or path vertex: u, v and the height of its surface. */
export type P3 = [number, number, number];

export const PORT_REVISION = 3;
/** The fountain in the Grand Exchange, in world metres. */
export const PORT_ORIGIN: P2 = [4080, -1200];
export const at = (u: number, v: number): P2 => [PORT_ORIGIN[0] + u, PORT_ORIGIN[1] + v];
export const toLocal = (x: number, z: number): P2 => [x - PORT_ORIGIN[0], z - PORT_ORIGIN[1]];

// ---- small maths (no imports: the height worker loads this file) ------------------
const smooth = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Signed distance to a closed polygon: positive inside. */
export function polyInside(poly: readonly P2[], u: number, v: number) {
  let d = Infinity,
    inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[j],
      [bx, by] = poly[i];
    const ex = bx - ax,
      ey = by - ay,
      wx = u - ax,
      wy = v - ay;
    const t = Math.max(0, Math.min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey)));
    const dx = wx - ex * t,
      dy = wy - ey * t;
    d = Math.min(d, dx * dx + dy * dy);
    if (by > v !== ay > v && u < ((ax - bx) * (v - by)) / (ay - by) + bx) inside = !inside;
  }
  return inside ? Math.sqrt(d) : -Math.sqrt(d);
}
/** The same for the long shoreline, asked thousands of times while the city is raised: each 16 m square of ground keeps the few edges that can be nearest there. */
const near = new Map<number, { edges: Float64Array; sign: number }>();
function shoreInside(poly: readonly P2[], u: number, v: number) {
  const size = 16, R = size * 0.7072, i = Math.floor(u / size), j = Math.floor(v / size), key = i * 65536 + j;
  let cell = near.get(key);
  if (!cell) {
    const cu = (i + 0.5) * size, cv = (j + 0.5) * size, mid = polyInside(poly, cu, cv), reach = Math.abs(mid) + 2 * R + 1e-6, edges: number[] = [];
    if (Math.abs(mid) > R) for (let q = 0, p = poly.length - 1; q < poly.length; p = q++) {
      const [ax, ay] = poly[p], ex = poly[q][0] - ax, ey = poly[q][1] - ay, k = 1 / (ex * ex + ey * ey), t = Math.max(0, Math.min(1, ((cu - ax) * ex + (cv - ay) * ey) * k));
      if (Math.hypot(cu - ax - ex * t, cv - ay - ey * t) <= reach) edges.push(ax, ay, ex, ey, k);
    }
    near.set(key, (cell = { edges: Float64Array.from(edges), sign: mid > 0 ? 1 : -1 }));
  }
  const e = cell.edges;
  if (!e.length) return polyInside(poly, u, v); // (an edge runs through this square)
  let d = Infinity;
  for (let k = 0; k < e.length; k += 5) {
    const wx = u - e[k], wy = v - e[k + 1], t = Math.max(0, Math.min(1, (wx * e[k + 2] + wy * e[k + 3]) * e[k + 4])), dx = wx - e[k + 2] * t, dy = wy - e[k + 3] * t;
    d = Math.min(d, dx * dx + dy * dy);
  }
  return cell.sign * Math.sqrt(d);
}
/** Signed distance to a turned rectangle: negative inside. */
function rect(u: number, v: number, cu: number, cv: number, hu: number, hv: number, yaw = 0) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw),
    x = u - cu,
    y = v - cv;
  // local +x runs along (cos, -sin), as a three.js object with rotation.y = yaw
  const a = Math.abs(x * c - y * s) - hu,
    b = Math.abs(x * s + y * c) - hv;
  return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(0, Math.max(a, b));
}
const lineCache = new WeakMap<object, Float64Array>();
/** Nearest point of a polyline: distance and interpolated third component. */
function nearest(line: readonly (readonly number[])[], u: number, v: number) {
  let best = Infinity,
    y = 0;
  let len = lineCache.get(line);
  if (!len) {
    len = new Float64Array(line.length);
    for (let i = 1; i < line.length; i++)
      len[i] = (line[i][0] - line[i - 1][0]) ** 2 + (line[i][1] - line[i - 1][1]) ** 2;
    lineCache.set(line, len);
  }
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1],
      b = line[i],
      ex = b[0] - a[0],
      ey = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((u - a[0]) * ex + (v - a[1]) * ey) / len[i]));
    const d = (u - a[0] - ex * t) ** 2 + (v - a[1] - ey * t) ** 2;
    if (d < best) {
      best = d;
      y = (a[2] ?? 0) + ((b[2] ?? 0) - (a[2] ?? 0)) * t;
    }
  }
  return { d: Math.sqrt(best), y };
}
/** Points every `step` metres along a polyline, with its heading there. */
export function along(line: readonly (readonly number[])[], step: number, start = 0) {
  const out: { u: number; v: number; y: number; dir: P2; s: number }[] = [];
  let acc = 0,
    next = start;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1],
      b = line[i],
      len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    while (next <= acc + len + 1e-6) {
      const t = len ? (next - acc) / len : 0;
      out.push({
        u: lerp(a[0], b[0], t),
        v: lerp(a[1], b[1], t),
        y: lerp(a[2] ?? 0, b[2] ?? 0, t),
        dir: [(b[0] - a[0]) / (len || 1), (b[1] - a[1]) / (len || 1)],
        s: next,
      });
      next += step;
    }
    acc += len;
  }
  return out;
}

// ---- levels --------------------------------------------------------------------------
/** Surface heights of the city's floors (metres above datum). */
export const LEVEL = {
  quay: 1.8,
  pier: 2.2,
  mole: 3.2,
  plaza: 6,
  gate: 7,
  parade: 46,
  academy: 60,
  castle: 64,
  belvedere: 78,
  crest: 67,
  light: 7,
} as const;

// ---- the shape of the land --------------------------------------------------------------
/** Harbour front, north to south: castle headland, north docks, the city quay, to the bridge. */
export const CITY_QUAY: P2[] = [
  [80, -352], [52, -342], [26, -318], [6, -278], [-2, -232], [2, -186], [14, -142], [28, -102], [38, -62], [48, -26], [62, 2], [80, 20],
];
/** The fishing basin, clockwise from the bridge's west abutment back to its east one. */
export const BASIN_QUAY: P2[] = [
  [80, 38], [64, 50], [46, 62], [34, 82], [32, 106], [38, 128], [54, 144], [78, 152], [104, 150], [126, 138], [138, 116], [142, 90], [138, 64], [128, 40],
];
/** The bonded pier: a broad stone arm of warehouses, root (north) to its rounded head. */
export const PIER_LINE: P2[] = [[98, -352], [112, -280], [136, -190], [164, -108], [188, -62]];
export const PIER_HALF = 21;
/** The hooked breakwater from the pier head out to the lighthouse. */
export const MOLE_LINE: P2[] = [
  [196, -66], [226, -92], [252, -128], [274, -172], [294, -226], [308, -284], [312, -342], [322, -390], [350, -424], [392, -440], [424, -441],
];
export const MOLE_HALF = 5;
export const LIGHTHOUSE_LOCAL: P2 = [455, -440];
export const LIGHT_ROCK_R = 34;
/** Mainland coast. Between the quays above, it is rock and shingle. */
const MAINLAND: P2[] = [
  // north shore and the castle's sea cliff
  [-900, -1000], [60, -1000], [118, -745], [120, -700], [150, -620], [146, -540], [128, -470], [112, -410], [104, -372],
  [98, -356],
  ...CITY_QUAY,
  [80, 38], ...BASIN_QUAY.slice(1),
  // the spit east of the basin: rocky and open to the sea
  [128, 20], [146, 8], [170, 12], [190, 32], [201, 62], [197, 100], [206, 134], [196, 170], [184, 200], [182, 236], [160, 272], [128, 300], [84, 318], [40, 344], [-20, 356], [-90, 372], [-180, 400], [-420, 420], [-900, 440],
];
/** Quay walls (sheer, faced with stone) as opposed to natural rock. */
export const QUAYS: P2[][] = [CITY_QUAY, BASIN_QUAY];
/** The bridge at the basin's mouth: west abutment to east. */
export const BRIDGE_SPAN = { a: [76, 29] as P2, b: [132, 30] as P2, half: 4.2, deck: 5.4, abut: 2.6 };

const pierD = (u: number, v: number) => PIER_HALF - nearest(PIER_LINE, u, v).d;
const moleD = (u: number, v: number) => MOLE_HALF - nearest(MOLE_LINE, u, v).d;
const rockD = (u: number, v: number) => {
  const a = Math.atan2(v - LIGHTHOUSE_LOCAL[1], u - LIGHTHOUSE_LOCAL[0]);
  const r = LIGHT_ROCK_R * (1 + 0.12 * Math.sin(a * 3 + 1) + 0.07 * Math.sin(a * 7));
  return r - Math.hypot(u - LIGHTHOUSE_LOCAL[0], (v - LIGHTHOUSE_LOCAL[1]) * 1.15);
};
/** Metres inside the shoreline (negative in the water), and which shore it is. */
export function shoreAt(u: number, v: number) {
  const land = shoreInside(MAINLAND, u, v),
    pier = pierD(u, v),
    mole = moleD(u, v),
    rock = rockD(u, v);
  return { d: Math.max(land, pier, mole, rock), land, pier, mole, rock };
}

// ---- hills ------------------------------------------------------------------------------
/** The Academy's court on its hill: `yaw` turns the frame so +z local faces the city (south-east). */
export const ACADEMY_FRAME = { at: [-185, -150] as P2, yaw: 0.52, hu: 80, hv: 33 };
/** The training ground below the Academy terrace. */
export const PARADE = { at: [-132, -92] as P2, yaw: 0.52, hu: 42, hv: 14 };
export const CASTLE_FRAME = { at: [-20, -500] as P2, yaw: 0.12, hu: 50, hv: 32 };
/** The Academy's western fencing terrace, high over the gate: the whole port in one look. */
export const BELVEDERE = { at: [-285, 85] as P2, yaw: 1.396, hu: 27, hv: 8 };
export const PLAZA_RECT = { at: [6, 14] as P2, hu: 52, hv: 38 };

/** Turn a frame's local (x, z) into city (u, v). */
export function inFrame(f: { at: P2; yaw: number }, x: number, z: number): P2 {
  const c = Math.cos(f.yaw),
    s = Math.sin(f.yaw);
  return [f.at[0] + x * c + z * s, f.at[1] - x * s + z * c];
}

// ---- streets ------------------------------------------------------------------------------
export interface Street {
  id: string;
  name: string;
  half: number;
  pts: P3[];
}
const L = LEVEL;
/** Every public way, with its surface height. The ground is levelled to these, so they are always walkable. */
export const STREETS: Street[] = [
  { id: 'approach', name: 'The Sea View', half: 4.6, pts: [
    [-420, 196, 20], [-340, 206, 27], [-268, 232, 39], [-196, 262, 51], [-120, 280, 60], [-52, 280, 66], [-10, 267, 68.6], [4, 247, 68.2],
    // over the brow and straight down to the gate, the whole harbour open below
    [-4, 226, 59.8], [-14, 205, 50.6], [-30, 182, 39.4], [-40, 158, 29], [-44, 136, 19.9], [-50, 118, 12.4], [-55, 105, 7.4], [-55, 100, L.gate],
  ] },
  { id: 'gate', name: 'Gate Street', half: 5, pts: [[-55, 100, L.gate], [-52, 78, 6.8], [-44, 54, 6.4], [-30, 34, L.plaza]] },
  { id: 'rise', name: 'Academy Rise', half: 5, pts: [[-54, 92, 7], [-66, 62, 8.5], [-78, 30, 10.5], [-88, -4, 13.5], [-96, -34, 18.5]] },
  { id: 'riseTop', name: 'Scholars’ Steps', half: 3.8, pts: [
    [-96, -34, 18.5], [-78, -58, 24], [-66, -86, 30], [-74, -112, 36], [-92, -124, 41], [-108, -116, 45], [-114, -104, L.parade],
  ] },
  { id: 'west', name: 'Lime Walk', half: 3.4, pts: [
    [-66, 62, 8.5], [-98, 70, 14], [-132, 58, 20], [-154, 30, 26], [-172, -4, 33], [-186, -36, 40], [-178, -62, 45], [-160, -72, L.parade],
  ] },
  { id: 'exchange', name: 'Exchange Row', half: 4.4, pts: [[-88, -4, 13.5], [-70, -6, 9.5], [-46, -8, L.plaza], [0, -10, L.plaza], [48, -8, 5.6], [54, -20, 3.4], [42, -34, L.quay]] },
  { id: 'quay', name: 'The Great Quay', half: 5.5, pts: [
    [40, -24, 2.2], [30, -62, L.quay], [20, -102, L.quay], [6, -144, L.quay], [-6, -188, L.quay], [-10, -232, L.quay], [-3, -280, L.quay], [18, -325, L.quay], [48, -352, L.quay], [84, -366, L.pier], [98, -352, L.pier],
  ] },
  { id: 'pier', name: 'The Bonded Pier', half: 4.5, pts: [[98, -352, L.pier], [112, -280, L.pier], [136, -190, L.pier], [164, -108, L.pier], [188, -64, L.pier]] },
  { id: 'mole', name: 'The Breakwater', half: 3.4, pts: [
    [188, -64, L.pier], [204, -74, L.mole], ...MOLE_LINE.slice(1).map(([u, v]) => [u, v, L.mole] as P3), [438.4, -440.5, L.light], [446, -440, L.light],
  ] },
  { id: 'north', name: 'Ropewalk Street', half: 3.8, pts: [
    [-88, -4, 13.5], [-74, -30, 14], [-52, -66, 12], [-42, -110, 10], [-46, -156, 10.5], [-52, -204, 11], [-46, -252, 12], [-34, -296, 11], [-12, -334, 7], [18, -350, 3], [48, -352, L.quay],
  ] },
  { id: 'northLow', name: 'Chandlers’ Lane', half: 3, pts: [[-42, -110, 10], [-22, -118, 5], [4, -124, L.quay]] },
  { id: 'northMid', name: 'Capstan Lane', half: 3, pts: [[-52, -204, 11], [-30, -210, 5.5], [-8, -212, L.quay]] },
  { id: 'belvedere', name: 'Fencers’ Walk', half: 2.8, pts: [
    [-186, -36, 40], [-214, -30, 47.7], [-240, -10, 56.4], [-258, 14, 64.5], [-268, 36, 71], [-280, 50, 76], [-283, 57, L.belvedere],
  ] },
  { id: 'castle', name: 'Castle Climb', half: 3.8, pts: [
    [-46, -252, 12], [-78, -276, 18], [-110, -312, 26], [-122, -356, 34], [-108, -400, 42], [-78, -430, 50], [-52, -446, 57], [-32, -458, 62], [-24, -470, L.castle],
  ] },
  { id: 'highWay', name: 'Belfry Way', half: 3.2, pts: [[-110, -312, 26], [-146, -286, 32], [-166, -250, 42], [-150, -216, 52], [-128, -196, 58.5], [-124, -178, L.academy]] },
  { id: 'southStep', name: 'Fountain Street', half: 4.2, pts: [[26, 48, L.plaza], [34, 58, 4], [30, 68, 2.4]] },
  { id: 'tavern', name: 'Wisteria Quay', half: 5, pts: [
    [70, 26, 4.6], [58, 40, 2.6], [40, 54, L.quay], [27, 78, L.quay], [24, 106, L.quay], [30, 132, L.quay], [50, 152, L.quay], [78, 161, L.quay], [106, 159, L.quay], [133, 145, L.quay], [147, 120, L.quay], [151, 90, L.quay], [147, 60, 2.2], [138, 38, 4.2], [131, 30, 5],
  ] },
  { id: 'bridgeHead', name: 'Bridge Street', half: 4.4, pts: [[48, -4, 5.6], [60, 14, 5.2], [76, 28, 5]] },
  { id: 'lowTown', name: 'Candle Lane', half: 3.4, pts: [[-55, 96, 7], [-34, 96, 6], [-12, 98, 4.6], [8, 104, 2.6], [22, 106, L.quay]] },
  { id: 'lowCross', name: 'Baker’s Turn', half: 3, pts: [[-44, 54, 6.4], [-20, 66, 6], [-12, 98, 4.6], [-6, 126, 5], [18, 142, 3], [34, 142, L.quay]] },
  { id: 'spit', name: 'Lookout Lane', half: 3, pts: [[151, 90, L.quay], [166, 104, 4], [172, 134, 7], [166, 168, 11], [150, 200, 17], [124, 226, 27], [88, 244, 39], [44, 256, 54], [4, 250, 68]] },
  { id: 'spitNorth', name: 'Gull Lane', half: 3, pts: [[131, 30, 5], [148, 26, 5], [166, 34, 5], [178, 54, 5], [178, 84, 4.6], [166, 104, 4]] },
];
const streetBoxes = STREETS.map((s) => {
  const pad = s.half + 9;
  return {
    s,
    u0: Math.min(...s.pts.map((p) => p[0])) - pad,
    u1: Math.max(...s.pts.map((p) => p[0])) + pad,
    v0: Math.min(...s.pts.map((p) => p[1])) - pad,
    v1: Math.max(...s.pts.map((p) => p[1])) + pad,
  };
});
/** The nearest street: metres from its edge (negative on it) and its surface height. */
export function streetAt(u: number, v: number) {
  let edge = Infinity,
    y = 0,
    id = '';
  for (const b of streetBoxes) {
    if (u < b.u0 || u > b.u1 || v < b.v0 || v > b.v1) continue;
    const n = nearest(b.s.pts, u, v),
      e = n.d - b.s.half;
    if (e < edge) (edge = e), (y = n.y), (id = b.s.id);
  }
  return { edge, y, id };
}

// ---- terrain -------------------------------------------------------------------------------
/** The city's own country: inside, the ground is authored; it melts into the continent across `FADE`. */
const ZONE = { u: 85, v: -125, hu: 565, hv: 605 },
  FADE = 110;
export const CITY_BOUNDS = {
  x0: PORT_ORIGIN[0] - 290, x1: PORT_ORIGIN[0] + 215, z0: PORT_ORIGIN[1] - 570, z1: PORT_ORIGIN[1] + 300,
};
/** Everything that is Port Aurelle's, water included (centre and radius, world metres). */
export const PORT_CIRCLE = { x: PORT_ORIGIN[0] + 60, z: PORT_ORIGIN[1] - 170, r: 620 };
const zoneWeight = (u: number, v: number) =>
  1 - smooth(0, FADE, rect(u, v, ZONE.u, ZONE.v, ZONE.hu - FADE, ZONE.hv - FADE));
/** How far the city's own ground replaces the continent's (0..1) at a world point. */
export const portWeight = (x: number, z: number) => zoneWeight(x - PORT_ORIGIN[0], z - PORT_ORIGIN[1]);
/** The square that holds every authored metre of the city and its water (world x, z, width, depth). */
export const PORT_SHEET = { x: PORT_ORIGIN[0] + ZONE.u - ZONE.hu, z: PORT_ORIGIN[1] + ZONE.v - ZONE.hv, w: ZONE.hu * 2, h: ZONE.hv * 2 };
export const inPortZone = (x: number, z: number) => {
  const [u, v] = toLocal(x, z);
  return Math.abs(u - ZONE.u) < ZONE.hu + 20 && Math.abs(v - ZONE.v) < ZONE.hv + 20;
};
const wave = (u: number, v: number) =>
  Math.sin(u * 0.043 + v * 0.021) * 0.5 + Math.sin(v * 0.057 - u * 0.018 + 1.7) * 0.32 + Math.sin(u * 0.13 + v * 0.11) * 0.18;
/** Garden terraces: level steps with steep risers between them. */
function terraced(h: number, step: number) {
  const k = Math.floor(h / step),
    t = h / step - k;
  return step * (k + smooth(0.58, 0.98, t));
}
/** Land height before streets and courts are cut into it. */
function hills(u: number, v: number) {
  // The city floor rises from the quays to the Exchange, and gently inland.
  let h = 6 + 20 * smooth(-70, -270, u) * (1 - 0.65 * smooth(-320, -440, u)) + 7 * smooth(-40, -110, u) * smooth(40, -40, v);
  const w = wave(u, v);
  // Academy Heights.
  const a = rect(u, v, ACADEMY_FRAME.at[0], ACADEMY_FRAME.at[1], ACADEMY_FRAME.hu, ACADEMY_FRAME.hv, ACADEMY_FRAME.yaw);
  const p = rect(u, v, PARADE.at[0], PARADE.at[1], PARADE.hu, PARADE.hv, PARADE.yaw);
  h = lerp(h, L.academy, 1 - smooth(1, 92 + w * 14, a));
  h = Math.max(h, lerp(6, L.parade, 1 - smooth(2, 68 + w * 8, p)));
  // The castle's green hill, broken off in a cliff toward the sea.
  const c = rect(u, v, CASTLE_FRAME.at[0], CASTLE_FRAME.at[1], CASTLE_FRAME.hu, CASTLE_FRAME.hv, CASTLE_FRAME.yaw);
  h = Math.max(h, lerp(5, L.castle, 1 - smooth(3, 104 + w * 12, c)));
  const b = rect(u, v, BELVEDERE.at[0], BELVEDERE.at[1], BELVEDERE.hu, BELVEDERE.hv, BELVEDERE.yaw);
  // Its city side falls away sheer, so the terrace looks clean over the roofs.
  const sheer = smooth(4, 12, (u - BELVEDERE.at[0]) * Math.sin(BELVEDERE.yaw) + (v - BELVEDERE.at[1]) * Math.cos(BELVEDERE.yaw));
  h = Math.max(h, lerp(6, L.belvedere - 16 * sheer, 1 - smooth(2, lerp(118, 66, sheer) + w * 10, b)));
  // A saddle joins the two hills, so the skyline never drops to the plain behind.
  h = Math.max(h, 34 * (1 - smooth(20, 120, Math.abs(u + 190 - (v + 330) * 0.35))) * smooth(-120, -230, v) * smooth(-640, -500, v));
  // The approach hill, where the King's Road comes over and the whole harbour opens below.
  const s = rect(u, v, -62, 276, 112, 22, -0.06);
  h = Math.max(h, lerp(5, L.crest, 1 - smooth(4, 104 + w * 10, s)));
  const s2 = rect(u, v, 120, 246, 40, 16, 0.35);
  h = Math.max(h, lerp(4, 25, 1 - smooth(2, 66 + w * 10, s2)));
  return h;
}
/**
 * City ground at a world point: [height, weight over the continent], or null
 * outside the city's country.
 */
export function cityHeight(x: number, z: number): [number, number] | null {
  const u = x - PORT_ORIGIN[0],
    v = z - PORT_ORIGIN[1];
  if (Math.abs(u - ZONE.u) > ZONE.hu || Math.abs(v - ZONE.v) > ZONE.hv) return null;
  const w = zoneWeight(u, v);
  if (w <= 0) return null;
  return [localGround(u, v), w];
}
export function localGround(u: number, v: number) {
  const sh = shoreAt(u, v);
  // Lighthouse rock: a rough dome with a level court for the tower.
  if (sh.rock > -26 && sh.rock >= sh.land && sh.rock > sh.mole - 3) {
    const crag = (wave(u * 5, v * 5) + wave(v * 9, u * 7) * 0.6) * 1.5;
    const dome = lerp(-7, L.light - 0.6 + crag, smooth(-15, 15, sh.rock));
    const court = smooth(16, 11, Math.hypot(u - LIGHTHOUSE_LOCAL[0], v - LIGHTHOUSE_LOCAL[1]));
    const st = streetAt(u, v);
    const h = lerp(dome, L.light, court);
    return st.edge < 3 ? lerp(h, st.y, smooth(3, 0, st.edge)) : h;
  }
  if (sh.mole > -9 && sh.mole >= sh.land && sh.mole > sh.pier)
    // (its root starts level with the pier, under the ramp)
    return lerp(-7, lerp(L.pier - 0.6, L.mole - 0.5, smooth(9, 26, Math.hypot(u - 196, v + 66))), smooth(-1.6, 0.6, sh.mole));
  if (sh.pier > -4 && sh.pier >= sh.land) return lerp(-7, L.pier - (sh.pier < 3 ? 0.7 : 0), smooth(-2.4, 0.4, sh.pier));

  // Seabed: the basin is shallow and clear, the harbour dredged, the open sea deeper.
  const basin = u > 20 && u < 150 && v > 24 && v < 160;
  const bed = basin
    ? -3.1 - 1.1 * smooth(4, 26, -sh.d) - 1.5 * smooth(17, 30, -sh.d) + wave(u * 3, v * 3) * 0.35
    : lerp(-7, -13, smooth(220, 420, u) * smooth(20, 90, -sh.d));
  const nearQuay = Math.min(...QUAYS.map((q) => nearest(q, u, v).d));
  const natural = sh.land < 0 ? nearQuay > -sh.land + 1.5 : nearQuay > sh.land + 1.5;
  if (sh.land <= -26 || (!natural && sh.land < -2.6)) return bed;

  // Above the shore.
  let h = hills(u, v);
  const inTown = smooth(130, 100, v) * smooth(-300, -260, v + 0);
  // Low ground beside the quays.
  const quayRise = smooth(9, 46, nearQuay);
  h = lerp(L.quay, h, quayRise);
  // Gardens and houses stand on terraces up the slopes.
  if (h > 8.5) {
    const crown = Math.max(
      1 - smooth(0, 4, rect(u, v, ACADEMY_FRAME.at[0], ACADEMY_FRAME.at[1], ACADEMY_FRAME.hu, ACADEMY_FRAME.hv, ACADEMY_FRAME.yaw)),
      1 - smooth(0, 4, rect(u, v, CASTLE_FRAME.at[0], CASTLE_FRAME.at[1], CASTLE_FRAME.hu, CASTLE_FRAME.hv, CASTLE_FRAME.yaw)),
    );
    const steps = terraced(h, 5.5) + wave(u * 2, v * 2) * 0.25;
    h = lerp(h, steps, 0.85 * inTown * smooth(8.5, 12, h) * (1 - crown));
    h += (1 - crown) * (1 - inTown) * wave(u * 2.3, v * 2.1) * 1.6 * smooth(10, 26, h);
  }
  // Courts.
  const court = (d: number, level: number, soft: number) => (h = lerp(h, level, 1 - smooth(0, soft, d)));
  court(rect(u, v, PLAZA_RECT.at[0], PLAZA_RECT.at[1], PLAZA_RECT.hu, PLAZA_RECT.hv), L.plaza, 9);
  court(rect(u, v, -26, -36, 50, 16), L.plaza, 7); // the Exchange colonnade stands here
  court(rect(u, v, PARADE.at[0], PARADE.at[1], PARADE.hu, PARADE.hv, PARADE.yaw), L.parade, 5);
  court(rect(u, v, ACADEMY_FRAME.at[0], ACADEMY_FRAME.at[1], ACADEMY_FRAME.hu, ACADEMY_FRAME.hv, ACADEMY_FRAME.yaw), L.academy, 4);
  court(rect(u, v, CASTLE_FRAME.at[0], CASTLE_FRAME.at[1], CASTLE_FRAME.hu, CASTLE_FRAME.hv, CASTLE_FRAME.yaw), L.castle, 5);
  court(rect(u, v, BELVEDERE.at[0], BELVEDERE.at[1], BELVEDERE.hu, BELVEDERE.hv, BELVEDERE.yaw), L.belvedere, 4);
  court(rect(u, v, -55, 101, 20, 7), L.gate, 6); // the gate's footings
  // Streets cut and fill through everything.
  const st = streetAt(u, v);
  if (st.edge < 7) h = lerp(h, st.y, smooth(7, 0.6, st.edge));
  // ...but the bridge's west end keeps a level landing where three of them meet, sloping easily to the quay.
  court(rect(u, v, 70.5, 29.5, 4.5, 4.6), 5, 7);
  // Shorelines: a sheer wall at a quay, tumbled rock elsewhere.
  if (!natural) {
    if (sh.land < 3.2) h = Math.min(h, L.quay - 0.75);
    return lerp(bed, h, smooth(-2.4, 0.2, sh.land));
  }
  const crag = wave(u * 6, v * 5) * 1.3 + wave(v * 11, u * 9) * 0.7;
  const cliff = v < -360 ? 9 : 17; // the castle headland falls straight into the sea
  const k = smooth(-13, cliff, sh.land + crag * 1.6);
  const ground = lerp(bed, Math.max(h, 1.6) + crag * (1 - smooth(6, 22, sh.land)) * smooth(-14, 0, sh.land), k);
  return lerp(5, ground, smooth(0, 3.5, rect(u, v, 69.5, 29.5, 4, 4.6))); // no crags through the bridge landing
}
/** 0..1 paving: streets, squares, courts and the ground between houses. */
export function pavingAt(x: number, z: number) {
  const [u, v] = toLocal(x, z);
  if (u < -345 || u > 480 || v < -520 || v > 300) return 0;
  const sh = shoreAt(u, v);
  if (sh.rock > sh.land && sh.rock > 0) return smooth(15, 12, Math.hypot(u - LIGHTHOUSE_LOCAL[0], v - LIGHTHOUSE_LOCAL[1]));
  if (sh.d < -1) return 0;
  if (sh.pier > 0 || sh.mole > 0) return 1;
  let p = 0;
  const st = streetAt(u, v);
  p = Math.max(p, smooth(1.4, -0.4, st.edge));
  const fill = (d: number) => (p = Math.max(p, smooth(1.5, -0.5, d)));
  fill(rect(u, v, PLAZA_RECT.at[0], PLAZA_RECT.at[1], PLAZA_RECT.hu + 5, PLAZA_RECT.hv + 4));
  fill(rect(u, v, ACADEMY_FRAME.at[0], ACADEMY_FRAME.at[1], ACADEMY_FRAME.hu, ACADEMY_FRAME.hv, ACADEMY_FRAME.yaw));
  fill(rect(u, v, CASTLE_FRAME.at[0], CASTLE_FRAME.at[1], CASTLE_FRAME.hu, CASTLE_FRAME.hv, CASTLE_FRAME.yaw));
  fill(rect(u, v, BELVEDERE.at[0], BELVEDERE.at[1], BELVEDERE.hu, BELVEDERE.hv, BELVEDERE.yaw));
  // Yards behind the low town's houses are flagged; the hills keep their green.
  if (v < 125 && v > -350) p = Math.max(p, 0.9 * smooth(12, 7.5, localGroundLow(u, v)) * smooth(-120, -90, u));
  return p;
}
const localGroundLow = (u: number, v: number) => hills(u, v);
/** The street nearest a spot, for its stones to follow. */
export const streetBeside = (u: number, v: number) => STREETS.find((s) => s.id === streetAt(u, v).id);
/** Metres to the left (+) or right (-) of a street's middle line. */
export function sideOf(s: Street, u: number, v: number) {
  let best = Infinity, side = 0;
  for (let i = 1; i < s.pts.length; i++) {
    const a = s.pts[i - 1], b = s.pts[i], ex = b[0] - a[0], ey = b[1] - a[1], t = Math.max(0, Math.min(1, ((u - a[0]) * ex + (v - a[1]) * ey) / (ex * ex + ey * ey)));
    const dx = u - a[0] - ex * t, dy = v - a[1] - ey * t, d = Math.hypot(dx, dy);
    if (d < best) (best = d), (side = d * (ex * dy - ey * dx < 0 ? 1 : -1));
  }
  return side;
}
/** How far inside the paving a spot lies (negative: outside), and whether that paving is a square's slabs rather than a street's setts. */
export function pavedIn(u: number, v: number) {
  const sh = shoreAt(u, v), slabs = Math.max(
    -rect(u, v, PLAZA_RECT.at[0], PLAZA_RECT.at[1], PLAZA_RECT.hu + 5, PLAZA_RECT.hv + 4),
    -rect(u, v, ACADEMY_FRAME.at[0], ACADEMY_FRAME.at[1], ACADEMY_FRAME.hu, ACADEMY_FRAME.hv, ACADEMY_FRAME.yaw),
    -rect(u, v, CASTLE_FRAME.at[0], CASTLE_FRAME.at[1], CASTLE_FRAME.hu, CASTLE_FRAME.hv, CASTLE_FRAME.yaw),
    -rect(u, v, BELVEDERE.at[0], BELVEDERE.at[1], BELVEDERE.hu, BELVEDERE.hv, BELVEDERE.yaw),
    sh.pier, sh.mole,
  );
  if (sh.rock > sh.land && sh.rock > 0) return { in: 13.5 - Math.hypot(u - LIGHTHOUSE_LOCAL[0], v - LIGHTHOUSE_LOCAL[1]), slabs: true };
  if (sh.d < -1) return { in: -9, slabs: false };
  let street = -Infinity;
  if (streetAt(u, v).edge < 12) for (const b of streetBoxes) if (u > b.u0 && u < b.u1 && v > b.v0 && v < b.v1) street = Math.max(street, b.s.half - nearest(b.s.pts, u, v).d);
  // Yards behind the low town's houses are flagged too.
  const yard = v < 125 && v > -350 && u > -115 ? Math.min((10 - localGroundLow(u, v)) * 0.8, 3) : -9;
  return { in: Math.max(street, slabs, yard), slabs: slabs > street || yard > Math.max(street, slabs) };
}

// ---- places ------------------------------------------------------------------------------------
export const WEST_GATE: P2 = at(-55, 101);
export const MARKET: P2 = at(0, 14);
export const CITADEL: P2 = at(CASTLE_FRAME.at[0], CASTLE_FRAME.at[1]);
export const LIGHTHOUSE: P2 = at(...LIGHTHOUSE_LOCAL);
/** World positions other systems hang things on. Keys are stable: quests and saves use them. */
export const AURELLE = {
  guildHall: at(-46, -36),
  academyGate: at(-114, -104),
  academyRing: at(...inFrame(PARADE, 0, 0)),
  academyWall: at(...inFrame(ACADEMY_FRAME, 40, 30)),
  fishMarket: at(66, 160),
  forge: at(-30, -300),
  berth: at(106, -210),
  stable: at(-34, 82),
  thievesDoor: at(8, 128),
  dormitory: at(...inFrame(ACADEMY_FRAME, 58, 4)),
  saltyAnchor: at(12, 92),
  drownedLantern: at(4, 134),
  bell: at(...inFrame(ACADEMY_FRAME, 26, -2)),
  customs: at(26, -46),
  warehouse: at(149, -179),
  sailLoft: at(-24, -160),
  drydock: at(23.6, -292),
  forgeOffice: at(-36, -276),
  kitchen: at(96, 168),
  lighthouse: LIGHTHOUSE,
  keeperHouse: at(436, -454),
  memorial: at(190, -76),
  room: at(14, 100),
  wreck: at(250, 110),
  oldCustoms: at(20, -66),
  cistern: at(-20, 112),
  quietLanding: at(40, 134),
  garden: at(...inFrame(ACADEMY_FRAME, -30, 28)),
  apprentice: at(-14, -290),
  regatta: at(150, 74),
  arrival: at(-54, 86),
  marketBoard: at(-22, -4),
  tradeBoard: at(24, -88),
  fishAuction: at(80, 160),
  hoist: at(18, -108),
  cadetCourt: at(...inFrame(PARADE, 0, 0)),
  signalRoom: LIGHTHOUSE,
  lens: LIGHTHOUSE,
  waystone: at(-58, 119),
  belvedere: at(...inFrame(BELVEDERE, 0, 2)),
  overlook: at(-2, 256),
  castleGate: at(-24, -470),
  statue: at(-22, -12),
  fountain: at(0, 14),
  // On the pier beside the Iron Kettle's berth, where her passengers board.
  kettle: at(161, -84),
} satisfies Record<string, P2>;

/** Berths: four working places along the pier's sheltered side, then the hire boats' (last). [x, z, yaw] */
const berth = (u: number, v: number, yaw: number): [number, number, number] => [...at(u, v), yaw];
export const PORT_BERTHS: [number, number, number][] = [
  berth(80, -262, 0.2),
  berth(92, -214, 0.26),
  berth(107, -168, 0.28),
  berth(122, -124, 0.32),
  berth(112, 96, 0.1),
];
/** The hired skiff lies here, across the end of the little jetty below Mira's wharf, bow to the harbour mouth. */
export const SKIFF_STEPS: [number, number, number] = berth(120.4, 53.1, -2.967);
/** Berths first, then moorings spaced out in the roads beyond the breakwater. */
export function portOwnedBerth(index: number): [number, number, number] {
  if (index < PORT_BERTHS.length - 1) return PORT_BERTHS[index];
  const extra = index - (PORT_BERTHS.length - 1);
  return [...at(300 + Math.floor(extra / 5) * 50, -60 + (extra % 5) * 50), Math.PI / 2];
}
/** Where you step ashore from a ship in harbour. */
export const PORT_LANDING: P2 = at(112, -214);
/** The middle of the harbour roads: outside the pier head, in open water. */
export const HARBOUR_ROADS: P2 = at(255, 10);
/** Water inside the breakwater, the pier and the basin (world metres): harbour fishing, calm mooring. */
export const inHarbour = (x: number, z: number) => {
  const [u, v] = toLocal(x, z);
  return u > -20 && u < 200 && v > -372 && v < 165;
};
/** Harbour ladders: [dry side, wet side] in world metres. */
export const LADDERS: [P2, P2][] = [
  [at(9, -140), at(18, -139)],
  [at(-7, -232), at(3, -232)],
  [at(28, 100), at(37, 100)],
  [at(147, 92), at(138, 92)],
  [at(131, -150), at(122, -153)],
];
/** Street centre lines in world metres (road painting, maps). */
export const CITY_STREETS: P2[][] = STREETS.map((s) => s.pts.map(([u, v]) => at(u, v)));

export const PORT_DISTRICTS = [
  { id: 'westgate', name: 'Kingsgate', at: at(-52, 86), radius: 46,
    description: 'The King’s Road ends amid coach bells, pack horses and travellers with salt on their cloaks.' },
  { id: 'exchange', name: 'The Grand Exchange', at: MARKET, radius: 62,
    description: 'An open-air exchange of island spices, painted cloth and stories brought home by sea.' },
  { id: 'academy', name: 'Academy Heights', at: at(-160, -120), radius: 95,
    description: 'Gale, Boundary and Cross. Three schools above one sea. The city’s finest blades train here.' },
  { id: 'crown', name: 'Castle Aurelle', at: CITADEL, radius: 90,
    description: 'The old sea castle on its green hill, older than the city it keeps.' },
  { id: 'quays', name: 'The Bonded Pier', at: at(130, -200), radius: 120,
    description: 'The harbour bell counts arrivals. Every crate has a mark, and every mark has an owner.' },
  { id: 'netters', name: 'Netters’ Basin', at: at(86, 96), radius: 78,
    description: 'Fishing families share nets, supper and news of the boats that have not come home.' },
  { id: 'forgewater', name: 'Forgewater', at: at(-22, -250), radius: 90,
    description: 'Hammers, sawn oak and hot copper: here the city builds the things that carry it abroad.' },
  { id: 'lantern', name: 'Lantern Ward', at: at(-8, 104), radius: 46,
    description: 'Rooms above rooms, wisteria over old stone. At dusk the ward earns its name.' },
] as const;
