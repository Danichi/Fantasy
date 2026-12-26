import { AURELLE, BASIN_QUAY, CITY_QUAY, LADDERS, PIER_HALF, PIER_LINE, PORT_BERTHS, PORT_LANDING, SKIFF_STEPS, STREETS, along, localGround, shoreAt, streetAt, toLocal, type P2 } from '../../portCity';
import type { PortYard } from './context';
import { gulls } from './gulls';
import { boat, heap, oar, pot } from './basin-craft';
import { TINT, tone, type V3 } from './mason';
import { MID, NEAR, barrel, basket, bench, lampPost, pick, ropeCoil, seeded, type Rnd } from './parts';
import { builtOver } from './town';
import { cargo, cask, fishBox, gull, handcart, markedCrate, pottedPlant } from './wares';

// Last of all, the day's business: what each quarter leaves standing at its
// kerbs and along its quays. Everything keeps to the edges, clear of doors, of
// the places people are sent to, and of whatever already stands there.

export function buildDressing(y: PortYard) {
  const { m } = y, r = seeded(2207);
  const keep: [number, number, number][] = [
    ...Object.values(AURELLE).map(([x, z]): [number, number, number] => [...toLocal(x, z), 3.4]), ...y.doorsteps.map(([u, v]): [number, number, number] => [u, v, 2.3]),
    ...LADDERS.flat().map(([x, z]): [number, number, number] => [...(Math.abs(x) > 1500 ? toLocal(x, z) : [x, z] as P2), 2.4]), ...y.fishing.map((f): [number, number, number] => [...toLocal(f.pos.x, f.pos.z), 2.4]),
  ];
  // Gangways come ashore where a berth lies nearest its quay.
  const shores = [...along(CITY_QUAY, 2), ...along(BASIN_QUAY, 2), ...[1, -1].flatMap((e) => along(PIER_LINE, 2).map((p) => ({ u: p.u - p.dir[1] * e * PIER_HALF, v: p.v + p.dir[0] * e * PIER_HALF })))];
  for (const [x, z] of [...PORT_BERTHS, [SKIFF_STEPS[0], SKIFF_STEPS[1]] as const, PORT_LANDING]) { const [u, v] = toLocal(x, z), p = shores.reduce((a, b) => ((b.u - u) ** 2 + (b.v - v) ** 2 < (a.u - u) ** 2 + (a.v - v) ** 2 ? b : a)); keep.push([p.u, p.v, 5]); }
  const stands = new Map<string, (typeof m.stands)[number][]>(), cell = (a: number) => Math.floor(a / 12);
  const stand = (s: (typeof m.stands)[number]) => { const q = Math.hypot(s[2], s[3]); if (q > 60) return; for (let i = cell(s[0] - q); i <= cell(s[0] + q); i++) for (let j = cell(s[1] - q); j <= cell(s[1] + q); j++) { const k = i + ',' + j; (stands.get(k) ?? stands.set(k, []).get(k)!).push(s); } };
  m.stands.forEach(stand);
  /** Is there room for something `pad` metres round? */
  const room = (u: number, v: number, pad: number, square = false) => (square || !builtOver(u, v, pad * 0.75)) && !keep.some(([a, b, q]) => (a - u) ** 2 + (b - v) ** 2 < (q + pad) ** 2)
    && !(stands.get(cell(u) + ',' + cell(v)) ?? []).some((s) => { const c = Math.cos(s[4]), t = Math.sin(s[4]), x = u - s[0], z = v - s[1]; return Math.abs(x * c - z * t) < s[2] + pad && Math.abs(x * t + z * c) < s[3] + pad; });
  const claim = (u: number, v: number, pad: number) => { keep.push([u, v, pad]); };
  const ground = (u: number, v: number) => localGround(u, v) + 0.03;

  // ---- kerbs: each street has its trade ------------------------------------------------------
  type Thing = (u: number, v: number, yaw: number) => void;
  const T: Record<string, [number, Thing]> = {
    cargo: [1.5, (u, v, yaw) => cargo(m, u, ground(u, v), v, yaw, 1.6 + r() * 1.4, r)],
    cartSacks: [1.6, (u, v, yaw) => handcart(m, u, ground(u, v), v, yaw + Math.PI / 2 + (r() - 0.5) * 0.3, 'sacks')],
    cartCasks: [1.6, (u, v, yaw) => handcart(m, u, ground(u, v), v, yaw + Math.PI / 2 + (r() - 0.5) * 0.3, 'casks')],
    cartHay: [1.6, (u, v, yaw) => handcart(m, u, ground(u, v), v, yaw + Math.PI / 2, 'hay')],
    cartFish: [1.6, (u, v, yaw) => handcart(m, u, ground(u, v), v, yaw + Math.PI / 2 + (r() - 0.5) * 0.3, 'fish')],
    casks: [1.1, (u, v, yaw) => { const g = ground(u, v); cask(m, u, g, v, yaw); m.at(u, v, 0, yaw, () => { barrel(m, 1, g, 0.1, 0.95); }); }],
    bench: [1.1, (u, v, yaw) => bench(m, u, ground(u, v), v, yaw, 1.8, r() < 0.5)],
    pots: [0.9, (u, v) => { for (let i = 0; i < 3; i++) pottedPlant(m, u + (r() - 0.5) * 1.1, ground(u, v), v + (r() - 0.5) * 0.8, 0.9 + r() * 0.8, r); }],
    crab: [1, (u, v) => crabPots(m, u, ground(u, v), v, r)],
    net: [1.2, (u, v) => { heap(m, u, ground(u, v), v, 0.9, 0.55, pick(r, [0x8a7a56, 0x6d7a68, 0x9a6a42]), r, true); for (let i = 0; i < 5; i++) m.small(NEAR, () => m.sphere('plain', 0.09, u + (r() - 0.5) * 1.5, ground(u, v) + 0.09, v + (r() - 0.5) * 1.5, 0xb9713a, 7)); }],
    fish: [1, (u, v, yaw) => { const g = ground(u, v); m.at(u, v, g, yaw, () => { fishBox(m, 0, 0, 0, 0.1); fishBox(m, 0.05, 0.22, 0.02, -0.12); if (r() < 0.6) fishBox(m, 1.05, 0, 0.1, 0.2); }); }],
    rope: [0.8, (u, v) => { ropeCoil(m, u, ground(u, v), v, 1 + r() * 0.4); if (r() < 0.5) ropeCoil(m, u + 0.9, ground(u, v), v + 0.3, 0.8); }],
    iron: [1.2, (u, v, yaw) => m.at(u, v, ground(u, v), yaw, () => ironwork(m, r))],
    timber: [1.6, (u, v, yaw) => m.at(u, v, ground(u, v), yaw, () => { m.small(MID, () => { for (let k = 0; k < 3; k++) for (let i = 0; i < 5 - k; i++) m.beam('timber', [-1.7 + r() * 0.3, 0.14 + k * 0.24, (i - (4 - k) / 2) * 0.27], [1.5 + r() * 0.4, 0.14 + k * 0.24, (i - (4 - k) / 2) * 0.27], 0.23, 0.22, tone(TINT.oak, 0.8 + r() * 0.35)); }); m.solid(3.2, 0.9, 1.3, 0, 0, 0); })],
    baskets: [0.9, (u, v, yaw) => m.at(u, v, ground(u, v), yaw, () => { basket(m, -0.45, 0, 0, 1, pick(r, [0xe8862a, 0x9db33a, 0xc23a26])); basket(m, 0.42, 0, 0.1, 1.05, pick(r, [undefined, 0xc48a45])); if (r() < 0.5) markedCrate(m, 0, 0, -0.55, 0.6, 0.2, 4); })],
    lamp: [0.6, (u, v) => { lampPost(m, u, ground(u, v), v); m.solid(0.4, 3, 0.4, u, ground(u, v), v); }],
  };
  const TRADE: Record<string, [string, number][]> = {
    gate: [['cartHay', 3], ['cargo', 2], ['bench', 2], ['pots', 2], ['baskets', 2], ['cartCasks', 2]],
    exchange: [['baskets', 3], ['pots', 3], ['cartSacks', 2], ['bench', 2], ['cargo', 2]],
    southStep: [['pots', 3], ['baskets', 2], ['bench', 1]], bridgeHead: [['fish', 2], ['rope', 1], ['cartFish', 1], ['baskets', 1]],
    rise: [['pots', 3], ['bench', 2], ['cartSacks', 1]], riseTop: [['pots', 3], ['bench', 2]], west: [['pots', 3], ['bench', 2], ['cartHay', 1]],
    quay: [['cargo', 5], ['casks', 3], ['cartCasks', 2], ['rope', 3], ['cartSacks', 2], ['timber', 1]], pier: [['cargo', 5], ['casks', 3], ['rope', 2], ['cartCasks', 2]],
    north: [['iron', 3], ['timber', 3], ['rope', 3], ['cargo', 2], ['casks', 2]], northLow: [['rope', 3], ['casks', 2], ['cargo', 2]], northMid: [['rope', 2], ['cargo', 2], ['timber', 1]],
    tavern: [['crab', 4], ['net', 4], ['fish', 4], ['cartFish', 2], ['casks', 2], ['rope', 2]], lowTown: [['casks', 2], ['pots', 3], ['baskets', 1], ['bench', 1]], lowCross: [['pots', 3], ['casks', 1], ['cartSacks', 1]],
    spit: [['crab', 2], ['pots', 2], ['net', 2]], spitNorth: [['net', 3], ['crab', 3], ['fish', 1]], castle: [['bench', 1], ['cartHay', 1]], highWay: [['bench', 1], ['pots', 1]], belvedere: [['bench', 1]],
  };
  const GAP: Record<string, number> = { quay: 3.4, pier: 4, tavern: 3, exchange: 4, gate: 3.6, north: 5, lowTown: 4, lowCross: 4.4, northLow: 4, northMid: 4, spitNorth: 4, southStep: 4, bridgeHead: 4, rise: 6, riseTop: 7, west: 7 };
  for (const [id, list] of Object.entries(TRADE)) {
    const st = STREETS.find((s) => s.id === id)!, total = list.reduce((a, [, w]) => a + w, 0), gap = GAP[id] ?? 14;
    for (const side of [1, -1] as const) for (const p of along(st.pts, gap, gap * (side > 0 ? 0.35 : 0.8))) {
      let k = r() * total; const [name] = list.find(([, w]) => (k -= w) < 0)!, [pad, make] = T[name], out = st.half - 0.35 + r() * 0.5 - pad * 0.45, u = p.u - p.dir[1] * side * out, v = p.v + p.dir[0] * side * out;
      if (!room(u, v, pad) || shoreAt(u, v).d < pad + 0.7) continue;
      // (never in the mouth of another street)
      if (STREETS.some((q) => q !== st && q.pts.some((e) => Math.hypot(e[0] - u, e[1] - v) < q.half + 2.4)) || streetAt(u, v).id !== id) continue;
      const slope = Math.abs(localGround(u + p.dir[0], v + p.dir[1]) - localGround(u - p.dir[0], v - p.dir[1])) / 2;
      if (slope > 0.16 && !['pots', 'baskets', 'bench'].includes(name)) continue;
      make(u, v, Math.atan2(p.dir[1] * side, -p.dir[0] * side) + Math.PI);
      claim(u, v, pad);
    }
  }
  // ---- the Exchange square -------------------------------------------------------------------
  const SQUARE = ['cartSacks', 'baskets', 'cargo', 'baskets', 'pots', 'cartHay', 'casks', 'baskets', 'cartCasks', 'bench'];
  for (let i = 0, n = 0; i < 240 && n < 38; i++) {
    const u = -44 + r() * 92, v = -16 + r() * 44, [pad, make] = T[SQUARE[n % SQUARE.length]];
    // (the ways across it stay open: fountain to gate, to the stair, to the guild)
    if (Math.abs(v - 9) < 2.2 || Math.abs(u + 28) < 1.8 || Math.abs(u - 36) < 2.6 || Math.hypot(u - 3, v - 4) < 9 || localGround(u, v) < 5.5 || !room(u, v, pad + 0.5, true)) continue;
    make(u, v, Math.floor(r() * 4) * 1.57 + (r() - 0.5) * 0.5); claim(u, v, pad + 1.2); n++;
  }
  for (let i = 0; i < 26; i++) { const u = -12 + r() * 30, v = 5 + r() * 9; if (room(u, v, 0.3, true) && localGround(u, v) > 5.5) dove(m, u, ground(u, v), v, r() * 6.3); }
  // ---- the water's edge --------------------------------------------------------------------
  const edge = (line: readonly P2[], gap: number, list: string[], inward: number) => {
    for (const p of along(line, gap, gap * 0.5)) for (const s of [1, -1]) {
      const name = pick(r, list), [pad, make] = T[name], u = p.u - p.dir[1] * s * inward, v = p.v + p.dir[0] * s * inward;
      if (shoreAt(u, v).d < inward - 0.5 || shoreAt(u, v).d > inward + 0.8 || !room(u, v, pad)) continue;
      make(u, v, Math.atan2(-p.dir[1], p.dir[0])); claim(u, v, pad);
      for (let i = 0; i < 2; i++) if (r() < 0.4) { const a = u + (r() - 0.5) * 5, b = v + (r() - 0.5) * 5; if (shoreAt(a, b).d > 0.4 && room(a, b, 0.2)) gull(m, a, ground(a, b), b, r() * 6.3); }
    }
  };
  edge(CITY_QUAY, 5, ['cargo', 'rope', 'casks', 'cargo', 'net', 'timber'], 2.6);
  edge(BASIN_QUAY, 4, ['crab', 'net', 'fish', 'rope', 'crab', 'net'], 2);
  for (const p of along(PIER_LINE, 9, 6)) for (const s of [1, -1]) {
    const [pad, make] = T[pick(r, ['cargo', 'casks', 'cargo', 'rope', 'timber', 'cartCasks'])], u = p.u - p.dir[1] * s * 17.6, v = p.v + p.dir[0] * s * 17.6;
    if (shoreAt(u, v).d > 2 && room(u, v, pad)) { make(u, v, Math.atan2(-p.dir[1], p.dir[0])); claim(u, v, pad); }
  }
  gulls(y);
  // A skiff hauled out to be tarred, by the basin's south side.
  for (const [u, v, yaw] of [[111, 156.6, 0.4], [57, 155.8, -0.3]] as const) if (room(u, v, 2)) {
    m.at(u, v, ground(u, v) + 0.5, yaw, () => { boat(m, 4.4); oar(m, [-1.3, -0.45, -1.9], [-1.1, 0.35, 1.2]); }); for (const s of [-1, 1]) m.box('timber', 1.6, 0.5, 0.2, u + Math.sin(yaw) * s, ground(u, v), v + Math.cos(yaw) * s, { tint: TINT.dark });
    m.solid(1.8, 1.4, 4.4, u, ground(u, v), v, yaw); claim(u, v, 2.4);
  }
}
/** A pigeon about its business. */
function dove(m: PortYard['m'], u: number, y: number, v: number, yaw: number) {
  m.small(NEAR * 0.6, () => m.at(u, v, y, yaw, () => { m.sphere('plain', 0.075, 0, 0.14, 0, 0x7d8794, 6, 0.9); m.beam('plain', [0, 0.15, -0.04], [0, 0.12, -0.2], 0.07, 0.025, 0x5d6674); m.sphere('plain', 0.042, 0, 0.235, 0.07, 0x55706a, 6); }));
}
/** Crab pots stacked the way they come off the boat, their lines coiled beside them. */
function crabPots(m: PortYard['m'], u: number, y: number, v: number, r: Rnd) {
  m.small(NEAR, () => { for (const [a, b, h] of [[-0.42, 0, 0], [0.42, 0.05, 0], [0, -0.1, 0.52]] as V3[]) if (h === 0 || r() < 0.7) pot(m, u + a, y + h, v + b, 0.4, 0.5, false); ropeCoil(m, u + 0.2, y, v + 0.75, 0.6); });
}
/** What the forges turn out: an anchor on its side, a heap of chain, rings. */
function ironwork(m: PortYard['m'], r: Rnd) {
  m.small(MID, () => {
    const rust = 0x6a4a38; m.beam('metal', [-0.9, 0.16, 0], [0.9, 0.2, 0.05], 0.15, 0.15, rust, 8); m.beam('timber', [0.72, 0.16, -0.75], [0.72, 0.24, 0.75], 0.2, 0.18, TINT.dark);
    let q: V3 = [-0.55, 0.12, -0.85]; for (let i = 1; i <= 8; i++) { const a = (i / 8) * Math.PI, n: V3 = [-0.55 - Math.sin(a) * 0.45, 0.12, -0.85 + (i / 8) * 1.7]; m.beam('metal', q, n, 0.14, 0.12, rust, 6); q = n; } for (const s of [-1, 1]) m.beam('metal', [-0.55, 0.14, s * 0.92], [-0.2, 0.16, s * 0.78], 0.26, 0.07, rust);
    for (let i = 0; i < 26; i++) { const a = i * 2.4, d = Math.sqrt(i / 26) * 0.55, x = 0.2 + Math.cos(a) * d, z = 1.15 + Math.sin(a) * d, h = 0.05 + 0.3 * (1 - d / 0.6), t = r() * 6.3; m.beam('metal', [x - Math.cos(t) * 0.09, h, z - Math.sin(t) * 0.09], [x + Math.cos(t) * 0.09, h + 0.03, z + Math.sin(t) * 0.09], 0.1, 0.04, tone(rust, 0.7 + r() * 0.6), 5); }
  });
  m.solid(2, 0.4, 2, 0, 0, 0.1);
}
