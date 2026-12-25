import * as THREE from 'three';
import { heightAt } from '../terrainHeight';
import { SEA_LEVEL } from '../worldMap';
import { FarSails, type FarShip } from './farSails';
import { FAR_SIGHT } from './horizon';
import { seaRandom } from './runtime';
import { cellStormAt, windAt } from './seaState';
import { NO_CONTROL, Ship, type ShipControls } from './ship';
import { STOCK_FIT, type Fit, type HullId } from './shipTypes';
import { GOOD, MARKETS } from './trade';

// The other ships (docs/design/sailing.md §9). Nobody here is waiting for you:
// each has a home, a trade and somewhere to be, and goes about it whether you're
// there or not. Merchantmen carry what one port makes to another that wants it,
// packets run the mail, fishermen work their grounds, the Crown's patrol walks
// its beat, and a dark cutter or two would rather not be noticed.
//
// Beyond a cable or three they're a few hundred triangles sliding along a lane;
// near you each becomes a real ship, sailed by the same wind and the same water
// as yours, and goes back to being a sail on the horizon when you've parted.

export type Calling = 'merchant' | 'packet' | 'fisher' | 'navy' | 'smuggler';
type Pt = [number, number];

/** Where ships lie off each harbour, and the water between (charted once, with five metres under them and a cable's clear water on either hand). */
export const LANES: { from: string; to: string; pts: Pt[] }[] = [
  { from: 'portAurelle', to: 'azureHaven', pts: [[4680, -1120], [8760, -2560], [9160, -2960], [9160, -3360], [8800, -3720], [8200, -3720]] },
  { from: 'portAurelle', to: 'emeraldCove', pts: [[4680, -1120], [6960, 1920], [6920, 2680]] },
  { from: 'portAurelle', to: 'wreckersRest', pts: [[4680, -1120], [3480, 4800], [3480, 5000], [3520, 5080], [3720, 5280], [4360, 5240], [4400, 5200]] },
  { from: 'portAurelle', to: 'sunkenSpire', pts: [[4680, -1120], [9480, 5040], [9480, 5800], [9520, 5840], [9480, 6040]] },
  { from: 'emeraldCove', to: 'azureHaven', pts: [[6920, 2680], [9160, -3040], [9160, -3360], [8800, -3720], [8200, -3720]] },
  { from: 'emeraldCove', to: 'sunkenSpire', pts: [[6920, 2680], [7920, 3040], [9480, 5440], [9480, 5800], [9520, 5840], [9480, 6040]] },
  { from: 'wreckersRest', to: 'sunkenSpire', pts: [[4400, 5200], [4800, 5440], [8760, 6720], [9520, 6720], [9640, 6600], [9600, 6160], [9480, 6040]] },
  { from: 'azureHaven', to: 'ashenPort', pts: [[8200, -3720], [9040, -3480], [9400, -3120], [9760, 160]] },
];
/** The fishing grounds, and the navy's beat: rounds, not roads. */
export const GROUNDS: { home: string; pts: Pt[] }[] = [
  { home: 'portAurelle', pts: [[5923, -1130], [5796, -927], [5510, -877], [5280, -1017], [5280, -1243], [5510, -1383], [5796, -1333]] },
  { home: 'azureHaven', pts: [[9453, -3740], [9326, -3537], [9040, -3487], [8810, -3627], [8810, -3853], [9040, -3993], [9326, -3943]] },
  { home: 'emeraldCove', pts: [[8188, 2690], [8061, 2893], [7775, 2943], [7545, 2803], [7545, 2577], [7775, 2437], [8061, 2487]] },
  { home: 'sunkenSpire', pts: [[10743, 6029], [10616, 6232], [10330, 6282], [10100, 6142], [10100, 5916], [10330, 5776], [10616, 5826]] },
  { home: 'crown', pts: [[4950, -1100], [6300, -1550], [7000, -1300], [6900, -300], [5800, 600], [4950, 100]] },
];

interface Role { id: string; name: string; calling: Calling; hull: 'sloop' | 'cutter' | 'brigantine' | 'galleon'; lane: number; round?: boolean; at: number; way: 1 | -1; speed: number; paint: [number, number]; sail: number; master: string }
export interface Voyager extends Role {
  /** metres along her lane */
  along: number;
  /** seconds she'll lie at the end of it yet */
  wait: number;
  /** what's in her hold, and how much of it she'd part with */
  good: string; spare: number;
  /** the real ship, when she's near */
  ship: Ship | null;
  /** gone (sunk, taken, or frightened into port): seconds till she's seen again */
  lost: number;
  /** you've had her news, or her help, this meeting */
  spoken: boolean; helped: boolean;
  /** a pirate is after her */
  chased: boolean;
  /** backed her sails to speak with you */
  hove: boolean;
  x: number; z: number; yaw: number; stuck: number;
}
export interface TrafficSave { v: [number, number, number, number, number][] }

const CROWN: [number, number] = [0x24467e, 0xe8e8e8], CREAM = 0xe9dfc6, TAN = 0xb8875a, WHITE = 0xf3efe2, DARK = 0x5b5650;
const ROLES: Omit<Role, 'round'>[] = [
  { id: 'hind', name: 'Golden Hind', calling: 'merchant', hull: 'brigantine', lane: 0, at: 0.16, way: 1, speed: 5.2, paint: [0x5a3a24, 0xc9a25a], sail: CREAM, master: 'Captain Isolde Marren' },
  { id: 'prince', name: 'Merchant Prince', calling: 'merchant', hull: 'galleon', lane: 0, at: 0.62, way: -1, speed: 4.6, paint: [0x6a2a24, 0xe8c060], sail: WHITE, master: 'Captain Bertrand Vole' },
  { id: 'swift', name: 'Swift', calling: 'packet', hull: 'cutter', lane: 0, at: 0.86, way: -1, speed: 7.4, paint: [0xd8d4cc, 0x24467e], sail: WHITE, master: 'Mail-master Peg Ardle' },
  { id: 'fair', name: 'Fair Winds', calling: 'merchant', hull: 'brigantine', lane: 1, at: 0.32, way: 1, speed: 5, paint: [0x2f6a5a, 0xe8dcc0], sail: CREAM, master: 'Captain Odo Fenwright' },
  { id: 'trader', name: 'Cresha Trader', calling: 'merchant', hull: 'brigantine', lane: 1, at: 0.8, way: -1, speed: 4.8, paint: [0x4a3322, 0xb8402e], sail: TAN, master: 'Captain Hanne Crole' },
  { id: 'heron', name: 'Heron', calling: 'packet', hull: 'cutter', lane: 1, at: 0.05, way: 1, speed: 7.2, paint: [0xd8cfb8, 0x2f7f86], sail: WHITE, master: 'Mail-master Tam Ott' },
  { id: 'bonny', name: 'Bonny Agnes', calling: 'merchant', hull: 'brigantine', lane: 2, at: 0.42, way: -1, speed: 4.9, paint: [0x3a3f52, 0xc9a25a], sail: CREAM, master: 'Captain Wat Ludlow' },
  { id: 'crow', name: 'Hooded Crow', calling: 'smuggler', hull: 'cutter', lane: 2, at: 0.7, way: 1, speed: 6.8, paint: [0x221f22, 0x4a3530], sail: DARK, master: 'A man who gives no name' },
  { id: 'relic', name: 'Patient Scholar', calling: 'merchant', hull: 'brigantine', lane: 3, at: 0.36, way: 1, speed: 4.8, paint: [0x4c5a4a, 0xd8d4cc], sail: WHITE, master: 'Captain Ysolt Quay' },
  { id: 'deep', name: 'Deep Water', calling: 'merchant', hull: 'galleon', lane: 3, at: 0.78, way: -1, speed: 4.5, paint: [0x1f3a4a, 0xe8c060], sail: CREAM, master: 'Captain Roald Stave' },
  { id: 'dyer', name: 'Madder Rose', calling: 'merchant', hull: 'brigantine', lane: 4, at: 0.3, way: 1, speed: 5.1, paint: [0x8a3a30, 0xe8dcc0], sail: 0xd89a86, master: 'Captain Linnet Hale' },
  { id: 'cane', name: 'Sugar Moon', calling: 'merchant', hull: 'brigantine', lane: 4, at: 0.72, way: -1, speed: 5, paint: [0x2f7f86, 0xf0e6cc], sail: CREAM, master: 'Captain Bas Oriel' },
  { id: 'fern', name: 'Green Fern', calling: 'merchant', hull: 'brigantine', lane: 5, at: 0.5, way: 1, speed: 4.9, paint: [0x3f5a34, 0xc9a25a], sail: TAN, master: 'Captain Ewa Brand' },
  { id: 'lull', name: 'Quiet Word', calling: 'smuggler', hull: 'cutter', lane: 6, at: 0.45, way: 1, speed: 6.6, paint: [0x2a2a30, 0x55504a], sail: DARK, master: 'Somebody\'s cousin' },
  { id: 'ember', name: 'Ember Queen', calling: 'merchant', hull: 'galleon', lane: 7, at: 0.5, way: 1, speed: 4.6, paint: [0x3a1a1a, 0xe07a30], sail: 0xd8c0a8, master: 'Captain Serafine Ash' },
];
const FISHERS: [string, string, number, number][] = [
  // name, master, ground, where on it
  ['Herring Lass', 'Old Jem Pike', 0, 0.1], ['Two Brothers', 'Ned and Wilf Sallow', 0, 0.55], ['Plenty', 'Bess Carrow', 1, 0.2], ['Kittiwake', 'Aldo Finn', 2, 0.4], ['Patience', 'Mother Grice', 3, 0.6],
];

const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const laneLength = (pts: Pt[]) => pts.slice(1).reduce((n, p, i) => n + dist(p, pts[i]), 0);
/** A place `at` metres along a lane, `off` metres to the right of the way she's going. */
export function alongLane(pts: Pt[], at: number, off = 0, out = { x: 0, z: 0, yaw: 0 }) {
  let i = 0; at = Math.max(0, at);
  while (i < pts.length - 2 && at > dist(pts[i], pts[i + 1])) { at -= dist(pts[i], pts[i + 1]); i++; }
  const [a, b] = [pts[i], pts[i + 1]], l = dist(a, b) || 1, k = Math.min(1, at / l), dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l;
  out.x = a[0] + (b[0] - a[0]) * k - dz * off; out.z = a[1] + (b[1] - a[1]) * k + dx * off; out.yaw = Math.atan2(dx, dz);
  return out;
}
const SPOT = { x: 0, z: 0, yaw: 0 };

/** Steer a ship under sail for a heading, never pointing where she can't lie: she tacks up to it instead. */
export function holdCourse(s: Ship, want: number, ctl: ShipControls) {
  const w = windAt(s.pos.x, s.pos.z), from = Math.atan2(-w.dir.x, -w.dir.y), into = wrap(want - from);
  if (Math.abs(into) < s.near + 0.1) {
    // (She stays on the tack she's on until the other's plainly better.)
    const now = Math.sign(wrap(s.yaw - from)) || 1, side = Math.abs(into) > s.near * 0.6 ? Math.sign(into) : now;
    want = from + side * (s.near + 0.15);
  }
  ctl.rudder = Math.max(-1, Math.min(1, -wrap(want - s.yaw) * 2));
}

const NEAR = 560, FAR = 740, REAL = 3;
export class Traffic {
  readonly voyagers: Voyager[] = [];
  private sails: FarSails | null = null;
  private lanes = LANES.map((l) => laneLength(l.pts));
  private rounds = GROUNDS.map((g) => laneLength([...g.pts, g.pts[0]]));
  private buildT = 0;
  /** empty seas (the sandbox, tests that want them) */
  hushed = false;
  constructor(private scene: THREE.Scene) { this.reset(); }

  reset() {
    for (const v of this.voyagers) v.ship?.dispose();
    this.voyagers.length = 0;
    const add = (r: Role) => { const v: Voyager = { ...r, along: 0, wait: 0, good: '', spare: 0, ship: null, lost: 0, spoken: false, helped: false, chased: false, hove: false, x: 0, z: 0, yaw: 0, stuck: 0 }; v.along = r.at * this.length(v); this.load(v); this.place(v); this.voyagers.push(v); };
    ROLES.forEach((r) => this.slot.set(r.id, ROLES.filter((q) => [LANES[q.lane].from, LANES[q.lane].to].some((e) => e === LANES[r.lane].from || e === LANES[r.lane].to)).indexOf(r) % 6));
    for (const r of ROLES) add({ ...r });
    FISHERS.forEach(([name, master, lane, at], i) => { if (GROUNDS[lane]) add({ id: 'fisher' + i, name, master, calling: 'fisher', hull: 'sloop', lane, round: true, at, way: i % 2 ? 1 : -1, speed: 1.9, paint: [[0x6a4a2a, 0x2f7f86], [0x7a5a34, 0xb8402e], [0x54606a, 0xe8dcc0]][i % 3] as [number, number], sail: [TAN, CREAM, 0x9a5a44][i % 3] }); });
    const beat = GROUNDS.findIndex((g) => g.home === 'crown');
    if (beat >= 0) add({ id: 'navy', name: 'HMS Resolute', master: 'Lieutenant Avery Dane', calling: 'navy', hull: 'brigantine', lane: beat, round: true, at: 0.3, way: 1, speed: 6, paint: CROWN, sail: WHITE });
  }
  private pts(v: Voyager): Pt[] { return v.round ? [...GROUNDS[v.lane].pts, GROUNDS[v.lane].pts[0]] : LANES[v.lane].pts; }
  length(v: Voyager) { return v.round ? this.rounds[v.lane] : this.lanes[v.lane]; }
  /** Where she anchors at the end of her road: a cable or so short, each in her own berth. */
  private berth(v: Voyager) { return 25 + (this.slot.get(v.id) ?? 0) * 62; }
  private slot = new Map<string, number>();
  /** Ships keep to the right of the lane, so they pass one another; near its ends they close in. */
  private keep(v: Voyager) { const n = Math.min(v.along, this.length(v) - v.along); return v.round ? 0 : v.way * Math.min(45, Math.max(0, n - 420) * 0.2); }
  private place(v: Voyager) {
    alongLane(this.pts(v), v.along, this.keep(v), SPOT);
    v.x = SPOT.x; v.z = SPOT.z; v.yaw = v.way > 0 ? SPOT.yaw : SPOT.yaw + Math.PI;
  }
  /** What she's carrying this passage: something made where she's from, that they want where she's bound. */
  private load(v: Voyager) {
    const home = this.from(v), to = this.bound(v), m = MARKETS[home];
    v.spoken = v.helped = false;
    if (v.calling === 'fisher') { v.good = 'saltFish'; v.spare = 6; return; }
    if (v.calling === 'navy' || v.calling === 'packet' || !m) { v.good = ''; v.spare = 0; return; }
    if (v.calling === 'smuggler') { v.good = 'plunder'; v.spare = 6; return; }
    const legal = m.produce.filter((g) => !GOOD[g].contraband), wanted = legal.filter((g) => MARKETS[to]?.want.includes(g)), pick = wanted.length ? wanted : legal;
    v.good = pick[Math.floor(seaRandom() * pick.length)]; v.spare = v.hull === 'galleon' ? 20 : 10;
  }
  from(v: Voyager) { return v.round ? GROUNDS[v.lane].home : v.way > 0 ? LANES[v.lane].from : LANES[v.lane].to; }
  bound(v: Voyager) { return v.round ? GROUNDS[v.lane].home : v.way > 0 ? LANES[v.lane].to : LANES[v.lane].from; }

  /** Everyone gets on with it. `eye` is where you are; `me` your ship, if you're aboard one. */
  update(dt: number, eye: THREE.Vector3, me: Ship | null, atSea: boolean, foes: { ship: Ship }[] = []) {
    this.buildT -= dt;
    let real = 0;
    for (const v of this.voyagers) {
      if (v.lost > 0) { v.lost -= dt; if (v.lost <= 0 && Math.hypot(v.x - eye.x, v.z - eye.z) < FAR_SIGHT) v.lost = 30; continue; }
      if (v.ship) { this.sail(v, dt, me, foes); real++; continue; }
      if (v.wait > 0) { v.wait -= dt; if (v.wait <= 0) { v.way = -v.way as 1 | -1; this.load(v); } }
      else {
        const len = this.length(v); v.along += v.speed * v.way * dt;
        if (v.round) v.along = (v.along + len) % len;
        else { const b = this.berth(v); if (v.way > 0 ? v.along >= len - b : v.along <= b) { v.along = v.way > 0 ? len - b : b; v.wait = 90 + seaRandom() * 160; } }
      }
      this.place(v);
    }
    for (const v of this.voyagers) {
      const d = Math.hypot(v.x - eye.x, v.z - eye.z);
      if (v.ship && (d > FAR || v.ship.sinkT > 40 || !atSea || this.hushed)) { if (v.ship.sunk) v.lost = 900; v.ship.dispose(); v.ship = null; v.chased = false; }
      else if (!v.ship && !v.lost && d < NEAR && real < REAL && this.buildT <= 0 && atSea && !this.hushed) { this.raise(v); real++; this.buildT = 1.2; }
    }
  }
  /** She's close enough to be a real ship now. */
  raise(v: Voyager) {
    const fit: Fit = { ...STOCK_FIT(), guns: v.calling === 'navy' ? 2 : 0 };
    const s = (v.ship = new Ship(this.scene, v.hull as HullId, fit, { name: v.name, hullColor: v.paint[0], trim: v.paint[1], sail: v.sail, flag: v.calling === 'navy' ? 0x24467e : v.calling === 'smuggler' ? 0x3a3636 : v.paint[1] }));
    s.owner = 'npc'; s.crew = s.def.crewMax; s.pos.set(v.x, 0, v.z); s.yaw = v.yaw; s.anchored = v.wait > 0; s.sailSet = v.wait > 0 ? 0 : 1; s.speed = v.wait > 0 ? 0 : v.speed; s.place(); v.stuck = 0;
    return s;
  }
  private sail(v: Voyager, dt: number, me: Ship | null, foes: { ship: Ship }[]) {
    const s = v.ship!, ctl: ShipControls = { ...NO_CONTROL(), sail: v.calling === 'fisher' ? 0.45 : 1 }, len = this.length(v), pts = this.pts(v);
    if (s.sunk) { s.update(dt, NO_CONTROL(), { skill: 0.5, assisted: true }); return; }
    if (v.wait > 0) {
      v.wait -= dt; ctl.sail = 0; ctl.anchor = true;
      if (v.wait <= 0) { v.way = -v.way as 1 | -1; this.load(v); }
    } else {
      // Where on her road she's got to.
      for (let i = 0; i < 8; i++) {
        const here = Math.hypot(alongLane(pts, v.along, this.keep(v), SPOT).x - s.pos.x, SPOT.z - s.pos.z), next = v.round ? (v.along + v.way * 6 + len) % len : Math.max(0, Math.min(len, v.along + v.way * 6));
        if (Math.hypot(alongLane(pts, next, this.keep(v), SPOT).x - s.pos.x, SPOT.z - s.pos.z) >= here) break;
        v.along = next;
      }
      const ahead = v.along + v.way * 110; alongLane(pts, v.round ? (ahead + len) % len : Math.max(0, Math.min(len, ahead)), this.keep(v), SPOT);
      let want = Math.atan2(SPOT.x - s.pos.x, SPOT.z - s.pos.z);
      if (!v.round && (v.way > 0 ? len - v.along : v.along) < this.berth(v)) { v.wait = 90 + seaRandom() * 160; }
      const storm = cellStormAt(s.pos.x, s.pos.z); ctl.reef = storm > 0.25 || s.windSpeed > 15; if (storm > 0.5) ctl.sail = 0.6;
      // A pirate about: she puts her stern to it and cracks on.
      const foe = foes.map((f) => f.ship).filter((f) => !f.sunk && f.pos.distanceTo(s.pos) < 330).sort((a, b) => a.pos.distanceTo(s.pos) - b.pos.distanceTo(s.pos))[0];
      if (foe && v.calling !== 'navy') { want = Math.atan2(s.pos.x - foe.pos.x, s.pos.z - foe.pos.z); ctl.sail = 1; ctl.reef = false; }
      // The rule of the road: she gives you room.
      if (me) {
        const dx = me.pos.x - s.pos.x, dz = me.pos.z - s.pos.z, d = Math.hypot(dx, dz), rel = wrap(Math.atan2(dx, dz) - s.yaw);
        if (d < 40 + s.length + me.length && Math.abs(rel) < 1.1) want = s.yaw + (rel > 0 ? -0.7 : 0.7);
        if (v.hove && d < 160) { ctl.sail = 0; }
      }
      holdCourse(s, want, ctl);
      // Shoal water ahead: put about for the lane, wherever the wind is.
      const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
      if (heightAt(s.pos.x + fx * 70, s.pos.z + fz * 70) > SEA_LEVEL - s.def.draft - 1) { alongLane(pts, v.along, 0, SPOT); ctl.rudder = -Math.sign(wrap(Math.atan2(SPOT.x - s.pos.x, SPOT.z - s.pos.z) - s.yaw)) || 1; }
      v.stuck = Math.abs(s.speed) < 0.4 && !v.hove ? v.stuck + dt : 0;
    }
    s.update(dt, ctl, { skill: 0.65, assisted: true });
    v.x = s.pos.x; v.z = s.pos.z; v.yaw = s.yaw;
  }
  get near() { return this.voyagers.filter((v) => v.ship && !v.ship.sunk); }
  of(ship: Ship) { return this.voyagers.find((v) => v.ship === ship); }
  /** Off the board: taken, sunk or fled. She'll be another ship by the time she's seen again. */
  lose(v: Voyager, seconds = 1500, keepShip = false) { if (!keepShip) v.ship?.dispose(); v.ship = null; v.lost = seconds; v.chased = false; v.along = seaRandom() * this.length(v); this.load(v); this.place(v); }

  /** The sails you can see from here that aren't near enough to be ships. */
  draw(eye: THREE.Vector3, on: boolean, light: Parameters<FarSails['light']>[0], w: Parameters<FarSails['light']>[1], others: FarShip[] = []) {
    const show: FarShip[] = [];
    if (on && !this.hushed) for (const v of this.voyagers) {
      if (v.ship || v.lost > 0) continue;
      const d = Math.hypot(v.x - eye.x, v.z - eye.z); if (d > FAR_SIGHT * 0.8) continue;
      const wind = windAt(v.x, v.z), lee = Math.sin(Math.atan2(wind.dir.x, wind.dir.y) - v.yaw);
      show.push({ hull: v.hull, x: v.x, z: v.z, yaw: v.yaw, hullColor: v.paint[0], sail: v.sail, heel: v.wait > 0 ? 0 : -lee * 0.09, set: v.wait > 0 ? 0 : 1 });
    }
    if (on) show.push(...others);
    if (!show.length && !this.sails) return;
    this.sails ??= new FarSails(this.scene);
    this.sails.light(light, w); this.sails.draw(show, SEA_LEVEL);
  }

  toJSON(): TrafficSave { return { v: this.voyagers.map((v) => [Math.round(v.along), v.way, Math.round(v.wait), Math.round(v.lost), v.spare]) }; }
  fromJSON(d?: TrafficSave) {
    this.reset();
    d?.v.forEach(([along, way, wait, lost, spare], i) => { const v = this.voyagers[i]; if (!v) return; v.along = Math.max(0, Math.min(this.length(v), along)); v.way = way < 0 ? -1 : 1; v.wait = wait; v.lost = lost; this.load(v); v.spare = Math.min(v.spare, spare); this.place(v); });
  }
}
