import * as T from 'three';
const V = T.Vector3,
  pi = Math.PI,
  H = pi / 2,
  { sin, cos, abs, sqrt, min, max, pow, exp, hypot } = Math;
export function createLayout() {
  let seed = 711;
  function r(a = 0, b = 1) {
    return a + (b - a) * ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
  }
  const pick = (a) => a[Math.floor(r(0, a.length))],
    sat = (x) => min(1, max(0, x)),
    lerp = (a, b, t) => a + (b - a) * t,
    sm = (a, b, x) => {
      let t = sat((x - a) / (b - a));
      return t * t * (3 - 2 * t);
    };
  function hash(x, y) {
    let v = Math.imul(x, 374761393) + Math.imul(y, 668265263);
    v = Math.imul(v ^ (v >>> 13), 1274126177);
    return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
  }
  function noise(x, y) {
    let a = Math.floor(x),
      b = Math.floor(y),
      u = sm(0, 1, x - a),
      v = sm(0, 1, y - b);
    return lerp(lerp(hash(a, b), hash(a + 1, b), u), lerp(hash(a, b + 1), hash(a + 1, b + 1), u), v);
  }
  const hill = (x, z, c, d, w, l) => exp(-(((x - c) / w) ** 2 + ((z - d) / l) ** 2));
  function river(z) {
    return 64 + 9 * sin((z - 12) * 0.042) + 16 * sin((z - 12) * 0.018) + 27 * sin((z - 12) * 0.013) ** 3;
  }
  function width(z) {
    return 10.8 + 1.5 * cos(z * 0.067);
  }
  function rawHeight(x, z) {
    let a = abs(x - river(z)) - width(z),
      dist = hypot(x, z),
      wild = sm(51, 130, dist),
      outer = sm(140, 490, dist);
    let base = 4 + (0.57 * sin(x * 0.09) + 0.61 * sin(z * 0.088) + 1.6 * noise(x * 0.039, z * 0.039) - 0.79) * sm(17, 67, dist);
    base +=
      34 * sm(36, 166, z) * (1 - sm(37, 122, abs(x))) + 10 * hill(x, z, -57, -51, 33, 32) + 12 * hill(x, z, 108, -41, 34, 46);
    base += wild * (sin(0.055 * x + z * 0.024) * 2.2 + noise(x * 0.026, z * 0.029) * 4.8 + noise(x * 0.09, z * 0.1) * 0.84);
    base += outer * (4 + 43 * noise(x * 0.0046, z * 0.0054) + 11 * noise(x * 0.011, z * 0.013) + 7 * noise(x * 0.044, z * 0.043));
    base += 14 * hill(x, z, 206, -326, 74, 60);
    if (abs(z - 12) < 8.5 && abs(x - 64) < 33 && abs(x - 64) > 14) {
      let blend = sm(8.5, 2.85, abs(z - 12)) * sm(33, 15, abs(x - 64));
      return lerp(lerp(-2 + sm(-4, 1, a) * 2.71, base, sm(-0.2, 15 + outer * 55, a)), 3.38, blend);
    }
    return lerp(-2 + sm(-4, 1, a) * 2.71, base, sm(-0.2, 15 + outer * 55, a));
  }
  const paths = [];
  function path(w, ...pts) {
    let curve = new T.CatmullRomCurve3(pts.map(([x, z]) => new V(x, 0, z)));
    let list = curve.getPoints(Math.ceil(curve.getLength() / 3.4));
    for (let i = 1; i < list.length; i++) {
      let a = list[i - 1],
        b = list[i],
        dx = b.x - a.x,
        dz = b.z - a.z;
      paths.push([a.x, a.z, dx, dz, 1 / (dx * dx + dz * dz), w]);
    }
    return curve;
  }
  path(
    2.18,
    [0, 176],
    [2.1, 154],
    [2.21, 145],
    [1.87, 141],
    [1.11, 137],
    [-2.65, 126],
    [1, 107],
    [6, 90],
    [13, 71],
    [11, 53],
    [3, 34],
    [6, 18],
    [4, 1],
    [5, -21],
    [-2, -42],
    [1, -80],
    [7, -135],
  );
  path(
    2.65,
    [-135, -1],
    [-84, -2],
    [-60, 6],
    [-38, 12],
    [-16, 6],
    [0, 7],
    [19, 8],
    [36, 10],
    [53, 12],
    [75, 12],
    [97, 12],
    [117, 21],
    [160, 53],
  );
  path(1.85, [-66, 8], [-53, -10], [-42, -30], [-50, -51], [-82, -68]);
  path(1.7, [-41, 12], [-28, 26], [-10, 34], [3, 34], [24, 32], [40, 32], [54, 41]);
  path(1.95, [-42, -28], [-23, -22], [5, -21], [25, -21], [35, -4], [36, 10], [40, 32]);
  path(1.55, [-20, -22], [-20, -46], [-6, -59], [9, -58], [21, -47], [25, -21]);
  path(1.7, [88, 12], [92, -4], [86, -23], [103, -32], [117, -54], [128, -88]);
  path(1.5, [-14, 34], [-33, 45], [-50, 62], [-81, 78]);
  function road(x, z) {
    let paths = bucket(streetGrid, x, z);
    let v = 10;
    for (let i = 0; i < paths.length; i++) {
      let p = paths[i],
        a = x - p[0],
        b = z - p[1];

      let t = sat((a * p[2] + b * p[3]) * p[4]);
      v = min(v, sqrt((a - t * p[2]) ** 2 + (b - t * p[3]) ** 2) - p[5]);
    }
    return v;
  }
  // Parcel boundaries, road access and grade transitions
  path(2.1, [-158, -48], [-123, -40], [-99, -31], [-78, -20], [-52, -21], [-37, -26], [-14, -24]);
  path(1.65, [-132, -1], [-118, -28], [-115, -55], [-96, -87], [-67, -96], [-28, -102], [5, -104]);
  path(1.92, [-132, -1], [-110, 21], [-79, 30], [-60, 26], [-37, 26]);
  path(1.65, [-150, 49], [-120, 40], [-86, 51], [-51, 56], [-30, 48]);
  path(1.65, [-101, 42], [-86, 11], [-90, -21], [-83, -60], [-64, -74], [-31, -74], [0, -80]);
  path(1.6, [-126, 72], [-99, 70], [-67, 64], [-37, 53]);
  path(1.57, [-48, -52], [-41, -67], [-43, -96], [-36, -134]);
  path(1.47, [21, -47], [26, -72], [5, -104]);
  path(1.86, [105, -34], [127, -21], [142, 5], [131, 27], [161, 49]);
  path(1.62, [90, 12], [117, 1], [131, -18]);
  const lots = [],
    pads = new Map(),
    streetGrid = new Map();
  const districts = [
    'Guild Green',
    'Merchant Row',
    'Crafts Quarter',
    'Abbey Heights',
    'Old Quarter',
    'Riverside',
    'West Fold',
    'Mill Road',
    'Southfields',
    'Orchard Rise',
  ];
  function district(x, z) {
    if (x > 75) return 7;
    if (x > 29) return 5;
    if (z > 69) return x < 0 ? 9 : 8;
    if (x < -103 || (z > 41 && x < -60)) return 6;
    if (z < -61 || (x < -43 && z < -26)) return 3;
    if (z < -22) return 4;
    if (x < -39) return 2;
    return z > 20 || x > 20 ? 1 : 0;
  }
  const oakX = 5,
    oakZ = 1,
    springX = 96,
    springZ = 4;
  function court(x, z) {
    return hypot(x - springX, z - springZ);
  }
  // Keep the original parcel reserve separate from the new paved footprint.
  function green(x, z) {
    return ((abs(x - oakX) / 29) ** 5 + (abs(z - oakZ) / 23.5) ** 5) ** 0.2;
  }
  function sq(x, z) {
    return (pow(abs((x - 5) / 27), 5) + pow(abs((z - 1) / 22), 5)) ** 0.2;
  }
  function bucket(map, x, z) {
    return map.get(Math.floor(x / 12) * 10000 + Math.floor(z / 12)) || [];
  }
  function assign(map, x, z, rad, it) {
    for (let i = Math.floor((x - rad) / 12); i <= Math.floor((x + rad) / 12); i++)
      for (let j = Math.floor((z - rad) / 12); j <= Math.floor((z + rad) / 12); j++) {
        let id = i * 10000 + j;
        if (!map.has(id)) map.set(id, []);
        map.get(id).push(it);
      }
  }
  for (let p of paths) assign(streetGrid, p[0], p[1], 13, p);
  // Leave a level parvis at the abbey and ease its edges into the hill.
  const abbeyY = rawHeight(-56, -52);
  const terrace = rawHeight(springX, springZ);
  // Where a building stands on a slope, or a neighbour's terrace runs under it, the ground is
  // dug back to its own level, so no hill comes up through a floor.
  const dug = new Map();
  /** The building nearest this spot, how far off its walls are (less than nothing: inside), and where that is on its own plan. */
  function wallsAt(x, z) {
    let e = 9,
      q = null,
      u = 0,
      v = 0;
    for (let o of bucket(dug, x, z)) {
      let U = (x - o.x) * cos(o.a) - (z - o.z) * sin(o.a),
        V = (x - o.x) * sin(o.a) + (z - o.z) * cos(o.a),
        E = max(abs(U) - o.w / 2, abs(V) - o.d / 2);
      if (E < e) (e = E), (q = o), (u = U), (v = V);
    }
    return { e, q, u, v };
  }
  function height(x, z) {
    let base = lay(x, z);
    let { e: near, q: own } = wallsAt(x, z);
    // (a plot answers for its own ground only: next door may stand higher)
    if (own) base = min(base, own.y + max(0, near - own.flat) * 1.7);
    return base;
  }
  function lay(x, z) {
    let base = rawHeight(x, z);
    if (abs(x + 56) < 27 && abs(z + 52) < 32) {
      let u = abs((x + 56) * cos(0.11) - (z + 52) * sin(0.11)),
        v = abs((x + 56) * sin(0.11) + (z + 52) * cos(0.11));
      base = lerp(base, abbeyY - 0.11, sm(10, 0, max(u - 10.55, v - 15.33)));
    }
    base = lerp(base, 4 + 0.024 * sin(0.86 * x) * cos(0.46 * z), sm(1.38, 1, sq(x, z)));
    for (let lot of bucket(pads, x, z)) {
      let { x: X, z: Z, w, d, a, y } = lot,
        u = abs((x - X) * cos(a) - (z - Z) * sin(a)) - w / 2,
        v = abs((x - X) * sin(a) + (z - Z) * cos(a)) - d / 2;
      base = lerp(base, y, sm(4.6, 0.69, max(u, v)));
    }
    return lerp(base, terrace, sm(8.1, 4.81, court(x, z)));
  }
  const owners =
    'Wren Moss Fenn Reed Alden Rook Linden Brook Harth Penn Vale Weller Crane Sparrow March Rowe Lark Finch Barrow Bell Tallow Briar Fisher Ward Alder Fenwick Flint Merrin Hill Ash Valehart Field Piper Wood Morton Woodruff Bramble Green Forge Wick Elm Hart Thorne Yarrow'.split(
      ' ',
    );
  const work = [
    'Bakery',
    'Mercer',
    'Carpenter',
    'Farmstead',
    'Inn',
    'Pottery',
    'Cobbler',
    'Dyer',
    'Herbalist',
    'Cooper',
    'Chandler',
    'Weaver',
    'Cider press',
    'Bookbinder',
    'Net maker',
    'Dairy',
    'Stable',
    'Mason',
    'Tanner',
    'Glassworks',
  ];
  function parcel(x, z, w, d, a, type, owner, floors, roof) {
    const id = lots.length,
      dis = district(x, z),
      y = rawHeight(x, z),
      name = owner || owners[id % owners.length] + ' ' + ['House', 'Lodge', 'Cottage', 'End'][Math.floor(id / owners.length) % 4];
    const lot = {
      x,
      z,
      w,
      d,
      a,
      y,
      id,
      dis,
      type: type ?? id % 20,
      name,
      floors: floors || (id % 4 ? 2 : 1),
      roof: roof || pick(['slate', 'tile', 'tile', 'tile', 'straw']),
      color: pick(['814938', '506959', '2f535e', '874127', '665137', '6f3d3b']),
      age: Math.floor(r(9, 167)),
    };
    lots.push(lot);
    assign(pads, x, z, 14, lot);
  }
  parcel(12, 29, 10.7, 8.8, pi + 0.07, 0, 'The Wheatsheaf', 2, 'tile');
  parcel(35, -3, 9.6, 9, -H + 0.07, 1, 'Sable & Spindle', 2, 'slate');
  parcel(-37, 21, 10.7, 8.7, pi - 0.12, 2, 'Wren Joinery', 1, 'straw');
  parcel(-15, 51, 9, 7.7, 0.19, 3, 'Briar Croft', 1, 'straw');
  parcel(21, -28, 13.7, 10, -0.16, 4, 'The Blue Hart', 2, 'tile');
  parcel(-5, -30, 9.2, 8.1, 0.13, 13, 'The Gilt Leaf', 2, 'tile');
  parcel(25, 31, 9, 8, -pi + 0.23, 8, 'Yarrow House', 2, 'straw');
  parcel(-26, 22, 8, 7, pi + 0.14, 5, 'Red Clay Yard', 2, 'tile');
  parcel(-34, -21, 9, 7, 0.31, 6, 'The Last & Awl', 2, 'slate');
  parcel(-2, 43, 8.4, 7, H - 0.1, 12, 'Orchard Cider', 1, 'tile');
  parcel(37, 23, 8.6, 7.1, -2.71, 14, 'River House', 2, 'tile');
  parcel(-17, -33, 8, 8, 0.13, 10, 'Beeswax Row', 2, 'slate');
  for (let attempt = 0; attempt < 82000 && lots.length < 108; attempt++) {
    let [X, Z, dx, dz, inv, W] = pick(paths),
      side = r() < 0.5 ? -1 : 1,
      t = r(),
      w = r(6.46, 10.4),
      d = r(5.89, 8.2),
      dist = W + d * 0.5 + r(1.95, 4.9);
    let x = X + dx * t + dz * sqrt(inv) * side * dist,
      z = Z + dz * t - dx * sqrt(inv) * side * dist;
    let a = Math.atan2(-dz * side, dx * side) + r(-0.12, 0.12);
    if (
      abs(x) > 145 ||
      z < -117 ||
      z > 75 ||
      sq(x, z) < 1.32 ||
      road(x, z) < Math.hypot(w, d) * 0.49 ||
      abs(x - river(z)) < width(z) + 14 ||
      (x > -30 && z > 52 && x < 70) ||
      (x > 86 && z > 23) ||
      hypot(x - 106, z + 43) < 18 ||
      (abs(x + 24) < 19 && abs(z + 3) < 16) ||
      (abs(x + 58) < 24 && abs(z + 52) < 26) ||
      (x > 30 && x < 68 && z < 38 && z > -22)
    )
      continue;
    if (lots.some((b) => hypot(b.x - x, b.z - z) < 0.57 * (hypot(b.w, b.d) + hypot(w, d)) + 1.02)) continue;
    let type = pick(
      x > 75
        ? [3, 15, 16, 12]
        : z > 40
          ? [3, 3, 15, 12, 16]
          : z < -60
            ? [17, 13, 8, 10, 11]
            : [5, 6, 7, 8, 9, 10, 11, 14, 18, 19, 0, 2],
    );
    parcel(x, z, w, d, a, type, null, z > 42 || x > 89 ? 1 : 0, z > 45 ? 'straw' : null);
  }
  for (let lot of lots) {
    let best = 1e5,
      end;
    for (let p of paths) {
      let [x, z] = p,
        d = hypot(lot.x - x, lot.z - z);
      if (d < best) {
        end = [x, z];
        best = d;
      }
    }
    let d = lot.d / 2 + 0.33,
      px = lot.x + sin(lot.a) * d,
      pz = lot.z + cos(lot.a) * d;
    lot.px = px;
    lot.pz = pz;
    if (best < 21) {
      let u = px + sin(lot.a) * 2,
        v = pz + cos(lot.a) * 2;
      for (let p of [
        [px, pz, u - px, v - pz, 0.25, 0.89],
        [u, v, end[0] - u, end[1] - v, 1 / max(0.01, (u - end[0]) ** 2 + (v - end[1]) ** 2), 0.89],
      ])
        assign(streetGrid, p[0], p[1], 24, p);
    }
  }
  // Link the porch to the existing route without reseeding the parcel layout.
  const abbeyStart = paths.length;
  path(1.56, [-54.5, -38.3], [-53.1, -34.4], [-48, -31], [-42, -30]);
  for (let p of paths.slice(abbeyStart)) assign(streetGrid, p[0], p[1], 13, p);
  function field(x, z) {
    return (
      (x > 4.7 + 0.152 * (145 - z) && z > 76 && z < 149 && x < 62) ||
      (x < -25 && x > -68 && z > 72 && z < 118) ||
      (x > 93 && z > 24 && z < 80)
    );
  }

  for (let q of [...lots.map((l) => ({ x: l.x, z: l.z, a: l.a, w: l.w, d: l.d, flat: 1.45 })), { x: -24, z: -3, a: -0.14, w: 23, d: 13, flat: 1.7 }, { x: 106, z: -43, a: 0, w: 9, d: 9, flat: 1.45 }, { x: -56, z: -52, a: 0.11, w: 18, d: 26, flat: 1.45 }]) {
    q.y = lay(q.x, q.z);
    assign(dug, q.x, q.z, hypot(q.w, q.d) / 2 + 6, q);
  }
  return {
    r,
    pick,
    sat,
    lerp,
    sm,
    hash,
    noise,
    river,
    width,
    road,
    lots,
    pads,
    oakX,
    oakZ,
    springX,
    springZ,
    court,
    green,
    sq,
    bucket,
    assign,
    terrace,
    height,
    wallsAt,
    field,
    reset(v) {
      seed = v;
    },
    /** Build something without moving the dice on for whatever comes after it. */
    aside(fn) {
      const was = seed;
      fn();
      seed = was;
    },
    roads: paths,
  };
}
const plan = createLayout();
export const valleyHeight = plan.height,
  valleyRiver = plan.river,
  valleyRoad = plan.road,
  indoors = (x, z) => plan.wallsAt(x, z).e < 0.2;
// Keep the established parcels but draw the walking route around the planting bed.
export const valleyRoutes = plan.roads.map(([x, z, u, v]) => {
  const detour = (X, Z) => [X + (13 - X) * plan.sm(12, 6, Math.abs(Z - 1)) * plan.sm(4, 2, Math.abs(X - 5)), Z];
  return [detour(x, z), detour(x + u, z + v)];
});
export function valleyStone(x, z) {
  if (Math.abs(z - 12) < 2.9 && Math.abs(x - 64) < 15.55) return 1;
  return Math.max(plan.sm(1.03, 0.97, plan.green(x, z)), plan.sm(6.2, 5.5, plan.court(x, z)));
}
export function inValley(x, z) {
  return x >= -174 && x <= 178 && z >= -145 && z <= 184;
}
export function blendHeight(x, z, otherwise) {
  const edge = Math.max(-174 - x, x - 178, -145 - z, z - 184);
  if (edge >= 68) return otherwise(x, z);
  if (edge <= 0) return valleyHeight(x, z);
  // The village ground climbs away to the south. The Meadow Lane leaves it for
  // the open hillside sooner, so it can descend evenly from the terrace.
  const lane = z > 184 ? 1 - plan.sm(9, 52, Math.abs(x + 11)) : 0;
  return plan.lerp(valleyHeight(x, z), otherwise(x, z), plan.sm(0, 68 - 50 * lane, edge));
}
