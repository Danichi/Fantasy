import * as THREE from 'three';
import type { HullId } from '../world/sea/shipTypes';

// The drawings of the decked ships (docs/design/sailing.md §7): lines, decks,
// stairs, masts and where everyone works. The model is built from them, the
// deck you walk on is made from them, and the crew find their way by them.
//
// Frame: +z ahead, +x to port, y = 0 the waterline.

export type P3 = [number, number, number];
export interface Deck { y: number; z0: number; z1: number }
export interface Stair { x: number; w: number; /** foot and head */ z0: number; y0: number; z1: number; y1: number }
export interface Block { x: number; y: number; z: number; w: number; h: number; d: number; kind: 'hatch' | 'cabin' | 'well' | 'chest' }
export interface SailPlan {
  kind: 'square' | 'gaff' | 'jib';
  /** when it's set, first to last */
  order: number;
  /** square: yard height, width at the yard and at the foot, drop */
  y: number; w: number; foot: number; drop: number;
}
export interface Mast { z: number; deck: number; top: number; r: number; /** where the shrouds meet it, and a platform there */ hounds: number; platform: boolean; sails: SailPlan[] }
export interface ShipPlan {
  id: HullId; L: number; B: number; draught: number;
  /** gunwale at the stern, the waist and the bow */
  sheer: P3; tumble: number; stern: number; strakes: number;
  /** the waist first */
  decks: Deck[];
  stairs: Stair[]; blocks: Block[]; masts: Mast[];
  sprit: { from: P3; to: P3 };
  wheel: P3; wheelR: number; capstan: P3 | null; pump: P3; door: P3 | null;
  /** the entry in the bulwark, both sides, where the gangplank goes */
  gate: number;
  /** pins the sail ropes are made fast to: you or the crew haul here */
  pins: P3[];
  /** guns a side at most, and the span they stand along */
  guns: { y: number; z0: number; z1: number; swivel: boolean };
  gilded: boolean;
}

const mast = (z: number, deck: number, top: number, r: number, hounds: number, platform: boolean, sails: SailPlan[]): Mast => ({ z, deck, top, r, hounds, platform, sails });
const square = (order: number, y: number, w: number, foot: number, drop: number): SailPlan => ({ kind: 'square', order, y, w, foot, drop });
const gaff = (order: number, y: number, boom: number, head: number, drop: number): SailPlan => ({ kind: 'gaff', order, y, w: boom, foot: head, drop });
const jib = (order: number, y: number, tack: number, clew: number, foot: number): SailPlan => ({ kind: 'jib', order, y, w: tack, foot: clew, drop: foot });

export const PLANS: Record<'sloop' | 'cutter' | 'brigantine' | 'galleon', ShipPlan> = {
  sloop: {
    id: 'sloop', L: 9, B: 3.1, draught: 0.95, sheer: [1.4, 1.12, 1.85], tumble: 0.02, stern: 0.68, strakes: 9,
    decks: [{ y: 0.68, z0: -4.3, z1: 4.1 }], stairs: [],
    blocks: [{ x: 0, y: 0.68, z: 2.35, w: 1.5, h: 0.62, d: 1.5, kind: 'cabin' }, { x: 0, y: 0.68, z: -0.9, w: 1.05, h: 0.34, d: 1.2, kind: 'well' }],
    masts: [mast(1.05, 0.68, 10.4, 0.13, 8.2, false, [gaff(0, 1.9, 4.7, 3.1, 4.9), jib(1, 7.6, 6.3, 0.9, 1.5)])],
    sprit: { from: [0, 1.75, 3.7], to: [0, 2.35, 6.6] },
    wheel: [0, 0.68, -3.05], wheelR: 0.42, capstan: null, pump: [0.85, 0.68, 0.25], door: null, gate: -0.2,
    pins: [[-0.55, 0.68, 0.75]], guns: { y: 0.68, z0: 0, z1: 0, swivel: false }, gilded: false,
  },
  cutter: {
    id: 'cutter', L: 14, B: 4.2, draught: 1.5, sheer: [2.35, 1.95, 2.95], tumble: 0.05, stern: 0.62, strakes: 11,
    decks: [{ y: 1.1, z0: -6.7, z1: 6.4 }], stairs: [],
    blocks: [{ x: 0, y: 1.1, z: -1.7, w: 1.75, h: 0.95, d: 2.7, kind: 'cabin' }, { x: 0, y: 1.1, z: 3.6, w: 1.25, h: 0.28, d: 1.3, kind: 'hatch' }],
    masts: [mast(1.5, 1.1, 17, 0.2, 13, false, [gaff(0, 2.9, 7.2, 4.6, 8.2), jib(1, 12.6, 10.4, 1.5, 2.2), jib(2, 9.4, 6.9, 1.2, 1.9), square(3, 15.4, 4.4, 6.4, 3)])],
    sprit: { from: [0, 2.7, 5.4], to: [0, 4, 11] },
    wheel: [0, 1.1, -4.9], wheelR: 0.55, capstan: [0, 1.1, 5], pump: [1, 1.1, 0.55], door: [0, 1.1, -3.1], gate: 0.5,
    pins: [[-0.75, 1.1, 1.2], [0.75, 1.1, 1.2]], guns: { y: 1.1, z0: -1.6, z1: 3, swivel: true }, gilded: false,
  },
  brigantine: {
    id: 'brigantine', L: 21, B: 6, draught: 2.2, sheer: [4.5, 2.65, 4.05], tumble: 0.12, stern: 0.7, strakes: 13,
    decks: [{ y: 1.6, z0: -5, z1: 6.9 }, { y: 3.45, z0: -10.3, z1: -5 }, { y: 2.8, z0: 6.9, z1: 9.6 }],
    stairs: [{ x: 1.95, w: 0.9, z0: -2.4, y0: 1.6, z1: -5, y1: 3.45 }, { x: -1.95, w: 0.9, z0: -2.4, y0: 1.6, z1: -5, y1: 3.45 }, { x: 1.35, w: 0.85, z0: 5.1, y0: 1.6, z1: 6.9, y1: 2.8 }, { x: -1.35, w: 0.85, z0: 5.1, y0: 1.6, z1: 6.9, y1: 2.8 }],
    blocks: [{ x: 0, y: 1.6, z: 1.7, w: 1.9, h: 0.36, d: 2.4, kind: 'hatch' }, { x: 0, y: 3.45, z: -9.1, w: 1.5, h: 0.6, d: 1, kind: 'chest' }],
    masts: [
      mast(4.6, 1.6, 21, 0.27, 11.6, true, [square(1, 9.7, 9.2, 10, 5.2), square(0, 15, 7, 8.8, 4.5), square(3, 19, 4.6, 6.6, 3.4), jib(2, 17, 14.6, 2.2, 3.4), jib(4, 12.4, 11.4, 1.8, 3)]),
      mast(-2.4, 1.6, 22.5, 0.29, 12.4, true, [gaff(1, 5.1, 8, 5.4, 7.4), square(2, 19.6, 6, 7.8, 5.2)]),
    ],
    sprit: { from: [0, 3.9, 8.6], to: [0, 6.9, 16] },
    wheel: [0, 3.45, -6.9], wheelR: 0.68, capstan: [0, 2.8, 8.3], pump: [0.95, 1.6, -1], door: [0, 1.6, -5], gate: 0.3,
    pins: [[-0.95, 1.6, 4.2], [0.95, 1.6, 4.2], [-0.95, 1.6, -2.1], [0.95, 1.6, -2.1]], guns: { y: 1.6, z0: -1.5, z1: 4.2, swivel: false }, gilded: false,
  },
  galleon: {
    id: 'galleon', L: 32, B: 8.8, draught: 3.2, sheer: [8.3, 3.85, 6], tumble: 0.2, stern: 0.72, strakes: 15,
    decks: [{ y: 2.65, z0: -6.2, z1: 9.4 }, { y: 4.95, z0: -11.6, z1: -6.2 }, { y: 6.95, z0: -15.7, z1: -11.6 }, { y: 4.75, z0: 9.4, z1: 14.4 }],
    stairs: [
      { x: 2.65, w: 1, z0: -2.9, y0: 2.65, z1: -6.2, y1: 4.95 }, { x: -2.65, w: 1, z0: -2.9, y0: 2.65, z1: -6.2, y1: 4.95 },
      { x: 2.1, w: 0.95, z0: -8.7, y0: 4.95, z1: -11.6, y1: 6.95 }, { x: -2.1, w: 0.95, z0: -8.7, y0: 4.95, z1: -11.6, y1: 6.95 },
      { x: 2, w: 1, z0: 6.4, y0: 2.65, z1: 9.4, y1: 4.75 }, { x: -2, w: 1, z0: 6.4, y0: 2.65, z1: 9.4, y1: 4.75 },
    ],
    blocks: [{ x: 0, y: 2.65, z: 4.4, w: 2.4, h: 0.4, d: 2.8, kind: 'hatch' }, { x: 0, y: 2.65, z: -1.8, w: 1.9, h: 0.4, d: 2, kind: 'hatch' }],
    masts: [
      mast(10.6, 4.75, 27, 0.36, 14.4, true, [square(1, 12.6, 13, 14, 6.4), square(0, 19.4, 10, 12.4, 5.9), square(4, 24.6, 6.4, 9, 4.4), jib(3, 21, 20.5, 6.4, 5.4)]),
      mast(1.3, 2.65, 31, 0.42, 15.4, true, [square(1, 13.4, 15, 16, 8), square(0, 21.4, 11.6, 14.4, 7), square(4, 27.8, 7.4, 10.6, 5.4)]),
      mast(-10.4, 4.95, 24, 0.31, 14.6, true, [gaff(2, 8.6, 7.6, 5, 7.4), square(3, 21.6, 7, 8.4, 4.8)]),
    ],
    sprit: { from: [0, 5.6, 13.6], to: [0, 10.6, 23.4] },
    wheel: [0, 4.95, -7.9], wheelR: 0.8, capstan: [0, 4.75, 12.6], pump: [1.3, 2.65, 0], door: [0, 2.65, -6.2], gate: 0.2,
    pins: [[-1.15, 4.75, 10.1], [1.15, 4.75, 10.1], [-1.2, 2.65, 1.75], [1.2, 2.65, 1.75], [-1.05, 4.95, -9.9], [1.05, 4.95, -9.9]], guns: { y: 2.65, z0: -2.1, z1: 6.2, swivel: false }, gilded: true,
  },
};
export const planOf = (id: HullId): ShipPlan | null => (PLANS as Partial<Record<HullId, ShipPlan>>)[id] ?? null;

// ---- lines ----------------------------------------------------------------------------------

const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Station of a point along her: 0 the transom .. 1 the stem. */
export const stationAt = (p: ShipPlan, z: number) => Math.max(0, Math.min(1, z / p.L + 0.5));
export const gunwale = (p: ShipPlan, t: number) => p.sheer[1] + (p.sheer[0] - p.sheer[1]) * Math.pow(Math.max(0, 1 - t / 0.5), 1.6) + (p.sheer[2] - p.sheer[1]) * Math.pow(Math.max(0, (t - 0.6) / 0.4), 1.8);
/** Half-breadth at station t and height fraction k (0 keel .. 1 gunwale). */
function breadth(p: ShipPlan, t: number, k: number) {
  const aft = p.stern + (1 - p.stern) * smooth(0, 0.36, t), fore = Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, (t - 0.5) / 0.5), 2.7)), 0.82);
  const run = 1 - (1 - smooth(-0.05, 0.5, k)) * smooth(0.3, 0, t) * 0.85, belly = k < 0.5 ? Math.pow(Math.sin((k / 0.5) * Math.PI * 0.5), 0.62) : 1 - p.tumble * smooth(0.5, 1, k);
  return (p.B / 2) * aft * fore * run * belly;
}
export const keelAt = (p: ShipPlan, t: number) => -p.draught * (1 - 0.75 * Math.pow(Math.max(0, (t - 0.8) / 0.2), 2.2));
/** A point on the skin: station t, height fraction k, side ±1. */
export function skinAt(p: ShipPlan, t: number, k: number, side: number, proud = 0) {
  const low = keelAt(p, t), y = low + (gunwale(p, t) - low) * k;
  const rake = t > 0.8 ? ((t - 0.8) / 0.2) * (y + p.draught * 0.4) * 0.3 : t < 0.12 ? -((0.12 - t) / 0.12) * Math.max(0, y) * 0.14 : 0;
  return new THREE.Vector3(side * Math.max(0.02, breadth(p, t, k) + proud), y, (t - 0.5) * p.L + rake);
}
/** Room to either side of the middle at height y (inside the planking). */
export function halfAt(p: ShipPlan, z: number, y: number) {
  const t = stationAt(p, z), low = keelAt(p, t);
  return Math.max(0.05, breadth(p, t, Math.min(1, (y - low) / (gunwale(p, t) - low))) - 0.13);
}

// ---- finding your feet ------------------------------------------------------------------------

/** The deck (or stair) underfoot at (x, z): the highest, or the nearest to `near`. */
export function deckAt(p: ShipPlan, x: number, z: number, near = 99) {
  let best = p.decks[0].y;
  for (const d of p.decks) if (z >= d.z0 - 0.01 && z <= d.z1 + 0.01 && (near > 50 ? d.y > best : Math.abs(d.y - near) < Math.abs(best - near))) best = d.y;
  for (const s of p.stairs) {
    const a = Math.min(s.z0, s.z1), b = Math.max(s.z0, s.z1);
    if (Math.abs(x - s.x) < s.w / 2 && z > a && z < b) best = s.y0 + (s.y1 - s.y0) * ((z - s.z0) / (s.z1 - s.z0));
  }
  return best;
}
const deckIndex = (p: ShipPlan, q: THREE.Vector3) => { let b = 0, bd = 9; p.decks.forEach((d, i) => { const e = Math.abs(d.y - q.y) + Math.max(0, d.z0 - q.z, q.z - d.z1); if (e < bd) { bd = e; b = i; } }); return b; };
/** The clear lane down either side: outside the hatches, inside the guns. */
const lane = (p: ShipPlan, z: number, y: number, side: number) => side * Math.min(halfAt(p, z, y) - 0.45, p.B * 0.27);

/** The way from a to b along her decks: down the clear lanes, and by the stairs. */
export function wayTo(p: ShipPlan, a: THREE.Vector3, b: THREE.Vector3): THREE.Vector3[] {
  const out: THREE.Vector3[] = [], V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const side = Math.sign(a.x + b.x * 0.4) || 1, along = (from: THREE.Vector3, to: THREE.Vector3, y: number) => {
    if (Math.abs(from.z - to.z) > 1.2) { out.push(V(lane(p, from.z, y, side), y, from.z + Math.sign(to.z - from.z) * 0.3)); out.push(V(lane(p, to.z, y, side), y, to.z - Math.sign(to.z - from.z) * 0.3)); }
    out.push(to.clone());
  };
  let at = a.clone(), i = deckIndex(p, a);
  const goal = deckIndex(p, b), order = [...p.decks.keys()].sort((m, n) => p.decks[m].z0 - p.decks[n].z0), step = Math.sign(order.indexOf(goal) - order.indexOf(i));
  while (i !== goal) {
    const next = order[order.indexOf(i) + step], y0 = p.decks[i].y, y1 = p.decks[next].y;
    const s = p.stairs.find((q) => Math.sign(q.x) === side && ((q.y0 === y0 && q.y1 === y1) || (q.y0 === y1 && q.y1 === y0)));
    if (!s) break;
    const up = s.y0 === y0, d = Math.sign(s.z1 - s.z0), foot = V(s.x, s.y0, s.z0 - d * 0.3), head = V(s.x, s.y1, s.z1 + d * 0.35);
    along(at, up ? foot : head, y0);
    out.push(up ? head : foot);
    at = (up ? head : foot).clone(); i = next;
  }
  along(at, b, p.decks[goal].y);
  return out;
}

/** A clear place to stand at about (x, z): on the highest deck there, not inside a hatch, a mast or the wheel. */
export function standing(p: ShipPlan, x: number, z: number, out = new THREE.Vector3()) {
  z = Math.max(-p.L / 2 + 0.9, Math.min(p.L / 2 - 1.4, z));
  const aside = (cx: number, cz: number, hw: number, hd: number) => { if (Math.abs(x - cx) < hw + 0.35 && Math.abs(z - cz) < hd + 0.35) x = cx + (x < cx ? -1 : 1) * (hw + 0.5); };
  for (const b of p.blocks) aside(b.x, b.z, b.w / 2, b.d / 2);
  for (const m of p.masts) aside(0, m.z, m.r, m.r);
  for (const [px, , pz] of p.pins) aside(px, pz, 0.36, 0.1);
  aside(p.wheel[0], p.wheel[2] + 0.1, 0.3, 0.3); if (p.capstan) aside(p.capstan[0], p.capstan[2], 0.4, 0.4);
  const y = deckAt(p, x, z), h = halfAt(p, z, y) - 0.4;
  return out.set(Math.max(-h, Math.min(h, x)), y, z);
}
/** Where gun k of n stands (side: -1 port, 1 starboard). */
export function gunSpot(p: ShipPlan, side: -1 | 1, k: number, n: number, out = new THREE.Vector3()) {
  const g = p.guns, z = n === 1 ? (g.z0 + g.z1) / 2 : g.z0 + ((g.z1 - g.z0) * k) / (n - 1), y = g.y + (g.swivel ? 1.02 : 0.62);
  return out.set(-side * (halfAt(p, z, y) - (g.swivel ? 0.02 : 0.62)), y, z);
}
