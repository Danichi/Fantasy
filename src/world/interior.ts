import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import { physics } from '../physics/physics';
import { mulberry32 } from '../core/math';
import { worldUV, type WorldMats } from './buildings';
import type { Door, InteriorKind } from './doors';
import type { Interactable } from '../dungeon/instance';
import { sunwheelTexture } from './glenLandmarks';
import { inPortZone } from './portCity';
import { aurelleRoom } from './rooms/aurelle';
import { Dresser } from './rooms/dress';
import { RoomKit } from './rooms/kit';
import { RoomLight, type RoomLook } from './rooms/light';
import type { Room } from './rooms/shell';

/** Raked sand for the Sandbox floor (a little grain and a few rake lines). */
function sandTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#c8b28c';
  g.fillRect(0, 0, 256, 256);
  const rnd = mulberry32(5301);
  for (let i = 0; i < 2600; i++) {
    const v = 150 + Math.floor(rnd() * 80);
    g.fillStyle = `rgba(${v},${v - 18},${v - 46},0.35)`;
    g.fillRect(rnd() * 256, rnd() * 256, 1 + rnd() * 2, 1 + rnd() * 2);
  }
  g.strokeStyle = 'rgba(120,96,64,0.12)';
  for (let y = 8; y < 256; y += 16) {
    g.beginPath();
    g.moveTo(0, y);
    for (let x = 0; x <= 256; x += 16) g.lineTo(x, y + Math.sin(x * 0.05 + y) * 1.5);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Building interiors, built when you step through a door (world/doors.ts) and
// thrown away when you leave. One room sized to the house outside: plank
// floor, plastered walls with a timber frame, beams overhead, windows that
// glow with the hour outside, a hearth, and furniture by the kind of place.
// Rooms are laid out far from the world (like the dungeon) with a flat floor.
//
// Lights are borrowed from the spell pool rather than added: a new light in the
// scene makes three.js recompile every lit material, a multi-second hitch.

/** Lends pooled point lights (magic/spells.ts). */
export interface LightLender {
  borrowLight(owner: object): THREE.PointLight | null;
  returnLight(l: THREE.PointLight): void;
}

interface LightWant { pos: THREE.Vector3; color: number; intensity: number; distance: number; decay: number; fire: boolean }

// Materials outlive a visit so the next room doesn't compile them again.
let shared: {
  cloth: THREE.MeshStandardMaterial[]; window: THREE.MeshBasicMaterial; coals: THREE.MeshStandardMaterial; forge: THREE.MeshStandardMaterial;
  iron: THREE.MeshStandardMaterial; flame: THREE.MeshBasicMaterial; flameCore: THREE.MeshBasicMaterial; water: THREE.MeshStandardMaterial; ledger: THREE.MeshStandardMaterial; redHand: THREE.MeshBasicMaterial;
} | null = null;
const sharedMats = () =>
  (shared ??= {
    cloth: [0x8a2f2a, 0x2f5f9a, 0x3f6f34, 0x7a3f8a, 0xb8862e].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95 })),
    window: new THREE.MeshBasicMaterial({ color: 0xfff1cf, toneMapped: false }),
    coals: new THREE.MeshStandardMaterial({ color: 0x3a1206, emissive: 0xff7a2a, emissiveIntensity: 1.8 }),
    forge: new THREE.MeshStandardMaterial({ color: 0x3a1206, emissive: 0xff6a10, emissiveIntensity: 2.6 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x2e2f34, metalness: 0.7, roughness: 0.5 }),
    // Flames glow additively: an orange tongue around a pale core.
    flame: new THREE.MeshBasicMaterial({ color: 0xff7a1e, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }),
    flameCore: new THREE.MeshBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }),
    water: new THREE.MeshStandardMaterial({ color: 0x10262a, roughness: 0.25, metalness: 0.1, envMapIntensity: 0.35, emissive: 0x040a0a }),
    ledger: new THREE.MeshStandardMaterial({ color: 0x5a2a1a, roughness: 0.8 }),
    redHand: new THREE.MeshBasicMaterial({ color: 0x9a1a14 }),
  });

export const INTERIOR_ORIGIN = new THREE.Vector3(-40000, 0, 0);

/** The Royal Capital's great rooms: marble, gold, long carpets (shared between visits). */
let grand: {
  floor: THREE.MeshStandardMaterial; floorDark: THREE.MeshStandardMaterial; wall: THREE.MeshStandardMaterial; gold: THREE.MeshStandardMaterial;
  red: THREE.MeshStandardMaterial; blue: THREE.MeshStandardMaterial; spines: THREE.MeshStandardMaterial; sun: THREE.MeshStandardMaterial;
} | null = null;
function grandMats(m: WorldMats) {
  if (grand) return grand;
  const tint = (src: THREE.Material, r: number, g: number, b: number) => {
    const s = src as THREE.MeshStandardMaterial;
    const c = s.clone();
    c.defines = { ...(s.defines ?? {}) };
    c.color.setRGB(r, g, b);
    return c;
  };
  // Book spines for the library's cases: one painted texture for every shelf.
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#3a2416'; g.fillRect(0, 0, 256, 256);
  const cols = ['#6a2a1e', '#2a3f6a', '#3a5a2a', '#7a5a2a', '#4a2a5a', '#8a6a3a', '#2a4a4a', '#5a1a1a'];
  const rnd = mulberry32(5150);
  for (let row = 0; row < 4; row++) {
    let x = 2;
    const y0 = row * 64 + 6;
    while (x < 252) {
      const w = 5 + rnd() * 9, h = 44 + rnd() * 14;
      g.fillStyle = cols[Math.floor(rnd() * cols.length)];
      g.fillRect(x, y0 + 58 - h, w, h);
      g.fillStyle = 'rgba(230,200,120,0.7)';
      g.fillRect(x, y0 + 58 - h + 6, w, 2);
      x += w + 1;
    }
    g.fillStyle = '#5a3a22'; g.fillRect(0, row * 64 + 58, 256, 6);
  }
  const spines = new THREE.CanvasTexture(c);
  spines.colorSpace = THREE.SRGBColorSpace;
  spines.wrapS = spines.wrapT = THREE.RepeatWrapping;
  return (grand = {
    floor: tint(m.bridgeStone ?? m.stone, 1.7, 1.66, 1.58),
    floorDark: tint(m.stone, 0.9, 0.88, 0.86),
    wall: tint(m.bridgeStone ?? m.stone, 1.75, 1.7, 1.62),
    gold: new THREE.MeshStandardMaterial({ color: 0xe2bc62, metalness: 0.75, roughness: 0.32 }),
    red: new THREE.MeshStandardMaterial({ color: 0x8a1f24, roughness: 1 }),
    blue: new THREE.MeshStandardMaterial({ color: 0x24467e, roughness: 1 }),
    spines: new THREE.MeshStandardMaterial({ map: spines, roughness: 0.9 }),
    sun: new THREE.MeshStandardMaterial({ map: sunwheelTexture(), emissive: 0xffc060, emissiveMap: sunwheelTexture(), emissiveIntensity: 1.1, transparent: true, color: 0xfff0d0 }),
  });
}
/** Ghagrabba's houses: sandstone floors, sand plaster, dark palm wood. */
let desertM: WorldMats | null = null;
function desertMats(m: WorldMats): WorldMats {
  if (desertM) return desertM;
  const tint = (src: THREE.Material, r: number, g: number, b: number) => {
    const c = (src as THREE.MeshStandardMaterial).clone();
    c.color.setRGB(r, g, b);
    return c;
  };
  return (desertM = { ...m, planks: tint(m.stone, 1.55, 1.3, 0.95), plaster: tint(m.plaster, 1.05, 0.88, 0.66), timber: tint(m.timber, 0.55, 0.42, 0.32) });
}
/** The Sunborn palace: pale sandstone, teal silk, gold. */
let palaceM: ReturnType<typeof makePalaceMats> | null = null;
function makePalaceMats(m: WorldMats) {
  const tint = (src: THREE.Material, r: number, g: number, b: number) => {
    const c = (src as THREE.MeshStandardMaterial).clone();
    c.color.setRGB(r, g, b);
    return c;
  };
  return {
    floor: tint(m.bridgeStone ?? m.stone, 1.75, 1.5, 1.1),
    floorDark: tint(m.stone, 1.1, 0.9, 0.62),
    wall: tint(m.bridgeStone ?? m.stone, 1.85, 1.58, 1.15),
    column: tint(m.bridgeStone ?? m.stone, 1.9, 1.7, 1.3),
    gold: new THREE.MeshStandardMaterial({ color: 0xe2b85a, metalness: 0.8, roughness: 0.3 }),
    teal: new THREE.MeshStandardMaterial({ color: 0x1f7a7a, roughness: 0.95 }),
    leaf: new THREE.MeshStandardMaterial({ color: 0x4a7a2a, roughness: 0.9 }),
    sun: new THREE.MeshStandardMaterial({ color: 0xffd060, emissive: 0xffa020, emissiveIntensity: 0.9, metalness: 0.6, roughness: 0.3 }),
  };
}
function palaceMats(m: WorldMats) {
  return (palaceM ??= makePalaceMats(m));
}
const H = 3.4; // wall height

export interface Seat {
  pos: THREE.Vector3;
  yaw: number;
  /** true where there's a bench or chair to sit on */
  seated: boolean;
}

/**
 * Crafting stations inside rooms (Arms and Crafting): the smithy's forge and
 * runestone, the apothecary's table, the tailor's and carpenter's benches, a
 * tavern's hearth. main.ts sets `use` once; rooms only say where they are.
 */
export const stationHook: { use?: (kind: string, where: string, bonus: number) => void; label?: (kind: string) => string } = {};

/**
 * The guild halls' fittings (guild/adventurerGuild.ts, set by main): the Quest
 * Wall, the Hunt Map table and the Rank Ladder upstairs, the Quartermaster,
 * and the trophies hung in the hall. `hall` is which chapter's hall it is.
 */
export const guildHook: {
  wall?: (hall: string) => void;
  map?: (hall: string) => void;
  ladder?: (hall: string) => void;
  quartermaster?: (hall: string) => void;
  /** the wall's look: notices per rank column and bounty posters */
  board?: (hall: string) => { columns: number[]; bounties: number };
} = {};

/** Which guild chapter a hall belongs to, from its door. */
export function hallOf(door: Door) {
  return /Grand Hall/.test(door.name ?? '') ? 'capital' : door.keeper === 'guildmaster' ? 'port' : 'glen';
}

export class Interior {
  readonly group = new THREE.Group();
  readonly interactables: Interactable[] = [];
  /** where you arrive, just inside the door, facing into the room */
  readonly spawn: THREE.Vector3;
  readonly spawnYaw = Math.PI;
  /** where the keeper stands (behind a counter, by the hearth...) */
  keeperSpot: Seat | null = null;
  /** places for patrons and residents */
  readonly seats: Seat[] = [];
  /** named places in bigger layouts (the undercity: 'nix', 'cistern', 'ledger', 'boat') */
  readonly spots: Record<string, Seat> = {};
  private colliders: RAPIER.Collider[] = [];
  private fire: { light: THREE.PointLight | null; mat: THREE.MeshStandardMaterial } | null = null;
  private wants: LightWant[] = [];
  private flames: THREE.Mesh[] = [];
  /** metres per texture repeat on boxes (the undercity's stonework is finer) */
  private uvScale = 1.5;
  private borrowed: THREE.PointLight[] = [];
  /** sunlight through the windows: a shadowed spot with the window's pattern, a visible shaft, dust */
  private sunBeams: { light: THREE.SpotLight; beam: THREE.ShaderMaterial; base: number; glass: THREE.MeshBasicMaterial }[] = [];
  private motes: { points: THREE.Points; mat: THREE.PointsMaterial; box: THREE.Box3; vel: Float32Array } | null = null;
  private windowMat: THREE.MeshBasicMaterial;
  private t = 0;
  readonly W: number;
  readonly D: number;
  private rnd: () => number;
  private cloth: THREE.MeshStandardMaterial[];

  constructor(readonly door: Door, readonly kind: InteriorKind, private scene: THREE.Scene, private m: WorldMats, onLeave: () => void, private lender?: LightLender, private onInspect?: (label: string, text: string) => void) {
    this.rnd = mulberry32(door.spec.seed * 7 + 11);
    if (door.style === 'desert') this.m = desertMats(m);
    const big = kind === 'guild' || kind === 'hall' || kind === 'tavern' || kind === 'throne' || kind === 'temple' || kind === 'library';
    this.W = kind === 'sanctum' ? 22 : kind === 'palace' ? 34 : kind === 'undercity' ? 22 : Math.max(big ? 9 : 6, door.spec.w - 0.6);
    this.D = kind === 'sanctum' ? 72 : kind === 'palace' ? 46 : kind === 'undercity' ? 44 : Math.max(big ? 8 : 5.5, door.spec.d - 0.6);
    this.group.position.copy(INTERIOR_ORIGIN);
    scene.add(this.group);
    const sm = sharedMats();
    this.cloth = sm.cloth;
    this.windowMat = sm.window;
    if (this.builtRoom()) {
      this.spawn = kind === 'undercity' ? this.cellarDoor() : this.at(0, this.D / 2 - 1.5);
    } else if (kind === 'sandbox') {
      this.sandboxFloor();
      this.spawn = this.at(0, 8);
    } else if (kind === 'sanctum') {
      this.sanctum();
      this.spawn = this.at(0, this.D / 2 - 2.5);
    } else if (kind === 'palace') {
      this.palace();
      this.spawn = this.at(0, this.D / 2 - 1.6);
    } else if (kind === 'undercity') {
      this.undercity();
      this.spawn = this.cellarDoor();
    } else if (kind === 'throne' || kind === 'temple' || kind === 'library' || kind === 'lighthouse') {
      this.grandShell();
      this.spawn = this.at(0, this.D / 2 - 1.6);
      this.furnish();
    } else if (kind === 'guild') {
      this.guildHall();
      this.spawn = this.at(0, this.D / 2 - 1.4);
    } else {
      this.shell();
      this.spawn = this.at(0, this.D / 2 - 1.1);
      this.furnish();
    }
    if (kind !== 'sandbox' && !this.light) this.lightUp();
    // The way out is always first so doorway interactions remain reliable even when
    // a furnished room has nearby inspection hotspots.
    const exit = kind === 'undercity' ? this.at(0, this.D / 2 - 4.2) : this.at(0, this.D / 2 - 0.5);
    this.interactables.unshift({
      pos: exit, radius: 1.6,
      label: () => (kind === 'undercity' ? 'Climb back up to the alley' : `Leave ${door.name ?? 'the house'}`),
      enabled: () => true,
      action: onLeave,
    });
  }

  /** the room's own light, where it has one (world/rooms/light.ts) */
  private light: RoomLight | null = null;
  /** when the room is fit to be seen: its furniture is in and its light solved */
  get ready() { return this.light?.ready ?? Promise.resolve(); }
  /** the same, for the tools */
  lightReady() { return this.ready; }
  get stats() { return this.light?.stats; }

  /** The rooms built with world/rooms: planned one by one, with baked light. False: this door has an older room. */
  private builtRoom() {
    const { door, kind } = this;
    if (kind !== 'cabin' && !inPortZone(door.pos.x, door.pos.z)) return false;
    const solid = (w: number, h: number, d: number, x: number, y: number, z: number, ry = 0, rx = 0) => {
      if (w > 0.001) this.colliders.push(physics.addBox(this.at(x, z, y), new THREE.Vector3(w / 2, h / 2, d / 2), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0, 'YXZ'))));
    };
    const kit = new RoomKit(`${kind} ${door.name ?? ''} ${door.spec.seed}`, door.spec.seed * 7 + 11, (name, at) => {
      const o = new THREE.Object3D();
      o.name = name;
      o.position.copy(at);
      this.group.add(o);
    });
    const look: RoomLook = {}, r: Room = {
      k: kit, d: new Dresser(kit, solid), W: this.W, D: this.D, door, look, solid,
      seat: (x, z, yaw, seated = true) => { this.seats.push({ pos: this.at(x, z), yaw, seated }); },
      keeper: (x, z, yaw, y = 0, seated = false) => { this.keeperSpot = { pos: this.at(x, z, y), yaw, seated }; },
      spot: (name, x, z, yaw, y = 0, seated = false) => { this.spots[name] = { pos: this.at(x, z, y), yaw, seated }; },
      inspect: (x, z, label, text) => this.inspectProp(x, z, label, text),
      station: (kind, x, z, where) => this.station(kind, x, z, where),
    };
    if (!aurelleRoom(r, kind)) return false;
    this.light = new RoomLight(kit, this.group, this.scene, look);
    return true;
  }

  /** Which of the ways down into the undercity you took. */
  private cellarDoor() {
    const n = this.door.name ?? '';
    return n.includes('Vaults') ? this.at(-8, 3) : n.includes('Pump House') ? this.at(-7, -12) : this.at(0, this.D / 2 - 5.2);
  }

  /** Local room coordinates (x across, z from back to front door) to world. */
  at(x: number, z: number, y = 0) {
    return new THREE.Vector3(INTERIOR_ORIGIN.x + x, INTERIOR_ORIGIN.y + y, INTERIOR_ORIGIN.z + z);
  }

  /** The floor is flat: any point inside reads floor height (for heightAt). */
  groundAt = (x: number, z: number) => {
    const lx = x - INTERIOR_ORIGIN.x, lz = z - INTERIOR_ORIGIN.z;
    return Math.abs(lx) < this.W / 2 + 6 && Math.abs(lz) < this.D / 2 + 6 ? INTERIOR_ORIGIN.y : null;
  };

  // ---- building blocks ------------------------------------------------------------
  private box(mat: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, ry = 0, collide = false) {
    // World-scale UVs: plank and stone textures keep one size on every surface.
    const mesh = new THREE.Mesh(worldUV(new THREE.BoxGeometry(w, h, d), this.uvScale), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.y = ry;
    mesh.castShadow = mesh.receiveShadow = true;
    this.group.add(mesh);
    if (collide) this.colliders.push(physics.addBox(this.at(x, z, y), new THREE.Vector3(w / 2, h / 2, d / 2), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0))));
    return mesh;
  }
  private cyl(mat: THREE.Material, r: number, h: number, x: number, y: number, z: number, collide = false, seg = 12) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    this.group.add(mesh);
    if (collide) this.colliders.push(physics.addCylinder(this.at(x, z, y), h / 2, r));
    return mesh;
  }

  /** A plain combat laboratory: flat dark ground, a grid and low boundary walls. */
  /**
   * The Sandbox's Proving Grounds (docs/design/combat.md): a sand ring
   * walled in stone, with the pieces the fluid moves need. High ground with a
   * long slope off it (strike from above, slide down it), a free-standing slam
   * wall (wall kicks, slams), pillars round the edge, warm light. The
   * breakables (barrels, fence, braziers, the pool) are the arena's
   * (sandbox/props.ts), since a reset puts them back.
   */
  private sandboxFloor() {
    const sand = new THREE.MeshStandardMaterial({ color: 0xf2e6cc, roughness: 1, map: sandTexture() });
    const ring = new THREE.MeshStandardMaterial({ color: 0x8a7258, roughness: 1 });
    const stone = this.m.stone;
    const half = this.W / 2;
    // Floor and the fighting ring.
    this.box(sand, this.W, 0.3, this.D, 0, -0.15, 0, 0, true);
    const circle = new THREE.Mesh(new THREE.RingGeometry(9.4, 10, 64), ring);
    circle.rotation.x = -Math.PI / 2;
    circle.position.set(0, 0.012, -2);
    const inner = new THREE.Mesh(new THREE.RingGeometry(2.6, 2.9, 48), ring);
    inner.rotation.x = -Math.PI / 2;
    inner.position.set(0, 0.012, -2);
    this.group.add(circle, inner);
    // Walls and pillars.
    for (const side of [-1, 1]) {
      this.box(stone, 0.8, 3.4, this.D, side * half, 1.7, 0, 0, true);
      this.box(stone, this.W, 3.4, 0.8, 0, 1.7, side * half, 0, true);
      for (let k = -half + 4; k <= half - 4; k += 8.4) {
        this.box(stone, 1.4, 4.6, 1.4, side * (half - 0.4), 2.3, k, 0, true);
        this.box(stone, 1.4, 4.6, 1.4, k, 2.3, side * (half - 0.4), 0, true);
      }
    }
    // High ground: a stone platform in the north-west corner, a long slope down from it.
    const PX = -16, PZ = -18.5, PH = 2.0;
    this.box(stone, 9, PH, 7, PX, PH / 2, PZ, 0, true);
    this.box(ring, 9.2, 0.12, 7.2, PX, PH + 0.06, PZ, 0, false);
    const run = 9.5, len = Math.hypot(run, PH), ang = Math.atan2(PH, run);
    const z0 = PZ + 3.5, zMid = z0 + run / 2;
    const ramp = new THREE.Mesh(worldUV(new THREE.BoxGeometry(6, 0.4, len), this.uvScale), stone);
    ramp.position.set(PX, PH / 2 - 0.2 * Math.cos(ang), zMid);
    ramp.rotation.x = ang;
    ramp.castShadow = ramp.receiveShadow = true;
    this.group.add(ramp);
    this.colliders.push(physics.addBox(this.at(PX, zMid, ramp.position.y), new THREE.Vector3(3, 0.2, len / 2), new THREE.Quaternion().setFromEuler(new THREE.Euler(ang, 0, 0))));
    // Optional terrain practice lane along the south-west wall. The combat
    // ring remains level; these lips exercise the same low-ledge scramble.
    for (const [x, height] of [[-21, .65], [-18, 1.1], [-15, 1.45]]) {
      this.box(stone, 2.4, height, 4, x, height / 2, 17, 0, true);
      this.box(ring, 2.45, .04, 4.05, x, height + .02, 17, 0, false);
    }
    this.inspectProp(-20, 21, 'Terrain practice lane', 'Move toward a low ledge and press Jump to scramble up. Try each height, then drop down or use the gaps. The central ring stays clear for combat.');
    // The slam wall: free-standing, out in the open on the east side.
    this.box(stone, 0.9, 2.8, 8, 17, 1.4, -6, 0, true);
    this.box(ring, 1.1, 0.25, 8.2, 17, 2.9, -6, 0, false);
    // Light: a sky-blue fill and a warm low sun (no shadows; the braziers add their own glow).
    const sun = new THREE.DirectionalLight(0xfff0d8, 2.4);
    sun.position.set(-14, 22, 10);
    sun.target.position.set(0, 0, -2);
    this.group.add(new THREE.HemisphereLight(0xd8ecff, 0x8a7458, 2.6), sun, sun.target);
    // Open sky over the walls: a late-afternoon gradient dome.
    const sky = new THREE.SphereGeometry(140, 24, 12);
    const col: number[] = [];
    const pos = sky.attributes.position as THREE.BufferAttribute;
    const top = new THREE.Color(0x5d8fc8), mid = new THREE.Color(0xbcd2e6), low = new THREE.Color(0xe8d2ae), c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const h = pos.getY(i) / 140;
      if (h > 0.08) c.copy(mid).lerp(top, Math.min(1, (h - 0.08) / 0.6));
      else c.copy(low).lerp(mid, Math.max(0, (h + 0.1) / 0.18));
      col.push(c.r, c.g, c.b);
    }
    sky.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const dome = new THREE.Mesh(sky, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
    dome.renderOrder = -1;
    this.group.add(dome);
  }

  private shell() {
    const { W, D, m } = this;
    // Floor, walls (thick, collide), ceiling planks and beams.
    this.box(m.planks, W, 0.2, D, 0, -0.1, 0, 0, true);
    const wallT = 0.3;
    this.box(m.plaster, W + wallT * 2, H, wallT, 0, H / 2, -D / 2 - wallT / 2, 0, true);
    this.box(m.plaster, wallT, H, D, -W / 2 - wallT / 2, H / 2, 0, 0, true);
    this.box(m.plaster, wallT, H, D, W / 2 + wallT / 2, H / 2, 0, 0, true);
    // Front wall with the door gap in the middle.
    const side = (W - 1.4) / 2;
    this.box(m.plaster, side + wallT, H, wallT, -W / 2 + side / 2 - wallT / 2, H / 2, D / 2 + wallT / 2, 0, true);
    this.box(m.plaster, side + wallT, H, wallT, W / 2 - side / 2 + wallT / 2, H / 2, D / 2 + wallT / 2, 0, true);
    this.box(m.plaster, 1.4, H - 2.3, wallT, 0, 2.3 + (H - 2.3) / 2, D / 2 + wallT / 2);
    // The door itself (closed behind you) and its frame.
    this.box(m.planks, 1.3, 2.3, 0.08, 0, 1.15, D / 2 + 0.2, 0, true);
    this.box(m.timber, 1.7, 0.18, 0.34, 0, 2.38, D / 2 + 0.05);
    this.box(m.planks, W + 0.6, 0.12, D + 0.6, 0, H + 0.06, 0);
    // Beams across, posts in the walls.
    const beams = Math.max(2, Math.round(D / 2.2));
    for (let i = 0; i < beams; i++) this.box(m.timber, W, 0.22, 0.24, 0, H - 0.15, -D / 2 + (D * (i + 0.5)) / beams);
    for (const sx of [-1, 1]) for (let i = 0; i <= 2; i++) this.box(m.timber, 0.2, H, 0.22, sx * (W / 2 - 0.02), H / 2, -D / 2 + (D * i) / 2);
    this.box(m.timber, W, 0.18, 0.2, 0, 0.09, -D / 2 + 0.08); // skirting
    // Windows on the side walls: warm light from outside.
    for (const sx of [-1, 1]) {
      for (const f of [-0.25, 0.2]) {
        // (The sunny side's glass glows with the day instead: windowLight.)
        if (sx > 0) {
          const win = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.0), this.windowMat);
          win.position.set(sx * (W / 2 - 0.01), 1.75, D * f);
          win.rotation.y = -sx * Math.PI / 2;
          this.group.add(win);
        }
        this.box(m.timber, 0.12, 1.2, 1.1, sx * (W / 2 - 0.03), 1.75, D * f);
        this.box(m.timber, 0.12, 0.1, 1.0, sx * (W / 2 - 0.05), 1.75, D * f);
      }
    }
    // Sun through the windows on one side: light, shadow and a shaft you can see.
    for (const f of [-0.25, 0.2]) this.windowLight(-(W / 2 - 0.01), 1.75, D * f, 1, 0.9, 1.0);
    this.grime();
    // A low fill so corners aren't black (the sun through the windows does the rest).
    this.wants.push({ pos: this.at(0, 0, H - 0.6), color: 0xffe2b8, intensity: 1.1, distance: Math.max(W, D) * 1.6, decay: 1.6, fire: false });
  }

  /**
   * Sunlight through a window (in the room's frame; `inward` is +1 when the
   * room lies toward +x of the window's wall): a spot light just inside the
   * glass, projecting the panes (its cookie) and casting real shadows from the
   * furniture; a soft visible shaft from the glass to the floor; dust in it.
   */
  private windowLight(wx: number, wy: number, wz: number, inward: number, ww: number, wh: number) {
    const light = new THREE.SpotLight(0xffd9a6, 0, 14, 0.5, 0.45, 1.1);
    light.position.set(wx + inward * 0.32, wy + wh * 0.35, wz);
    light.target.position.set(wx + inward * 3.4, 0, wz + 0.5);
    light.map = windowCookie();
    light.castShadow = true;
    light.shadow.mapSize.set(512, 512);
    light.shadow.bias = -0.0006;
    light.shadow.normalBias = 0.02;
    light.shadow.camera.near = 0.2;
    light.shadow.camera.far = 14;
    this.group.add(light, light.target);
    // The shaft: from the glass down to where the light lands on the floor.
    const src = light.position;
    const corners = [
      [wy + wh / 2, wz - ww / 2],
      [wy + wh / 2, wz + ww / 2],
      [wy - wh / 2, wz + ww / 2],
      [wy - wh / 2, wz - ww / 2],
    ].map(([y, z]) => new THREE.Vector3(wx + inward * 0.04, y, z));
    // Floor points: the sun's slope from each corner of the glass (along the spot's axis).
    const axis = light.target.position.clone().sub(src).normalize();
    const floor = corners.map((c) => c.clone().addScaledVector(axis, (c.y - 0.02) / -axis.y));
    const pos: number[] = [], uv: number[] = [];
    const quad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) => {
      for (const [p, u, v] of [[a, 0, 0], [b, 1, 0], [c, 1, 1], [a, 0, 0], [c, 1, 1], [d, 0, 1]] as [THREE.Vector3, number, number][]) {
        pos.push(p.x, p.y, p.z);
        uv.push(u, v);
      }
    };
    for (let i = 0; i < 4; i++) quad(corners[i], corners[(i + 1) % 4], floor[(i + 1) % 4], floor[i]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    const beam = new THREE.ShaderMaterial({
      uniforms: { uI: { value: 0 }, uT: { value: 0 } },
      vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vW;
        void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
          vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz);
          gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform float uI, uT; varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vW;
        float h(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
        void main() {
          float edge = pow(abs(dot(normalize(vN), vV)), 1.6);
          float along = 1.0 - smoothstep(0.15, 1.0, vUv.y);
          float side = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
          float dust = 0.75 + 0.25 * sin(vW.y * 7.0 + uT * 0.6 + vW.z * 3.0) * sin(vW.x * 5.0 - uT * 0.4);
          gl_FragColor = vec4(vec3(1.0, 0.86, 0.62) * edge * along * side * dust * uI * 0.3, 1.0);
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(g, beam);
    mesh.renderOrder = 5;
    this.group.add(mesh);
    // The glass itself, bright with the day outside (it blooms), over the painted window.
    const glass = new THREE.MeshBasicMaterial({ map: windowCookie(), color: 0xfff1d8, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(ww * 1.45, wh * 1.3), glass);
    pane.position.set(wx + inward * 0.02, wy, wz);
    pane.rotation.y = inward > 0 ? Math.PI / 2 : -Math.PI / 2;
    this.group.add(pane);
    this.sunBeams.push({ light, beam, base: 95, glass });
    // Dust: one cloud of motes for all the room's beams, drifting in their box.
    const box = new THREE.Box3().setFromPoints([...corners, ...floor]);
    if (!this.motes) {
      const n = 160;
      const p = new Float32Array(n * 3), vel = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        p[i * 3] = box.min.x + this.rnd() * (box.max.x - box.min.x);
        p[i * 3 + 1] = box.min.y + this.rnd() * (box.max.y - box.min.y);
        p[i * 3 + 2] = box.min.z + this.rnd() * (box.max.z - box.min.z);
        vel[i * 3] = (this.rnd() - 0.5) * 0.04;
        vel[i * 3 + 1] = (this.rnd() - 0.6) * 0.03;
        vel[i * 3 + 2] = (this.rnd() - 0.5) * 0.04;
      }
      const pg = new THREE.BufferGeometry();
      pg.setAttribute('position', new THREE.BufferAttribute(p, 3));
      const mat = new THREE.PointsMaterial({ color: 0xffe6b8, size: 0.018, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
      const points = new THREE.Points(pg, mat);
      points.frustumCulled = false;
      this.group.add(points);
      this.motes = { points, mat, box, vel };
    } else this.motes.box.union(box);
  }

  /** Grime on the floor: mud tracked in from the door, a scatter of straw, old stains. */
  private grime() {
    const { W, D } = this;
    const tex = grimeAtlas();
    const decal = (cell: number, x: number, z: number, w: number, d: number, rot: number, alpha = 1) => {
      const t = tex.clone();
      t.repeat.set(0.5, 0.5);
      t.offset.set((cell % 2) * 0.5, Math.floor(cell / 2) * 0.5);
      t.needsUpdate = true;
      const m = new THREE.MeshStandardMaterial({ map: t, transparent: true, opacity: alpha, depthWrite: false, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      m.userData.styleSoftness = 0;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), m);
      mesh.position.set(x, 0.012, z);
      mesh.rotation.y = rot;
      mesh.receiveShadow = true;
      this.group.add(mesh);
    };
    // Mud tracked in from the door, fading into the room.
    decal(0, 0, D / 2 - 0.9, 1.6, 1.6, 0, 0.85);
    decal(0, 0.2, D / 2 - 2.1, 1.2, 1.2, 0.5, 0.45);
    // Straw and old stains about the room.
    for (let i = 0; i < 4; i++) decal(1, (this.rnd() - 0.5) * (W - 1.6), (this.rnd() - 0.5) * (D - 1.6), 1 + this.rnd(), 1 + this.rnd(), this.rnd() * 6, 0.8);
    for (let i = 0; i < 3; i++) decal(2, (this.rnd() - 0.5) * (W - 1.4), (this.rnd() - 0.5) * (D - 1.4), 0.9 + this.rnd() * 0.8, 0.9 + this.rnd() * 0.8, this.rnd() * 6, 0.6);
    // Dust gathered along the walls.
    decal(3, -W / 2 + 0.35, 0, 0.7, D * 0.9, 0, 0.7);
    decal(3, W / 2 - 0.35, 0, 0.7, D * 0.9, Math.PI, 0.7);
  }

  /** The capital's great rooms: a stone floor, tall marble walls with gilded pilasters, high windows. */
  private grandShell() {
    const { W, D } = this;
    const g = grandMats(this.m);
    const GH = this.kind === 'library' ? 6.6 : 8.2;
    const wallT = 0.5;
    this.box(g.floor, W, 0.2, D, 0, -0.1, 0, 0, true);
    // A border of darker stone round the floor.
    for (const sx of [-1, 1]) this.box(g.floorDark, 0.8, 0.02, D, sx * (W / 2 - 0.4), 0.01, 0);
    this.box(g.wall, W + wallT * 2, GH, wallT, 0, GH / 2, -D / 2 - wallT / 2, 0, true);
    for (const sx of [-1, 1]) this.box(g.wall, wallT, GH, D, sx * (W / 2 + wallT / 2), GH / 2, 0, 0, true);
    const gap = 2.6, side = (W - gap) / 2;
    for (const sx of [-1, 1]) this.box(g.wall, side + wallT, GH, wallT, sx * (W / 2 - side / 2 + wallT / 2), GH / 2, D / 2 + wallT / 2, 0, true);
    this.box(g.wall, gap, GH - 4.2, wallT, 0, 4.2 + (GH - 4.2) / 2, D / 2 + wallT / 2);
    this.box(this.m.planks, 2.5, 4.2, 0.1, 0, 2.1, D / 2 + 0.3, 0, true);
    this.box(g.gold, 3.0, 0.3, 0.6, 0, 4.35, D / 2 + 0.1);
    for (const sx of [-1, 1]) this.box(g.gold, 0.25, 4.2, 0.6, sx * 1.4, 2.1, D / 2 + 0.1);
    // The ceiling: coffers framed in gold.
    this.box(g.wall, W + 1, 0.3, D + 1, 0, GH + 0.15, 0);
    const rows = Math.max(2, Math.round(D / 4));
    for (let i = 1; i < rows; i++) this.box(g.gold, W, 0.25, 0.3, 0, GH - 0.12, -D / 2 + (D * i) / rows);
    for (const sx of [-1, 1]) this.box(g.gold, 0.3, 0.25, D, sx * W / 4, GH - 0.12, 0);
    // Pilasters with gilded capitals, tall windows between them.
    const bays = Math.max(3, Math.round(D / 4.2));
    for (let i = 0; i <= bays; i++) {
      const z = -D / 2 + (D * i) / bays;
      for (const sx of [-1, 1]) {
        this.box(g.wall, 0.7, GH, 0.5, sx * (W / 2 - 0.2), GH / 2, z);
        this.box(g.gold, 0.9, 0.35, 0.65, sx * (W / 2 - 0.25), GH - 0.6, z);
        this.box(g.floorDark, 0.9, 0.5, 0.65, sx * (W / 2 - 0.25), 0.25, z);
      }
      if (i === bays) continue;
      const zm = -D / 2 + (D * (i + 0.5)) / bays;
      for (const sx of [-1, 1]) {
        const win = new THREE.Mesh(new THREE.PlaneGeometry(1.5, GH * 0.5), this.windowMat);
        win.position.set(sx * (W / 2 - 0.01), GH * 0.52, zm);
        win.rotation.y = -sx * Math.PI / 2;
        this.group.add(win);
        if (i % 2 === 0) this.sconce(sx * (W / 2 - 0.05), 2.6, zm, sx > 0 ? -Math.PI / 2 : Math.PI / 2);
      }
    }
    this.wants.push({ pos: this.at(0, 0, GH - 1), color: 0xfff0d8, intensity: 6, distance: Math.max(W, D) * 1.8, decay: 1.2, fire: false });
    this.wants.push({ pos: this.at(0, -D / 3, GH - 1.5), color: 0xffe0b0, intensity: 4, distance: Math.max(W, D), decay: 1.3, fire: false });
  }


  /**
   * The Sunborn palace in Ghagrabba: an entrance hall of columns, the throne
   * room at the heart, and four chambers off it (the Queen's bedchamber, the
   * Prince's quarters, the royal dining hall and the treasury), with the
   * walled garden and its pool behind the throne.
   */
  private palace() {
    const { W, D } = this;
    const p = palaceMats(this.m);
    const GH = 7.2, T = 0.6;
    const back = -D / 2;
    // Floor, ceiling, outer walls (the front wall keeps the doorway).
    this.box(p.floor, W, 0.2, D, 0, -0.1, 0, 0, true);
    this.box(p.wall, W + 1, 0.3, D + 1, 0, GH + 0.15, 0);
    this.box(p.wall, W + T * 2, GH, T, 0, GH / 2, back - T / 2, 0, true);
    for (const sx of [-1, 1]) this.box(p.wall, T, GH, D, sx * (W / 2 + T / 2), GH / 2, 0, 0, true);
    const gap = 3.2, side = (W - gap) / 2;
    for (const sx of [-1, 1]) this.box(p.wall, side + T, GH, T, sx * (W / 2 - side / 2 + T / 2), GH / 2, D / 2 + T / 2, 0, true);
    this.box(p.wall, gap, GH - 4.4, T, 0, 4.4 + (GH - 4.4) / 2, D / 2 + T / 2);
    this.box(p.gold, gap + 0.6, 0.35, 0.7, 0, 4.55, D / 2 + 0.1);
    // Interior walls, each a run with doorways cut into it.
    const run = (x0: number, z0: number, x1: number, z1: number, gaps: [number, number][]) => {
      const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
      const a0 = alongX ? Math.min(x0, x1) : Math.min(z0, z1), a1 = alongX ? Math.max(x0, x1) : Math.max(z0, z1);
      const cuts = gaps.map(([c, w]) => [c - w / 2, c + w / 2]).sort((a, b) => a[0] - b[0]);
      let s = a0;
      const seg = (from: number, to: number) => {
        if (to - from < 0.05) return;
        const mid = (from + to) / 2, len = to - from;
        if (alongX) this.box(p.wall, len, GH, T, mid, GH / 2, z0, 0, true);
        else this.box(p.wall, T, GH, len, x0, GH / 2, mid, 0, true);
      };
      for (const [c0, c1] of cuts) {
        seg(s, c0);
        // A lintel over each doorway, gilded.
        const mid = (c0 + c1) / 2, w = c1 - c0;
        if (alongX) {
          this.box(p.wall, w, GH - 4, T, mid, 4 + (GH - 4) / 2, z0);
          this.box(p.gold, w + 0.3, 0.3, T + 0.1, mid, 4.1, z0);
        } else {
          this.box(p.wall, T, GH - 4, w, x0, 4 + (GH - 4) / 2, mid);
          this.box(p.gold, T + 0.1, 0.3, w + 0.3, x0, 4.1, mid);
        }
        s = c1;
      }
      seg(s, a1);
    };
    const IX = 8, ZH = 10, ZB = -8; // inner wall x, hall/throne line, throne/back line
    // Throne room sides, with doorways to the four chambers.
    for (const sx of [-1, 1]) run(sx * IX, back, sx * IX, ZH, [[1, 2.6], [-15, 2.6]]);
    // Hall front: the chambers close off from the entrance hall; the throne room opens wide.
    for (const sx of [-1, 1]) run(sx * W / 2, ZH, sx * IX, ZH, [[sx * (W / 2 + IX) / 2, 2.4]]);
    // Behind the throne: two doors through to the garden.
    run(-IX, ZB, IX, ZB, [[-5.2, 2.4], [5.2, 2.4]]);
    // Between front and back chambers.
    for (const sx of [-1, 1]) run(sx * W / 2, ZB, sx * IX, ZB, []);

    // ---- entrance hall: columns and a carpet to the throne ----
    for (const z of [ZH + 3, ZH + 7.5, ZH + 12]) for (const sx of [-1, 1]) {
      this.cyl(p.column, 0.55, GH, sx * 5, GH / 2, z, true, 14);
      this.box(p.gold, 1.4, 0.4, 1.4, sx * 5, GH - 0.3, z);
      this.box(p.floorDark, 1.4, 0.5, 1.4, sx * 5, 0.25, z);
    }
    this.box(p.teal, 3.4, 0.03, D / 2 - 2, 0, 0.015, (D / 2 + ZB) / 2 + 2);
    for (const sx of [-1, 1]) this.box(p.gold, 0.14, 0.031, D / 2 - 2, sx * 1.77, 0.016, (D / 2 + ZB) / 2 + 2);
    for (const sx of [-1, 1]) {
      this.brazier(sx * 3.2, D / 2 - 3);
      this.statue(sx * (W / 2 - 1.6), ZH + 5, -sx * Math.PI / 2, p);
      this.statue(sx * (W / 2 - 1.6), ZH + 10.5, -sx * Math.PI / 2, p);
    }
    this.spots.guardL = { pos: this.at(-2.6, D / 2 - 2.2), yaw: Math.PI, seated: false };
    this.spots.guardR = { pos: this.at(2.6, D / 2 - 2.2), yaw: Math.PI, seated: false };
    this.spots.herald = { pos: this.at(-3.2, ZH + 1.2), yaw: Math.PI * 0.9, seated: false };

    // ---- the throne room ----
    for (let k = 0; k < 3; k++) this.box(k === 2 ? p.teal : p.floorDark, 9 - k * 1.8, 0.3, 4.6 - k * 0.9, 0, 0.15 + k * 0.3, ZB + 2.4 - k * 0.4, 0, true);
    const dy = 0.9;
    this.box(p.gold, 1.6, 0.55, 1.2, 0, dy + 0.27, ZB + 1.5, 0, true);
    this.box(p.teal, 1.4, 0.12, 1.0, 0, dy + 0.6, ZB + 1.55);
    this.box(p.gold, 1.7, 3.2, 0.3, 0, dy + 1.6, ZB + 0.9, 0, true);
    const sun = new THREE.Mesh(new THREE.CircleGeometry(1.5, 32), p.sun);
    sun.position.set(0, 5.4, ZB + 0.33 - T / 2 + 0.6);
    this.group.add(sun);
    for (const sx of [-1, 1]) {
      this.box(p.gold, 0.2, 0.45, 1.0, sx * 0.78, dy + 0.8, ZB + 1.5);
      this.box(p.teal, 1.5, 5.6, 0.05, sx * 3.6, 3.6, ZB + 0.36);
      this.brazier(sx * 5.6, ZB + 3.6);
      for (const z of [ZB + 6, ZB + 11]) this.cyl(p.column, 0.45, GH, sx * 6.3, GH / 2, z, true, 14);
    }
    this.spots.throne = { pos: this.at(0, ZB + 1.65, dy), yaw: 0, seated: true };
    this.spots.vizier = { pos: this.at(-2.3, ZB + 3.4, 0.6), yaw: Math.PI * 0.15, seated: false };
    this.spots.consort = { pos: this.at(2.3, ZB + 3.4, 0.6), yaw: -Math.PI * 0.15, seated: false };
    this.spots.court1 = { pos: this.at(-4.6, ZB + 8), yaw: Math.PI / 2, seated: false };
    this.spots.court2 = { pos: this.at(4.6, ZB + 8.5), yaw: -Math.PI / 2, seated: false };
    this.keeperSpot = this.spots.throne;
    this.inspectProp(3.2, ZB + 5, 'Inspect the Sun Throne', 'Gold beaten over black stone older than the city. The sun disc behind it is polished every dawn so the first light through the high windows strikes it and fills the room.');

    // ---- the Queen's bedchamber (front left) ----
    const QX = -(W / 2 + IX) / 2;
    this.box(p.teal, 6, 0.03, 7, QX, 0.015, 1);
    this.bed(QX - 1.5, ZB + 1.8, 0);
    this.bed(QX + 1.0, ZB + 1.8, 0);
    this.box(p.gold, 5.4, 3.2, 0.12, QX - 0.25, 3.2, ZB + 0.5);
    this.shelf(-W / 2 + 0.35, 3, Math.PI / 2, 2.6, 'cloth');
    this.table(QX + 2.4, 6.5, 1.4, 0.8);
    this.seat(QX + 2.4, 7.4, Math.PI);
    this.spots.queenMother = { pos: this.at(QX + 2.4, 7.4), yaw: Math.PI, seated: true };
    this.inspectProp(QX - 1, 6, 'Inspect the Queen\'s chamber', 'Sun-silk hangings, a bed wide enough for a family, and a writing desk covered in the Vizier\'s reports — each one annotated in the Queen\'s small, furious hand.');

    // ---- the Prince's quarters (front right) ----
    const PX = (W / 2 + IX) / 2;
    this.bed(PX + 2, ZB + 1.8, 0);
    this.shelf(W / 2 - 0.35, 3, -Math.PI / 2, 2.6, 'weapons');
    this.rug(PX - 1, 3, 3.2, 2.4);
    this.dummy(PX - 1, 5.5);
    this.table(PX - 2, 0, 1.2, 0.8);
    this.spots.prince = { pos: this.at(PX - 1.2, 2), yaw: -Math.PI * 0.6, seated: false };
    this.spots.princess = { pos: this.at(PX + 1.4, 6.5), yaw: Math.PI, seated: false };
    this.inspectProp(PX + 1, -2, 'Inspect the Prince\'s quarters', 'Practice blades, a battered dummy, maps of the deep dunes covered in notes. Someone here wants very badly to leave the city.');

    // ---- the royal dining hall (back left) ----
    const DZ = (back + ZB) / 2;
    this.table(QX, DZ, 2.2, 7, Math.PI / 2);
    this.table(QX, DZ, 1.2, 6, Math.PI / 2);
    for (let i = 0; i < 4; i++) {
      for (const sx of [-1, 1]) this.seat(QX + sx * 1.6, DZ - 2.4 + i * 1.6, -sx * Math.PI / 2);
    }
    this.spots.diner = { pos: this.at(QX - 1.6, DZ - 0.8), yaw: Math.PI / 2, seated: true };
    this.spots.servant = { pos: this.at(QX + 2.8, DZ + 3), yaw: -Math.PI / 2, seated: false };
    this.shelf(-W / 2 + 0.35, DZ, Math.PI / 2, 3, 'jars');

    // ---- the treasury (back right) ----
    for (let i = 0; i < 9; i++) {
      const x = PX - 3 + (i % 3) * 2.4, z = DZ - 3 + Math.floor(i / 3) * 2.4;
      const pile = new THREE.Mesh(new THREE.ConeGeometry(0.7 + (i % 2) * 0.3, 0.6 + (i % 3) * 0.2, 9), p.gold);
      pile.position.set(x, 0.3, z);
      this.group.add(pile);
      this.crate(x + 0.9, z + 0.6, 0.6);
    }
    this.spots.treasurer = { pos: this.at(PX, DZ + 3.5), yaw: Math.PI, seated: false };
    this.inspectProp(PX, DZ, 'Inspect the treasury', 'Gold in heaps, more than all of Elder Glen has seen in a century. Most of it, the ledger says, came from scrap the scavengers sold to the city at a tenth of its worth.');

    // ---- the walled garden behind the throne ----
    const GZ = (back + ZB) / 2;
    const pool = new THREE.Mesh(new THREE.BoxGeometry(6, 0.1, 6), sharedMats().water);
    pool.position.set(0, 0.06, GZ);
    this.group.add(pool);
    for (const [sx, sz] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) this.box(p.floorDark, sz ? 6.6 : 0.3, 0.35, sx ? 6.6 : 0.3, sx * 3.15, 0.17, GZ + sz * 3.15, 0, true);
    for (const [x, z] of [[-6, back + 2], [6, back + 2], [-6, ZB - 2], [6, ZB - 2]]) this.palm(x, z, p);
    this.spots.garden = { pos: this.at(-3.8, GZ + 1), yaw: Math.PI / 2, seated: false };
    this.spots.garden2 = { pos: this.at(3.8, GZ - 1.5), yaw: -Math.PI / 2, seated: false };

    // Light: the throne room, the hall and each chamber.
    this.wants.push({ pos: this.at(0, ZB + 5, GH - 1), color: 0xffe2b0, intensity: 7, distance: 26, decay: 1.2, fire: false });
    this.wants.push({ pos: this.at(0, ZH + 7, GH - 1), color: 0xfff0d8, intensity: 5, distance: 22, decay: 1.2, fire: false });
    this.wants.push({ pos: this.at(QX, 1, GH - 1.5), color: 0xffd8a0, intensity: 3.5, distance: 14, decay: 1.4, fire: false });
    this.wants.push({ pos: this.at(PX, 1, GH - 1.5), color: 0xffd8a0, intensity: 3.5, distance: 14, decay: 1.4, fire: false });
    this.wants.push({ pos: this.at(0, GZ, GH - 1), color: 0xfff6e0, intensity: 4, distance: 18, decay: 1.3, fire: false });
  }

  /**
   * The sanctum under the Gravewood pedestal: a long, black-stone hall of
   * pillars lit by cursed fire, a dais at the far end, and a chest behind it.
   */
  private sanctum() {
    const { W, D } = this;
    const tint = (src: THREE.Material, r: number, g: number, b: number) => {
      const c = (src as THREE.MeshStandardMaterial).clone();
      c.color.setRGB(r, g, b);
      return c;
    };
    const floor = tint(this.m.stone, 0.32, 0.3, 0.36), wall = tint(this.m.stone, 0.38, 0.35, 0.42), dark = tint(this.m.stone, 0.18, 0.16, 0.22);
    const curse = new THREE.MeshBasicMaterial({ color: 0xa050ff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
    const GH = 10, T = 0.8, back = -D / 2;
    this.box(floor, W, 0.2, D, 0, -0.1, 0, 0, true);
    this.box(dark, W + 2, 0.4, D + 2, 0, GH + 0.2, 0);
    this.box(wall, W + T * 2, GH, T, 0, GH / 2, back - T / 2, 0, true);
    this.box(wall, W + T * 2, GH, T, 0, GH / 2, D / 2 + T / 2, 0, true);
    for (const sx of [-1, 1]) this.box(wall, T, GH, D, sx * (W / 2 + T / 2), GH / 2, 0, 0, true);
    // The stair you came down, set into the front wall.
    for (let k = 0; k < 6; k++) this.box(dark, 3, 0.3, 0.6, 0, 0.15 + k * 0.3, D / 2 - 0.3 - k * 0.0, 0);
    // A black runner down the hall, edged in faint violet.
    this.box(dark, 3.6, 0.03, D - 8, 0, 0.015, 0);
    for (const sx of [-1, 1]) {
      const edge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.02, D - 8), curse);
      edge.position.set(sx * 1.85, 0.04, 0);
      this.group.add(edge);
    }
    // Two rows of great pillars.
    for (let z = back + 10; z < D / 2 - 4; z += 7) for (const sx of [-1, 1]) {
      this.cyl(wall, 0.85, GH, sx * (W / 2 - 4), GH / 2, z, true, 12);
      this.box(dark, 2.2, 0.6, 2.2, sx * (W / 2 - 4), 0.3, z);
      this.box(dark, 2.2, 0.6, 2.2, sx * (W / 2 - 4), GH - 0.3, z);
      if ((z - back) % 14 < 7) {
        this.brazier(sx * (W / 2 - 1.6), z);
        const flame = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.1, 8), curse);
        flame.position.set(sx * (W / 2 - 1.6), 1.7, z);
        this.group.add(flame);
        this.flames.push(flame);
      }
    }
    // The dais, and the chest behind it.
    for (let k = 0; k < 3; k++) this.box(k === 2 ? dark : floor, 12 - k * 2.5, 0.3, 8 - k * 1.6, 0, 0.15 + k * 0.3, back + 7 - k * 0.6, 0, true);
    const sigil = new THREE.Mesh(new THREE.RingGeometry(2.2, 2.6, 40), curse);
    sigil.rotation.x = -Math.PI / 2;
    sigil.position.set(0, 0.06, back + 18);
    this.group.add(sigil);
    this.spots.boss = { pos: this.at(0, back + 18), yaw: 0, seated: false };
    this.spots.chest = { pos: this.at(0, back + 4, 0.9), yaw: 0, seated: false };
    this.wants.push({ pos: this.at(0, back + 10, GH - 2), color: 0xa060ff, intensity: 6, distance: 34, decay: 1.2, fire: false });
    this.wants.push({ pos: this.at(0, 0, GH - 2), color: 0x8070c0, intensity: 3.5, distance: 30, decay: 1.3, fire: false });
    this.wants.push({ pos: this.at(0, D / 2 - 8, GH - 2), color: 0x9080d0, intensity: 3, distance: 24, decay: 1.4, fire: false });
  }

  private statue(x: number, z: number, ry: number, p: ReturnType<typeof palaceMats>) {
    this.box(p.floorDark, 1.2, 0.8, 1.2, x, 0.4, z, ry, true);
    this.cyl(p.column, 0.32, 2.6, x, 2.1, z, false, 10);
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.1, 4), p.gold);
    head.position.set(x, 3.95, z);
    head.rotation.y = ry + Math.PI / 4;
    this.group.add(head);
  }

  private palm(x: number, z: number, p: ReturnType<typeof palaceMats>) {
    this.cyl(this.m.timber, 0.18, 4.6, x, 2.3, z, true, 8);
    for (let i = 0; i < 7; i++) {
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.35, 2.4, 4), p.leaf);
      const a = (i / 7) * Math.PI * 2;
      leaf.position.set(x + Math.cos(a) * 0.9, 4.5, z + Math.sin(a) * 0.9);
      leaf.rotation.set(Math.sin(a) * 1.2, 0, -Math.cos(a) * 1.2);
      this.group.add(leaf);
    }
  }

  private dummy(x: number, z: number) {
    this.cyl(this.m.timber, 0.08, 1.8, x, 0.9, z, true, 8);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.9, 10), sharedMats().cloth[4]);
    body.position.set(x, 1.4, z);
    this.group.add(body);
    this.cyl(this.m.timber, 0.05, 1.3, x, 1.6, z, false, 6).rotation.z = Math.PI / 2;
  }

  /** Book-lined cases (one painted texture of spines) against a wall. */
  private bookcase(x: number, z: number, ry: number, w: number, h: number) {
    const g = grandMats(this.m);
    this.box(this.m.timber, w, h, 0.5, x, h / 2, z, ry, true);
    const geo = new THREE.PlaneGeometry(w - 0.2, h - 0.3);
    const uv = geo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w / 2), uv.getY(i) * (h / 2.2));
    const front = new THREE.Mesh(geo, g.spines);
    front.position.set(x + Math.sin(ry) * 0.26, h / 2, z + Math.cos(ry) * 0.26);
    front.rotation.y = ry;
    this.group.add(front);
    this.box(g.gold, w + 0.1, 0.12, 0.6, x, h + 0.06, z, ry);
  }

  /** Borrow what the pool can spare: the fire first, then the fill. */
  private lightUp() {
    if (!this.lender) return;
    this.wants.sort((a, b) => Number(b.fire) - Number(a.fire));
    for (const w of this.wants) {
      const l = this.lender.borrowLight(this);
      if (!l) break;
      l.position.copy(w.pos);
      l.color.set(w.color);
      l.intensity = w.intensity;
      l.distance = w.distance;
      l.decay = w.decay;
      this.borrowed.push(l);
      if (w.fire && this.fire) this.fire.light = l;
    }
  }

  private hearth(x: number, z: number, ry: number, forge = false) {
    const { m } = this;
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    this.group.add(g);
    const add = (mesh: THREE.Mesh) => ((mesh.castShadow = mesh.receiveShadow = true), g.add(mesh), mesh);
    const stone = (w: number, h: number, d: number, px: number, py: number, pz: number) => {
      const b = add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m.stone));
      b.position.set(px, py, pz);
    };
    stone(2.0, 1.1, 0.9, 0, 0.55, 0);
    stone(0.4, 1.5, 0.9, -0.8, 1.85, 0);
    stone(0.4, 1.5, 0.9, 0.8, 1.85, 0);
    stone(2.2, 0.35, 1.0, 0, 2.6, 0.05);
    stone(1.2, 0.8, 0.7, 0, 3.0, -0.1);
    const coals = forge ? sharedMats().forge : sharedMats().coals;
    const fireMesh = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.18, 0.5), coals);
    fireMesh.position.set(0, 1.2, 0.05);
    g.add(fireMesh);
    for (let i = 0; i < 3; i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.8, 6), m.timber);
      log.rotation.z = Math.PI / 2;
      log.rotation.y = (i - 1) * 0.5;
      log.position.set(0, 1.26, 0.05);
      g.add(log);
    }
    const lp = new THREE.Vector3(0, 1.7, 0.9).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry);
    this.wants.push({ pos: this.at(x + lp.x, z + lp.z, lp.y), color: 0xff9a4a, intensity: forge ? 12 : 8, distance: 11, decay: 1.4, fire: true });
    this.fire = { light: null, mat: coals };
    this.colliders.push(physics.addBox(this.at(x, z, 1.5), new THREE.Vector3(1.1, 1.5, 0.6), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0))));
  }

  private table(x: number, z: number, w: number, d: number, ry = 0) {
    const { m } = this;
    this.box(m.planks, w, 0.08, d, x, 0.78, z, ry, false);
    const c = Math.cos(ry), s = Math.sin(ry);
    for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const ox = lx * (w / 2 - 0.1), oz = lz * (d / 2 - 0.1);
      this.box(m.timber, 0.08, 0.74, 0.08, x + ox * c + oz * s, 0.37, z - ox * s + oz * c);
    }
    this.colliders.push(physics.addBox(this.at(x, z, 0.4), new THREE.Vector3(w / 2, 0.4, d / 2), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0))));
    // A few things on top.
    for (let i = 0; i < 2 + Math.floor(this.rnd() * 3); i++) {
      const px = x + (this.rnd() - 0.5) * (w - 0.3), pz = z + (this.rnd() - 0.5) * (d - 0.3);
      if (this.rnd() < 0.5) this.cyl(this.cloth[Math.floor(this.rnd() * 5)], 0.06, 0.16, px, 0.9, pz, false, 8);
      else this.cyl(this.m.stone, 0.1, 0.04, px, 0.84, pz, false, 10);
    }
  }

  private bench(x: number, z: number, len: number, ry: number) {
    const { m } = this;
    this.box(m.planks, len, 0.07, 0.34, x, 0.46, z, ry);
    const c = Math.cos(ry), s = Math.sin(ry);
    for (const lx of [-1, 1]) {
      const ox = lx * (len / 2 - 0.15);
      this.box(m.timber, 0.07, 0.43, 0.3, x + ox * c, 0.215, z - ox * s, ry);
    }
  }

  private bed(x: number, z: number, ry: number) {
    const { m } = this;
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    this.group.add(g);
    const part = (mat: THREE.Material, w: number, h: number, d: number, px: number, py: number, pz: number) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      b.position.set(px, py, pz);
      b.castShadow = b.receiveShadow = true;
      g.add(b);
    };
    part(m.timber, 1.1, 0.35, 2.1, 0, 0.18, 0);
    part(m.timber, 1.2, 0.9, 0.1, 0, 0.45, -1.05);
    part(new THREE.MeshStandardMaterial({ color: 0xe8dfc8, roughness: 1 }), 1.0, 0.16, 1.95, 0, 0.43, 0.02);
    part(this.cloth[Math.floor(this.rnd() * 5)], 1.04, 0.1, 1.3, 0, 0.53, 0.35);
    part(new THREE.MeshStandardMaterial({ color: 0xf2ecdc, roughness: 1 }), 0.7, 0.12, 0.35, 0, 0.56, -0.75);
    this.colliders.push(physics.addBox(this.at(x, z, 0.3), new THREE.Vector3(0.6, 0.3, 1.1), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0))));
  }

  private shelf(x: number, z: number, ry: number, w: number, goods: 'jars' | 'bread' | 'cloth' | 'books' | 'weapons') {
    const { m } = this;
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    this.group.add(g);
    const part = (mat: THREE.Material, bw: number, h: number, d: number, px: number, py: number, pz: number) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(bw, h, d), mat);
      b.position.set(px, py, pz);
      b.castShadow = b.receiveShadow = true;
      g.add(b);
      return b;
    };
    part(m.timber, w, 2.2, 0.06, 0, 1.1, -0.2);
    for (const sx of [-1, 1]) part(m.timber, 0.08, 2.2, 0.45, sx * (w / 2), 1.1, 0);
    const colours = goods === 'bread' ? [0xc8904a, 0xb07838, 0xd8a868] : goods === 'cloth' ? [0x8a2f2a, 0x2f5f9a, 0x3f6f34, 0xc9b27a] : goods === 'books' ? [0x6a2a1e, 0x2a3f6a, 0x3a5a2a, 0x7a5a2a] : [0x3a7a5a, 0x7a3a2a, 0x3a4a8a, 0xb8a040, 0x6a3a7a];
    for (const y of [0.35, 0.95, 1.55, 2.1]) {
      part(m.planks, w - 0.1, 0.05, 0.42, 0, y - 0.03, 0);
      if (goods === 'weapons') continue;
      let px = -w / 2 + 0.2;
      while (px < w / 2 - 0.2) {
        const col = new THREE.MeshStandardMaterial({ color: colours[Math.floor(this.rnd() * colours.length)], roughness: goods === 'jars' ? 0.35 : 0.9 });
        if (goods === 'jars') {
          const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.2 + this.rnd() * 0.1, 10), col);
          jar.position.set(px, y + 0.12, (this.rnd() - 0.5) * 0.15);
          g.add(jar);
          px += 0.2 + this.rnd() * 0.1;
        } else if (goods === 'books') {
          const hgt = 0.22 + this.rnd() * 0.08;
          part(col, 0.06, hgt, 0.28, px, y + hgt / 2, 0);
          px += 0.07;
        } else {
          const s = goods === 'bread' ? 0.18 : 0.26;
          part(col, s, s * 0.6, 0.3, px, y + s * 0.3, 0);
          px += s + 0.06;
        }
      }
    }
    if (goods === 'weapons') {
      for (let i = 0; i < Math.floor(w / 0.35); i++) {
        const blade = part(new THREE.MeshStandardMaterial({ color: 0xc8ccd4, metalness: 0.8, roughness: 0.3 }), 0.06, 1.1, 0.02, -w / 2 + 0.25 + i * 0.35, 1.2, 0.05);
        blade.rotation.z = 0.05;
        part(m.timber, 0.25, 0.05, 0.05, -w / 2 + 0.25 + i * 0.35, 0.65, 0.05);
      }
    }
    this.colliders.push(physics.addBox(this.at(x, z, 1.1), new THREE.Vector3(w / 2, 1.1, 0.25), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0))));
  }

  private counter(x: number, z: number, len: number, ry: number) {
    const { m } = this;
    this.box(m.planks, len, 1.0, 0.6, x, 0.5, z, ry, true);
    this.box(m.timber, len + 0.1, 0.08, 0.72, x, 1.04, z, ry);
  }

  private barrel(x: number, z: number) {
    this.cyl(this.m.timber, 0.36, 0.9, x, 0.45, z, true, 14);
    this.cyl(new THREE.MeshStandardMaterial({ color: 0x3a3a3e, metalness: 0.6, roughness: 0.5 }), 0.37, 0.06, x, 0.2, z, false, 14);
    this.cyl(new THREE.MeshStandardMaterial({ color: 0x3a3a3e, metalness: 0.6, roughness: 0.5 }), 0.37, 0.06, x, 0.7, z, false, 14);
  }

  private crate(x: number, z: number, s = 0.7) {
    this.box(this.m.planks, s, s, s, x, s / 2, z, this.rnd() * 0.6, true);
  }

  private rug(x: number, z: number, w: number, d: number) {
    const r = new THREE.Mesh(new THREE.PlaneGeometry(w, d), this.cloth[Math.floor(this.rnd() * 5)]);
    r.rotation.x = -Math.PI / 2;
    r.position.set(x, 0.012, z);
    r.receiveShadow = true;
    this.group.add(r);
  }

  private seat(x: number, z: number, yaw: number, seated = true) {
    this.seats.push({ pos: this.at(x, z), yaw, seated });
  }

  /** A crafting station at a furnishing (see stationHook). */
  private station(kind: string, x: number, z: number, where: string) {
    this.interactables.push({
      pos: this.at(x, z, 0.4),
      radius: 1.1,
      label: () => stationHook.label?.(kind) ?? '',
      enabled: () => !!stationHook.use,
      action: () => stationHook.use?.(kind, where, 0),
    });
  }

  /** A waist-high runestone with glowing cuts (the smithy's Runecraft station). */
  private runestone(x: number, z: number, ry: number) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    this.group.add(g);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.15, 0.32), this.m.stone);
    slab.position.y = 0.575;
    slab.rotation.z = 0.04;
    const glow = new THREE.MeshStandardMaterial({ color: 0x3a6a9a, emissive: 0x4aa8ff, emissiveIntensity: 1.4, roughness: 0.5 });
    for (let i = 0; i < 4; i++) {
      const cut = new THREE.Mesh(new THREE.BoxGeometry(0.06 + (i % 2) * 0.12, 0.04, 0.02), glow);
      cut.position.set((i % 2 ? 0.08 : -0.1), 0.42 + i * 0.17, 0.165);
      cut.rotation.z = (i - 1.5) * 0.5;
      g.add(cut);
    }
    const wire = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.018, 6, 14), new THREE.MeshStandardMaterial({ color: 0xb87333, metalness: 0.8, roughness: 0.35 }));
    wire.position.set(0.5, 0.06, 0.1);
    wire.rotation.x = Math.PI / 2;
    const chisel = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.22), new THREE.MeshStandardMaterial({ color: 0x55585e, metalness: 0.8, roughness: 0.4 }));
    chisel.position.set(0.45, 0.03, -0.1);
    slab.castShadow = slab.receiveShadow = true;
    g.add(slab, wire, chisel);
    this.colliders.push(physics.addBox(this.at(x, z, 0.6), new THREE.Vector3(0.36, 0.6, 0.18), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0))));
  }

  private inspectProp(x: number, z: number, label: string, text: string) {
    const pos = this.at(x, z, 0.4);
    this.interactables.push({
      pos,
      // Keep doorway prompts dominant when a furnishing sits nearby.
      radius: 0.9,
      label: () => label,
      enabled: () => true,
      action: () => this.onInspect?.(label, text),
    });
    // Inspection text is routed through the dialogue callback; no UI state is stored on the Vector3.
  }

  private smallProp(mat: THREE.Material, x: number, y: number, z: number, s = 0.18) {
    const g = new THREE.Mesh(new THREE.CylinderGeometry(s, s * 0.85, s * 1.4, 8), mat);
    g.position.set(x, y, z);
    g.castShadow = g.receiveShadow = true;
    this.group.add(g);
    return g;
  }

  private sack(x: number, z: number, scale = 0.55) {
    const sackMat = new THREE.MeshStandardMaterial({ color: 0xb6a27e, roughness: 1 });
    const g = new THREE.Mesh(new THREE.CapsuleGeometry(0.32 * scale, 0.45 * scale, 5, 8), sackMat);
    g.position.set(x, 0.45 * scale, z);
    g.scale.y = 1.15;
    g.castShadow = g.receiveShadow = true;
    this.group.add(g);
  }

  private bottleRack(x: number, z: number, w: number) {
    this.shelf(x, z, 0, w, 'jars');
    for (let i = 0; i < 5; i++) this.smallProp(this.cloth[i], x - w / 2 + 0.25 + i * (w - 0.5) / 4, 0.52, z + 0.12, 0.12);
  }

  private specialistShopDetails(back: number, left: number, right: number, D: number) {
    const keeper = this.door.keeper;
    if (keeper === 'baker') {
      this.hearth(right - 0.8, back + 0.9, -Math.PI / 2);
      this.shelf(left + 1.4, back + 0.25, 0, Math.min(3.8, this.W - 2.2), 'bread');
      for (const x of [-0.8, -0.1, 0.6]) this.sack(x, D / 2 - 1.1, 0.7);
      this.inspectProp(0, back + 1.2, 'Inspect the bakery oven', 'A soot-dark oven holds the last heat of the morning bake. Flour dust coats the wooden peel beside it.');
    } else if (keeper === 'apothecary') {
      this.bottleRack(left + 1.0, back + 1.0, 2.1);
      this.bottleRack(right - 1.0, back + 0.9, 1.8);
      for (const [x, mat] of [[-0.7, this.cloth[0]], [0, this.cloth[2]], [0.7, this.cloth[4]]] as const) this.smallProp(mat, x, 0.18, 0.3, 0.12);
      this.station('alchemy', 1.1, back + 1.6, 'the apothecary’s table');
      this.inspectProp(0, back + 1.0, 'Inspect the apothecary table', 'Dried herbs, crushed roots and colored tinctures cover the workbench. A little brass mortar is still warm.');
    } else if (keeper === 'tailor') {
      for (const x of [-1.0, 0, 1.0]) this.box(this.cloth[Math.round((x + 1) * 2) % this.cloth.length], 0.55, 0.25, 0.55, x, 0.55, 0.4, 0.15);
      this.shelf(right - 1.0, back + 1.0, Math.PI / 2, 1.7, 'cloth');
      this.station('loom', 1.2, 1.2, 'the tailor’s loom');
      this.inspectProp(0, 0.7, 'Inspect the cutting table', 'Pins, chalk and folded cloth cover a broad cutting table. A half-finished travel cloak hangs from a peg.');
    } else if (keeper === 'carpenter') {
      this.table(left + 1.8, back + 1.0, 2.3, 0.9, 0.08);
      for (const z of [back + 0.9, back + 1.45, back + 2.0]) this.box(this.m.timber, 0.18, 0.18, 2.6, right - 1.0, 0.25, z, 0.05);
      this.station('workbench', left + 1.8, back + 1.85, 'the carpenter’s bench');
      this.inspectProp(0, back + 1.0, 'Inspect the carpenter’s bench', 'Fresh curls of wood cover the bench beside a square, a plane and a half-carved shield rim.');
    } else if (keeper === 'arcanist') {
      this.table(0, back + 1.5, 2.8, 1.0);
      const arcane = new THREE.MeshStandardMaterial({ color: 0x5369a8, emissive: 0x202a76, emissiveIntensity: 1.2, roughness: 0.35, metalness: 0.2 });
      for (const [x, z] of [[-0.75, back + 1.5], [0, back + 1.5], [0.75, back + 1.5]]) this.smallProp(arcane, x, 0.92, z, 0.13);
      this.shelf(right - 0.8, 0.2, -Math.PI / 2, 1.8, 'books');
      this.inspectProp(0, back + 1.5, 'Inspect the arcane table', 'A ring of chalk surrounds three faintly glowing crystals. The ink in the open grimoire has not dried yet.');
    }
  }

  /** An iron-bracketed wall torch: an emissive flame (no light of its own). */
  private sconce(x: number, y: number, z: number, ry: number) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = ry;
    this.group.add(g);
    const iron = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.35), sharedMats().iron);
    iron.position.z = 0.15;
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.06, 0.14, 8), sharedMats().iron);
    cup.position.set(0, 0.05, 0.32);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.22, 7), sharedMats().flame);
    flame.position.set(0, 0.22, 0.32);
    const core = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.13, 6), sharedMats().flameCore);
    core.position.set(0, 0.18, 0.32);
    g.add(iron, cup, flame, core);
    this.flames.push(flame, core);
  }

  // ---- the undercity: tunnels, the Quiet Hands' den, the old cistern -------------------
  //
  // Laid out from the stairs at the front (+z) to the cistern at the back:
  //   z 18..22  stairs up to the trapdoor
  //   z  6..18  a vaulted tunnel, walkway on the left, the sewer channel on the right
  //   z -10..6  the den: Sallow's table, Nix's stall, a gaming table, bedrolls, and the
  //             canal landing on the right with a moored skiff
  //   z -22..-10 the old cistern behind an iron gate: a sunken pool, pillars, rats
  private undercity() {
    const { W, D, m } = this;
    const sm = sharedMats();
    const HT = 3.6; // vault height
    this.uvScale = 0.9;
    // Walls reach below the floor so the water's edges never show a gap.
    const wall = (x: number, z: number, w: number, d: number, h = HT) => this.box(m.stone, w, h + 1, d, x, (h - 1) / 2, z, 0, true);
    const water = (x: number, z: number, w: number, d: number) => {
      const wtr = new THREE.Mesh(new THREE.PlaneGeometry(w, d), sm.water);
      wtr.rotation.x = -Math.PI / 2;
      wtr.position.set(x, -0.35, z);
      this.group.add(wtr);
      this.box(m.stone, w, 0.2, d, x, -0.7, z, 0, true); // channel bed (shallow: you can climb out)
      // Stone sides down to the bed.
      for (const s of [-1, 1]) {
        this.box(m.stone, w + 0.2, 0.9, 0.1, x, -0.45, z + s * (d / 2 + 0.05));
        this.box(m.stone, 0.1, 0.9, d + 0.2, x + s * (w / 2 + 0.05), -0.45, z);
      }
    };
    // Floor: stone throughout (the channel and pools read as cut into it).
    this.box(m.stone, 4.4, 0.2, 16, -0.1, -0.1, 12, 0, true); // stairs + tunnel walkway
    // The den floor stops at the quay; the canal and the cistern pool are open water.
    this.box(m.stone, 13.3, 0.2, 16, -4.35, -0.1, -2, 0, true);
    this.box(m.stone, 2.6, 0.2, 14, 3.6, -0.1, -3, 0, true);
    this.box(m.stone, W, 0.2, 3.3, 0, -0.1, -11.65, 0, true);
    this.box(m.stone, W, 0.2, 2.3, 0, -0.1, -20.85, 0, true);
    for (const sx of [-1, 1]) this.box(m.stone, 6.85, 0.2, 6.4, sx * 7.575, -0.1, -16.5, 0, true);
    // Planks laid over the channel where it runs out of the tunnel into the canal.
    this.box(m.planks, 2.6, 0.12, 2.2, 3.55, -0.04, 5, 0, true);
    this.box(m.stone, W + 1, 0.3, D + 1, 0, HT + 0.15, 0); // ceiling

    // Stairs up to the trapdoor.
    for (let i = 0; i < 8; i++) this.box(m.stone, 2.6, 0.22 + i * 0.42, 0.5, 0, (0.22 + i * 0.42) / 2, D / 2 - 3.6 + i * 0.5, 0, true);
    this.box(m.planks, 1.6, 0.1, 1.2, 0, HT - 0.1, D / 2 - 0.6); // the trapdoor from below
    wall(-1.6, 20, 0.4, 4);
    wall(1.6, 20, 0.4, 4);
    wall(0, D / 2 + 0.2, 3.6, 0.4);

    // The tunnel: walkway left, channel right, ribbed vault.
    wall(-2.4, 12, 0.4, 12);
    wall(4.6, 12, 0.4, 12);
    this.box(m.stone, 0.35, 0.5, 12, 2.2, 0.25, 12, 0, true); // curb along the channel
    water(3.4, 12, 2.1, 12);
    for (let z = 7; z <= 17; z += 2.5) {
      this.box(m.stone, 7.2, 0.35, 0.4, 1.1, HT - 0.18, z);
      for (const sx of [-2.1, 4.3]) this.box(m.stone, 0.3, HT, 0.45, sx, HT / 2, z);
    }
    this.sconce(-2.15, 1.9, 15, Math.PI / 2);
    this.sconce(-2.15, 1.9, 9, Math.PI / 2);
    // A red hand painted where the tunnel opens: the Quiet Hands' mark.
    const hand = new THREE.Mesh(new THREE.CircleGeometry(0.35, 5), sm.redHand);
    hand.position.set(-2.18, 2.0, 12);
    hand.rotation.y = Math.PI / 2;
    this.group.add(hand);

    // The den's walls, with the tunnel mouth (x -2..4.6) at z 6 and the cistern gate at x -6.9.
    wall(-6.2, 6, 7.6, 0.4);
    wall(7.8, 6, 6.4, 0.4);
    wall(-W / 2 - 0.2, -8, 0.4, 28);
    wall(W / 2 + 0.2, -8, 0.4, 28);
    wall(-9.3, -10, 2.6, 0.4);
    wall(2.2, -10, 16.4, 0.4);
    wall(0, -D / 2 - 0.2, W, 0.4);
    // Pillars holding up the den.
    for (const [px, pz] of [[-4, -1], [2.5, -1], [-4, -6.5], [2.5, -6.5]]) this.box(m.stone, 0.7, HT, 0.7, px, HT / 2, pz, 0, true);

    // The canal landing (right): water, a jetty, a moored skiff, stacked cargo.
    water(7.5, -2, 5, 16);
    water(3.4, 5, 2.1, 2); // the channel joining it
    this.box(m.stone, 0.35, 0.5, 14, 4.95, 0.25, -3, 0, true); // quay edge
    for (let z = -8; z <= 3; z += 1.1) this.box(m.planks, 1.6, 0.1, 1.0, 5.6, 0.02, z);
    this.skiff(8, -3);
    this.spots.boat = { pos: this.at(5.8, -3), yaw: -Math.PI / 2, seated: false };
    for (const [cx, cz] of [[9.5, 4.5], [9.5, 3.7], [8.7, 4.6], [10, -9], [9.2, -9.2]]) this.crate(cx, cz, 0.8);
    this.barrel(8.2, -9.2);

    // Mother Sallow's table at the back, her ledgers and the strongbox.
    this.table(-5.5, -8.4, 2.2, 1.0);
    this.box(sm.ledger, 0.5, 0.06, 0.35, -5.2, 0.85, -8.4, 0.2);
    this.box(sm.iron, 0.8, 0.5, 0.5, -7.8, 0.25, -9.3, 0, true);
    this.shelf(-9.4, -6, Math.PI / 2, 2.4, 'jars');
    this.keeperSpot = { pos: this.at(-5.5, -9.3), yaw: 0, seated: false };

    // Nix's stall: a counter heaped with goods that fell off a wagon.
    this.counter(-7.5, -1.5, 2.6, Math.PI / 2);
    this.shelf(-10.6, -1.5, Math.PI / 2, 2.6, 'cloth');
    for (let i = 0; i < 5; i++) this.cyl(this.cloth[i], 0.07, 0.18, -7.5 + (this.rnd() - 0.5) * 0.3, 1.17, -2.6 + i * 0.5, false, 8);
    this.spots.nix = { pos: this.at(-8.6, -1.5), yaw: Math.PI / 2, seated: false };

    // The gaming table: dice and cards by the brazier.
    this.table(-0.8, -3.8, 2.0, 1.1);
    this.bench(-0.8, -2.9, 1.8, Math.PI);
    this.bench(-0.8, -4.7, 1.8, 0);
    this.seat(-1.3, -2.9, Math.PI);
    this.seat(-0.3, -2.9, Math.PI);
    this.seat(-1.3, -4.7, 0);
    this.seat(-0.3, -4.7, 0);
    // Bedrolls along the left wall, a brazier in the middle of the den.
    for (let i = 0; i < 3; i++) this.rug(-9.8, 2.5 - i * 1.4, 0.9, 1.1);
    this.brazier(1, 1.8);
    this.sconce(-10.8, 1.9, -8, Math.PI / 2);
    this.sconce(10.8, 1.9, -5, -Math.PI / 2);

    // The old cistern: an iron gate, a sunken pool ringed by pillars, rubbish at the edges.
    for (let i = 0; i < 5; i++) this.box(sm.iron, 0.06, 2.4, 0.06, -7.5 + i * 0.3, 1.2, -10);
    this.box(sm.iron, 1.8, 0.08, 0.08, -6.9, 2.35, -10);
    water(0, -16.5, 8, 6);
    for (const [cx, cz, cw, cd] of [[0, -13.3, 8.4, 0.35], [0, -19.7, 8.4, 0.35], [-4.15, -16.5, 0.35, 6.8], [4.15, -16.5, 0.35, 6.8]] as const) {
      this.box(m.stone, cw, 0.45, cd, cx, 0.22, cz, 0, true);
    }
    for (const [px, pz] of [[-6.5, -13], [6.5, -13], [-6.5, -20], [6.5, -20]]) this.box(m.stone, 0.8, HT, 0.8, px, HT / 2, pz, 0, true);
    for (const [cx, cz] of [[9, -12], [-9, -21], [9.4, -20.6]]) this.crate(cx, cz, 0.6);
    this.sconce(-10.8, 1.9, -15, Math.PI / 2);
    this.sconce(10.8, 1.9, -18, -Math.PI / 2);
    this.spots.cistern = { pos: this.at(0, -11.8), yaw: Math.PI, seated: false };
    // Where a courier's satchel went into the water.
    this.spots.ledger = { pos: this.at(8.8, -21), yaw: 0, seated: false };
    this.box(sm.ledger, 0.4, 0.25, 0.3, 8.8, 0.12, -21.2, 0.4);

    this.wants.push({ pos: this.at(0, 0, HT - 0.8), color: 0xffcf9a, intensity: 2.2, distance: 26, decay: 1.4, fire: false });
  }

  /** A little flat-bottomed boat, tied up. */
  private skiff(x: number, z: number) {
    const { m } = this;
    const g = new THREE.Group();
    g.position.set(x, -0.3, z);
    this.group.add(g);
    const plank = (w: number, h: number, d: number, px: number, py: number, pz: number, rz = 0) => {
      const b = new THREE.Mesh(worldUV(new THREE.BoxGeometry(w, h, d), 1.5), m.planks);
      b.position.set(px, py, pz);
      b.rotation.z = rz;
      b.castShadow = b.receiveShadow = true;
      g.add(b);
    };
    plank(1.3, 0.08, 4.2, 0, 0.05, 0);
    for (const s of [-1, 1]) plank(0.08, 0.5, 4.2, s * 0.7, 0.28, 0, s * 0.25);
    plank(1.5, 0.5, 0.08, 0, 0.28, 2.1);
    plank(1.5, 0.5, 0.08, 0, 0.28, -2.1);
    plank(1.3, 0.06, 0.35, 0, 0.35, 0.6);
    const oar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.4, 6), m.timber);
    oar.rotation.set(0, 0, Math.PI / 2 - 0.2);
    oar.position.set(0.3, 0.5, -0.4);
    g.add(oar);
  }

  /** An iron fire basket on legs: the den's warm heart. */
  private brazier(x: number, z: number) {
    const sm = sharedMats();
    this.cyl(sm.iron, 0.42, 0.35, x, 0.95, z, false, 10);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      this.box(sm.iron, 0.05, 0.9, 0.05, x + Math.cos(a) * 0.3, 0.45, z + Math.sin(a) * 0.3);
    }
    const coals = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.3, 0.12, 10), sm.coals);
    coals.position.set(x, 1.12, z);
    this.group.add(coals);
    for (let i = 0; i < 4; i++) {
      const core = i === 3;
      const f = new THREE.Mesh(new THREE.ConeGeometry(core ? 0.12 : 0.11, core ? 0.28 : 0.42, 7), core ? sm.flameCore : sm.flame);
      f.position.set(x + (core ? 0 : (i - 1) * 0.13), core ? 1.3 : 1.36, z + (core ? 0 : (i % 2) * 0.1 - 0.05));
      this.group.add(f);
      this.flames.push(f);
    }
    this.colliders.push(physics.addCylinder(this.at(x, z, 0.6), 0.6, 0.45));
    this.wants.push({ pos: this.at(x, z, 2.0), color: 0xff9a4a, intensity: 10, distance: 16, decay: 1.3, fire: true });
    this.fire = { light: null, mat: sm.coals };
  }

  // ---- layouts --------------------------------------------------------------------
  // ---- the guild hall --------------------------------------------------------------
  /**
   * Two storeys under one roof. Ground floor: the Quest Wall across the back
   * (under the gallery), the Registrar's counter on the right, the common room's
   * long tables and the hearth, the trophy wall. A stair up the left wall to the
   * gallery: the Hunt Map table, the Rank Ladder, the Quartermaster.
   */
  private guildHall() {
    const { W, D, m } = this;
    const hall = hallOf(this.door);
    const GH = 8.2, UP = 3.8, GD = 5.6; // ceiling, gallery floor height, gallery depth
    const back = -D / 2, front = D / 2, left = -W / 2, right = W / 2;
    const wallT = 0.4;
    const stone = m.bridgeStone ?? m.stone;
    // Floor, stone walls to the gallery, plaster above, a beamed ceiling.
    this.box(m.planks, W, 0.2, D, 0, -0.1, 0, 0, true);
    this.box(stone, W + wallT * 2, GH, wallT, 0, GH / 2, back - wallT / 2, 0, true);
    for (const sx of [-1, 1]) this.box(stone, wallT, GH, D, sx * (W / 2 + wallT / 2), GH / 2, 0, 0, true);
    const side = (W - 2.6) / 2;
    for (const sx of [-1, 1]) this.box(stone, side + wallT, GH, wallT, sx * (W / 2 - side / 2 + wallT / 2), GH / 2, front + wallT / 2, 0, true);
    this.box(stone, 2.6, GH - 3.4, wallT, 0, 3.4 + (GH - 3.4) / 2, front + wallT / 2);
    for (const sx of [-1, 1]) this.box(m.planks, 1.25, 3.3, 0.1, sx * 0.64, 1.65, front + 0.25, 0, true);
    this.box(m.planks, W + 1, 0.2, D + 1, 0, GH + 0.1, 0);
    for (let i = 0; i < 5; i++) this.box(m.timber, W, 0.32, 0.36, 0, GH - 0.25, back + ((i + 0.5) * D) / 5);
    // Plaster bands above the stone, timber posts in the side walls.
    for (const sx of [-1, 1]) for (let i = 0; i <= 4; i++) this.box(m.timber, 0.24, GH, 0.3, sx * (W / 2 - 0.05), GH / 2, back + (i * D) / 4);
    // Tall windows in the side walls.
    for (const sx of [-1, 1]) for (const f of [-0.15, 0.3]) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.0), this.windowMat);
      win.position.set(sx * (W / 2 - 0.02), 2.0, D * f);
      win.rotation.y = -sx * Math.PI / 2;
      this.group.add(win);
      this.box(m.timber, 0.14, 2.2, 1.3, sx * (W / 2 - 0.04), 2.0, D * f);
      const up = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.4), this.windowMat);
      up.position.set(sx * (W / 2 - 0.02), UP + 1.9, back + GD / 2);
      up.rotation.y = -sx * Math.PI / 2;
      this.group.add(up);
    }

    // ---- the gallery: a floor over the back, posts, a railing, the stair -------------------
    const GZ = back + GD; // the gallery's front edge
    this.box(m.planks, W, 0.3, GD, 0, UP - 0.15, back + GD / 2, 0, true);
    this.box(m.timber, W, 0.36, 0.3, 0, UP - 0.3, GZ);
    for (const px of [-W / 2 + 4.2, -2.2, 2.2, W / 2 - 1.2]) this.cyl(m.timber, 0.18, UP, px, UP / 2, GZ - 0.1, true, 8);
    // The railing (collides, except where the stair arrives on the left).
    const SX = left + 1.0, SW = 1.6; // stair centre x and width
    const railFrom = SX + SW / 2 + 0.2;
    this.box(m.timber, right - railFrom, 0.1, 0.1, (right + railFrom) / 2, UP + 1.0, GZ, 0, true);
    for (let x = railFrom; x <= right; x += 0.9) this.box(m.timber, 0.07, 1.0, 0.07, x, UP + 0.5, GZ);
    this.colliders.push(physics.addBox(this.at((right + railFrom) / 2, GZ, UP + 0.55), new THREE.Vector3((right - railFrom) / 2, 0.55, 0.06)));
    // The stair up the left wall, from the front of the room back to the gallery.
    const steps = 15, rise = UP / steps, run = 0.42;
    const z0 = GZ + steps * run; // the bottom step
    for (let i = 0; i < steps; i++) {
      const top = (i + 1) * rise;
      this.box(m.planks, SW, top, run + 0.02, SX, top / 2, z0 - i * run - run / 2, 0, true);
    }
    this.box(m.timber, 0.1, 1.0, steps * run, SX + SW / 2 + 0.05, UP / 2 + 0.5, (z0 + GZ) / 2);
    // (A landing at the top so the stair meets the gallery floor cleanly.)
    this.box(m.planks, SW, 0.3, 0.8, SX, UP - 0.15, GZ + 0.2, 0, true);

    // ---- ground floor -----------------------------------------------------------------------
    // The Quest Wall: the back wall under the gallery, notices by rank and the bounty posters.
    const wallW = W - 5, wallH = 2.9;
    const look = guildHook.board?.(hall) ?? { columns: [4, 3, 2, 1, 0], bounties: 2 };
    const tex = questWallTexture(look.columns, look.bounties);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(wallW, wallH), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
    face.position.set(0.9, 0.5 + wallH / 2, back + 0.12);
    this.group.add(face);
    this.box(m.timber, wallW + 0.3, 0.2, 0.2, 0.9, 0.5 + wallH + 0.1, back + 0.12);
    this.box(m.timber, wallW + 0.3, 0.2, 0.2, 0.9, 0.4, back + 0.12);
    this.interactables.push({ pos: this.at(0.9, back + 1.4, 0.4), radius: 3.2, level: 1.6, label: () => 'Read the Quest Wall', enabled: () => !!guildHook.wall, action: () => guildHook.wall?.(hall) });
    // Candles along the wall.
    for (const x of [-wallW / 2 + 1.5, 0.9, wallW / 2 + 0.3]) this.wants.push({ pos: this.at(x, back + 1.2, 2.6), color: 0xffd8a0, intensity: 3, distance: 7, decay: 1.6, fire: false });
    // The Registrar's counter, on the right, facing the room.
    this.counter(right - 2.2, back + GD + 2.2, 4.2, Math.PI / 2);
    this.keeperSpot = { pos: this.at(right - 1.1, back + GD + 2.2), yaw: -Math.PI / 2, seated: false };
    this.shelf(right - 0.3, back + GD + 0.6, -Math.PI / 2, 1.6, 'books');
    // The hearth on the right wall towards the front, the trophy wall above it.
    this.hearth(right - 0.45, front - 3.4, -Math.PI / 2);
    // The common room: two long tables and their benches.
    for (const z of [front - 5.2, front - 2.6]) {
      this.table(-0.6, z, Math.min(W - 7, 5.5), 1.0);
      this.bench(-0.6, z + 0.8, Math.min(W - 7, 5.2), Math.PI);
      this.bench(-0.6, z - 0.8, Math.min(W - 7, 5.2), 0);
      this.seat(-1.6, z + 0.8, Math.PI);
      this.seat(0.6, z - 0.8, 0);
      this.seat(-2.4, z - 0.8, 0);
    }
    this.barrel(right - 0.7, front - 1.2);
    this.barrel(right - 1.5, front - 0.9);
    this.rug(-0.6, front - 3.9, Math.min(W - 6, 7), 4.4);
    // Guild banners down the side walls.
    for (const sx of [-1, 1]) for (const f of [-0.02]) {
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 2.6), this.cloth[1]);
      banner.position.set(sx * (W / 2 - 0.12), UP + 2.2, D * f + 1.5);
      banner.rotation.y = -sx * Math.PI / 2;
      this.group.add(banner);
    }
    // ---- the gallery ------------------------------------------------------------------------
    const GY = UP;
    // The Hunt Map: a big table with the painted map of the land on it.
    const mapTop = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.2), new THREE.MeshStandardMaterial({ map: huntMapTexture(), roughness: 0.85 }));
    mapTop.rotation.x = -Math.PI / 2;
    mapTop.position.set(0.6, GY + 0.86, back + GD / 2 + 0.2);
    this.group.add(mapTop);
    this.box(m.timber, 3.6, 0.1, 2.4, 0.6, GY + 0.8, back + GD / 2 + 0.2);
    for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) this.box(m.timber, 0.12, 0.78, 0.12, 0.6 + lx * 1.6, GY + 0.39, back + GD / 2 + 0.2 + lz * 1.0);
    this.colliders.push(physics.addBox(this.at(0.6, back + GD / 2 + 0.2, GY + 0.45), new THREE.Vector3(1.8, 0.45, 1.2)));
    // Pins on the map: red for what's being hunted.
    for (let i = 0; i < 7; i++) this.cyl(sharedMats().redHand, 0.04, 0.12, 0.6 + (this.rnd() - 0.5) * 3, GY + 0.92, back + GD / 2 + 0.2 + (this.rnd() - 0.5) * 1.8, false, 6);
    this.interactables.push({ pos: this.at(0.6, back + GD / 2 + 1.6, GY + 0.4), radius: 2.6, level: 1.6, label: () => 'Study the Hunt Map', enabled: () => !!guildHook.map, action: () => guildHook.map?.(hall) });
    this.wants.push({ pos: this.at(0.6, back + GD / 2, GY + 2.6), color: 0xffe2b8, intensity: 4, distance: 9, decay: 1.5, fire: false });
    // The Rank Ladder: a carved board on the back wall above the Quest Wall.
    const ladder = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 3.2), new THREE.MeshStandardMaterial({ map: rankLadderTexture(), roughness: 0.8 }));
    ladder.position.set(-3.6, GY + 2.3, back + 0.1);
    this.group.add(ladder);
    this.box(m.timber, 4.5, 0.2, 0.18, -3.6, GY + 3.95, back + 0.1);
    this.interactables.push({ pos: this.at(-3.6, back + 1.3, GY + 0.4), radius: 1.8, level: 1.6, label: () => 'Read the Rank Ladder', enabled: () => !!guildHook.ladder, action: () => guildHook.ladder?.(hall) });
    // The Quartermaster's counter at the gallery's right end, with racks of guild kit.
    this.counter(right - 2.0, back + 2.6, 2.6, Math.PI / 2);
    this.shelf(right - 0.3, back + 1.2, -Math.PI / 2, 1.6, 'weapons');
    this.interactables.push({ pos: this.at(right - 2.9, back + 2.6, GY + 0.4), radius: 1.8, level: 1.6, label: () => 'Trade Guild Marks with the Quartermaster', enabled: () => !!guildHook.quartermaster, action: () => guildHook.quartermaster?.(hall) });
    // (Shift what the counters and shelves built at floor level up onto the gallery.)
    this.raiseOntoGallery(GY, back, back + GD - 0.4, right - 3.6);
    this.wants.push({ pos: this.at(0, 0, 3.0), color: 0xffe2b8, intensity: 3, distance: Math.max(W, D) * 1.4, decay: 1.6, fire: false });
  }

  /** The gallery's counter and shelf were built at floor height: lift those meshes (and colliders) onto the gallery. */
  private raiseOntoGallery(y: number, z0: number, z1: number, x0: number) {
    for (const o of this.group.children) {
      const p = o.position;
      if (p.y < y - 0.5 && p.x > x0 && p.z > z0 && p.z < z1) p.y += y;
    }
    for (const c of this.colliders) {
      const t = c.translation();
      const lx = t.x - INTERIOR_ORIGIN.x, lz = t.z - INTERIOR_ORIGIN.z, ly = t.y - INTERIOR_ORIGIN.y;
      if (ly < y - 0.5 && lx > x0 && lz > z0 && lz < z1) c.setTranslation({ x: t.x, y: t.y + y, z: t.z });
    }
  }

  /** Authored Aurelle rooms share building blocks, but have distinct plans and purposes. */
  private portRoom() {
    if (this.kind !== 'cabin' && !inPortZone(this.door.pos.x, this.door.pos.z)) return false;
    const name = this.door.name ?? '',
      m = this.m,
      sm = sharedMats(),
      back = -this.D / 2,
      left = -this.W / 2,
      right = this.W / 2;
    const ledger = (x: number, z: number, text: string) => {
      this.box(sm.ledger, 0.55, 0.06, 0.4, x, 0.86, z);
      this.inspectProp(
        x,
        z,
        'Read ' + text,
        text +
          '. The pages record people, work and promises that keep the harbour running.',
      );
    };
    const chart = (x: number, z: number) => {
      this.table(x, z, 2.5, 1.7);
      this.box(sm.cloth[2], 2.1, 0.015, 1.3, x, 0.84, z);
      for (let i = 0; i < 5; i++)
        this.cyl(
          sm.iron,
          0.04,
          0.06,
          x - 0.8 + i * 0.4,
          0.88,
          z + Math.sin(i) * 0.35,
          false,
          6,
        );
    };
    if (this.kind === 'cabin') {
      chart(-1, -2);
      this.bed(left + 1.3, back + 2.2, 0);
      this.shelf(right - 0.4, back + 2.5, -Math.PI / 2, 3, 'books');
      this.table(right - 1.5, 1.5, 2.2, 1.5);
      this.box(m.timber, 1.5, 0.7, 0.8, left + 1, 0.35, 1.2, 0, true);
      this.spots.cabinChart = {pos:this.at(-1,-.4),yaw:0,seated:false};
      this.spots.cabinBunk = {pos:this.at(left+2.3,back+2.2),yaw:0,seated:false};
      this.spots.cabinChest = {pos:this.at(left+2,1.2),yaw:0,seated:false};
      this.inspectProp(right-1.4,1.5,'Inspect the captain’s desk','A compass, a tide glass and space for the records of your voyages. The crew know to bring important news here.');
      const trophies=this.door.shipTrophies??[];this.shelf(right-.4,back+4.2,-Math.PI/2,2,'books');
      trophies.forEach((name,i)=>{this.cyl(sm.iron,.15,.4,right-.7,.75,back+3.5+i*.32,false,8);});
      this.inspectProp(right-1,back+4.2,'Inspect the trophy shelf',trophies.length?'Trophies of your voyages: '+trophies.join(', ')+'.':'An empty shelf, waiting for the trophies of your voyages.');
      return true;
    }
    if (this.kind === 'lighthouse') {
      // A two-level signal house with stairs, a machinery well and a working gallery.
      this.cyl(m.stone, 0.85, 5.2, 0, 2.6, -0.6, true, 14);
      for (let i = 0; i < 15; i++)
        this.box(
          m.stone,
          1.65,
          0.26,
          0.44,
          right - 1.15,
          0.13 + i * 0.26,
          3 - i * 0.42,
          0,
          false,
        );
      // Continuous support under the treads keeps the capsule from catching
      // two risers at once halfway up this narrow staircase.
      this.colliders.push(
        physics.addBox(
          this.at(right - 1.15, -0.09, 1.9),
          new THREE.Vector3(0.825, 0.14, Math.hypot(6.62, 4.05) / 2),
          new THREE.Quaternion().setFromEuler(
            new THREE.Euler(Math.atan2(4.05, 6.62), 0, 0),
          ),
        ),
      );
      this.box(m.planks, this.W - 1, 0.3, 2, 0, 3.9, back + 1.4, 0, true);
      this.box(m.planks, 1.8, 0.3, this.D - 3, left + 1.2, 3.9, 0, 0, true);
      this.box(sm.iron, 0.1, 1, this.D - 3, left + 2.1, 4.5, 0);
      this.box(sm.iron, this.W - 3.2, 1, 0.1, -1, 4.5, back + 2.45);
      const lens = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.9, 1),
        sm.flameCore,
      );
      lens.position.set(0, 5.2, -0.6);
      this.group.add(lens);
      for (const x of [-1.7, 1.7])
        this.box(sm.iron, 0.12, 2.7, 0.15, x, 5.2, -0.6);
      chart(left + 1.7, 2);
      this.shelf(left + 0.5, back + 2, Math.PI / 2, 2.5, 'books');
      this.inspectProp(
        left + 1.6,
        2,
        'Read Edda’s signal book',
        'Two flashes: the main channel. Three flashes: a signal retired forty years ago. Edda has underlined the distinction twice.',
      );
      this.inspectProp(
        right - 1,
        back + 1.5,
        'Inspect the shutter mechanism',
        'A hand crank, a brass timing wheel and an older shutter cut with fresh tool marks. The public lamp could have been copied from below.',
      );
      this.spots.signal = {
        pos: this.at(0, back + 1.4, 4.1),
        yaw: 0,
        seated: false,
      };
      this.wants.push({
        pos: this.at(0, 0, 5.5),
        color: 0xffcf79,
        intensity: 6,
        distance: 15,
        decay: 1.3,
        fire: false,
      });
      return true;
    }
    if (name === 'Your Room at the Salty Anchor') {
      this.box(m.timber, 2.2, 0.45, 3, right - 1.5, 0.225, back + 2.1, 0, true);
      this.box(sm.cloth[2], 2, 0.15, 2.8, right - 1.5, 0.55, back + 2.1);
      this.box(sm.cloth[0], 1.5, 0.2, 0.55, right - 1.5, 0.7, back + 1.1);
      this.box(m.planks, 1.8, 0.75, 1.1, left + 1.4, 0.375, back + 2, 0, true);
      this.box(sm.iron, 0.2, 0.3, 0.08, left + 1.4, 0.5, back + 2.6);
      chart(0, back + 1.5);
      this.seat(0, back + 2.8, Math.PI);
      this.rug(0, 1, 3.5, 2.3);
      this.inspectProp(
        left + 1.4,
        back + 2,
        'Inspect your chest',
        'A sound lock, a dry lining and your name on a blue tag. Things left here will wait for you.',
      );
      this.inspectProp(
        0,
        back + 1.5,
        'Read the pinned chart',
        'Aurelle is marked in blue ink: Academy above, Exchange in the middle, the sea beyond. There is room in the margin for the places you will go.',
      );
      return true;
    }
    if (name.includes('Customs House')) {
      this.counter(0, 1, this.W - 3, 0);
      this.table(-2, back + 2, 2, 1);
      this.table(2, back + 2, 2, 1);
      for (const x of [left + 0.6, right - 0.6])
        this.shelf(
          x,
          back + 2,
          x < 0 ? Math.PI / 2 : -Math.PI / 2,
          3.5,
          'books',
        );
      ledger(-2, back + 2, 'the certified customs copy');
      ledger(2, back + 2, 'the arrivals slate');
      this.keeperSpot = { pos: this.at(0, -0.2), yaw: 0, seated: false };
      return true;
    }
    if (name.includes('Bonded Warehouse')) {
      for (const x of [left + 2, right - 2])
        for (let i = 0; i < 4; i++) {
          this.crate(x, back + 2 + i * 2, 1.3);
          this.box(m.planks, 1.1, 1.1, 1.1, x, 1.85, back + 2 + i * 2, 0, true);
        }
      this.table(0, back + 2, 2.3, 1.2);
      ledger(0, back + 2, 'Renn’s private cargo tally');
      this.keeperSpot = { pos: this.at(1.8, back + 3), yaw: 0, seated: false };
      this.inspectProp(
        left + 2,
        0,
        'Inspect the company marks',
        'Fresh Renn Maritime paint barely covers a fishing cooperative’s stamp. A smaller mark records the date of insurance.',
      );
      return true;
    }
    if (name.includes('Sail Loft')) {
      this.table(0, 0, Math.max(3, this.W - 4), 3);
      this.box(sm.cloth[0], this.W - 4, 0.025, 2.4, 0, 0.86, 0);
      this.shelf(left + 0.5, back + 2, Math.PI / 2, 3.5, 'cloth');
      for (let i = 0; i < 4; i++)
        this.cyl(
          sm.cloth[i],
          0.25,
          2.2,
          right - 0.8,
          1.1,
          back + 1 + i * 0.7,
          false,
          10,
        );
      this.inspectProp(
        0,
        0,
        'Inspect the cutting pattern',
        'A cutter’s mainsail, annotated with repair patches and measurements in three different hands.',
      );
      return true;
    }
    if (name.includes('Expedition Office')) {
      chart(0, back + 2);
      for (const x of [left + 1, right - 1])
        for (let z = 0; z < 3; z++) this.crate(x, z * 1.1, 0.8);
      this.shelf(left + 0.4, back + 1, Math.PI / 2, 3, 'jars');
      this.keeperSpot = {
        pos: this.at(0, back + 3.2),
        yaw: Math.PI,
        seated: false,
      };
      this.inspectProp(
        0,
        back + 2,
        'Read Bruni’s packing list',
        'Lanterns tested. Rope inspected. Food for the crossing and seven days beyond it. Every box carries a second signature.',
      );
      return true;
    }
    if (name.includes('Coach House')) {
      this.counter(0, back + 2, this.W - 4, 0);
      for (const x of [left + 2, right - 2]) {
        this.bench(x, 0, 3, Math.PI / 2);
        this.crate(x, back + 1, 0.8);
      }
      this.keeperSpot = { pos: this.at(0, back + 1), yaw: 0, seated: false };
      this.inspectProp(
        0,
        back + 2,
        'Read the coach board',
        'Elder Glen, the Wayfarer’s Rest and the port. Departures follow the road bells; the ostler holds a seat for late travellers.',
      );
      return true;
    }
    if (name.includes('Citadel')) {
      chart(0, 0);
      this.bookcase(left + 0.4, back + 2, Math.PI / 2, 3, 3);
      this.bookcase(right - 0.4, back + 2, -Math.PI / 2, 3, 3);
      this.inspectProp(
        0,
        0,
        'Study the approaches chart',
        'Reefs, channels and signal bearings, corrected in a careful hand after every winter storm. An older channel is crossed out in red.',
      );
      return true;
    }
    if (name.includes('Assembly Hall')) {
      for (const x of [-this.W / 4, this.W / 4]) {
        this.table(x, 0, this.W / 3, 2);
        this.bench(x, 1.4, this.W / 3, Math.PI);
        this.bench(x, -1.4, this.W / 3, 0);
      }
      for (let i = 0; i < 3; i++)
        this.box(sm.cloth[i + 1], 1.3, 2.4, 0.05, -3 + i * 3, 2.2, back + 0.3);
      this.dummy(left + 2, back + 2);
      this.keeperSpot = { pos: this.at(0, back + 2), yaw: 0, seated: false };
      this.inspectProp(
        0,
        back + 1,
        'Read the cadet duty board',
        'A rotating duty: harbour patrol, witness escort, infirmary supplies and night signal watch. Training continues beyond the ring.',
      );
      return true;
    }
    if (name.includes('Dormitory')) {
      for (const x of [left + 1.3, right - 1.3])
        for (const z of [back + 2, 1]) {
          this.box(m.timber, 1.7, 0.4, 2.5, x, 0.2, z, 0, true);
          this.box(sm.cloth[2], 1.55, 0.15, 2.3, x, 0.5, z);
          this.crate(x, z + 1.8, 0.5);
        }
      this.inspectProp(
        0,
        back + 1,
        'Read the cadets’ wall',
        'Practice times, a bad drawing of Hadrik and a list of names beside the words WHO OWES BREAKFAST. Dorian’s name appears twice.',
      );
      return true;
    }
    if (name.includes('Merchants’ Exchange')) {
      chart(0, 0);
      for (const x of [left + 1.2, right - 1.2]) {
        this.shelf(x, back + 1, x < 0 ? Math.PI / 2 : -Math.PI / 2, 3, 'jars');
        this.barrel(x, 1);
      }
      this.inspectProp(
        0,
        0,
        'Read the public cargo board',
        'Ships, cargo, origin, owner. Changes are signed in front of witnesses. There is room for anybody to check the sums.',
      );
      return true;
    }
    // The established tavern, home, smithy, armoury and library plans are already
    // structurally distinct; give the port versions their own contextual details.
    if (name.includes('Salty Anchor'))
      this.inspectProp(
        left + 1,
        1,
        'Inspect the old crew table',
        'Seven names surround a compass rose. Bess has kept one place clear, despite the evening crowd.',
      );
    if (name.includes('Drowned Lantern'))
      this.inspectProp(
        right - 1,
        1,
        'Inspect the lantern ledger',
        'Room accounts in ordinary ink. Other accounts appear only when the page is held toward the green lamp.',
      );
    if (name.includes('Communal Kitchen'))
      this.inspectProp(
        left + 1,
        1,
        'Read the kitchen tally',
        'Bowls first, debts later. The tally counts households and returning boats, not coins.',
      );
    if (name.includes('Keeper’s House'))
      this.inspectProp(
        left + 1,
        1,
        'Inspect the spare shutters',
        'The spare shutter has two openings. A third has been cut and filled again with a new piece of brass.',
      );
    return false;
  }

  private furnish() {
    if(this.portRoom())return;
    const { W, D, kind } = this;
    const back = -D / 2, left = -W / 2, right = W / 2;
    if (kind === 'home') {
      this.hearth(0, back + 0.45, 0);
      this.rug(0, 0.2, Math.min(3, W - 2), Math.min(2.2, D - 2));
      this.table(left + 1.5, 0.1, 1.4, 0.9);
      this.bench(left + 1.5, 0.85, 1.2, Math.PI);
      this.bench(left + 1.5, -0.65, 1.2, 0);
      this.seat(left + 1.5, 0.85, Math.PI);
      this.bed(right - 0.8, back + 1.2, 0);
      this.shelf(left + 0.3, back + 1.2, Math.PI / 2, 1.4, this.rnd() < 0.5 ? 'jars' : 'books');
      this.crate(right - 0.6, D / 2 - 1.5);
      this.barrel(right - 0.6, D / 2 - 2.5);
      this.smallProp(this.m.stone, left + 2.4, 0.9, 0.2, 0.11);
      this.inspectProp(left + 1.5, 0.1, 'Inspect the family table', 'A scratched table holds a loaf board, a chipped cup and the kind of little repairs people make when they plan to stay.');
      this.keeperSpot = { pos: this.at(0.8, back + 1.8), yaw: Math.PI * 0.9, seated: false };
    } else if (kind === 'tavern') {
      this.hearth(right - 0.45, back + D * 0.35, -Math.PI / 2);
      this.station('kitchen', right - 1.6, back + D * 0.35, 'the tavern hearth');
      // Bar along the back, barrels behind.
      const barLen = Math.min(W * 0.55, 6);
      this.counter(left + barLen / 2 + 0.6, back + 1.6, barLen, 0);
      for (let i = 0; i < Math.floor(barLen / 0.85); i++) this.barrel(left + 0.9 + i * 0.85, back + 0.5);
      this.shelf(left + barLen / 2 + 0.6, back + 0.2, 0, Math.min(barLen, 3), 'jars');
      this.keeperSpot = { pos: this.at(left + barLen / 2 + 0.6, back + 1.0), yaw: 0, seated: false };
      // Tables and benches filling the front of the room.
      const cols = W > 10 ? 3 : 2;
      for (let c = 0; c < cols; c++) {
        for (const rz of [0.15, 0.45]) {
          const x = left + (W * (c + 0.5)) / cols, z = back + D * (0.5 + rz * 0.75);
          if (z > D / 2 - 1.6 && Math.abs(x) < 1.6) continue; // keep the doorway clear
          this.table(x, z, 1.6, 0.9);
          this.bench(x, z + 0.75, 1.4, Math.PI);
          this.bench(x, z - 0.75, 1.4, 0);
          this.seat(x - 0.35, z + 0.75, Math.PI);
          this.seat(x + 0.35, z - 0.75, 0);
        }
      }
      for (const z of [back + D * 0.55, back + D * 0.78]) {
        this.smallProp(this.cloth[1], left + 1.2, 0.9, z, 0.12);
        this.smallProp(this.cloth[4], right - 1.2, 0.9, z + 0.1, 0.12);
      }
      this.inspectProp(left + 1.1, back + 1.0, 'Inspect the tavern bar', 'The shelves smell of ale and herbs. Chalk marks on the counter track tabs owed by regulars.');
      this.rug(right - 2.2, back + D * 0.35, 2, 1.6);
    } else if (kind === 'shop') {
      this.counter(0, back + D * 0.45, Math.min(W - 2, 5), 0);
      this.keeperSpot = { pos: this.at(0, back + D * 0.45 - 0.9), yaw: 0, seated: false };
      const goods = (['jars', 'bread', 'cloth', 'books'] as const)[this.door.spec.seed % 4];
      this.shelf(0, back + 0.25, 0, Math.min(W - 1, 4), goods);
      this.shelf(left + 0.3, back + D * 0.7, Math.PI / 2, 1.6, goods);
      this.shelf(right - 0.3, back + D * 0.7, -Math.PI / 2, 1.6, 'jars');
      this.crate(left + 0.7, D / 2 - 1.2);
      this.crate(left + 1.3, D / 2 - 1.0, 0.5);
      this.barrel(right - 0.7, D / 2 - 1.2);
      this.smallProp(this.m.stone, 0, 1.05, back + D * 0.45, 0.09);
      this.rug(0, D * 0.15, 2.4, 1.6);
      this.specialistShopDetails(back, left, right, D);
    } else if (kind === 'smithy') {
      this.hearth(0, back + 0.45, 0, true);
      this.cyl(this.m.stone, 0.35, 0.6, 0, 0.3, back + 2.6, true, 10);
      this.box(new THREE.MeshStandardMaterial({ color: 0x33363c, metalness: 0.8, roughness: 0.4 }), 0.8, 0.28, 0.32, 0, 0.74, back + 2.6);
      this.shelf(left + 0.3, 0, Math.PI / 2, Math.min(D - 2, 3), 'weapons');
      this.barrel(right - 0.7, back + 1.2);
      this.barrel(right - 0.7, back + 2.1);
      this.crate(right - 0.8, D / 2 - 1.4);
      for (const x of [-0.8, 0, 0.8]) this.box(this.m.timber, 0.12, 0.75, 0.12, x, 0.9, 0.2);
      this.station('forge', 0, back + 1.55, 'the forge');
      this.runestone(right - 0.8, back + 3.3, -Math.PI / 2);
      this.station('runestone', right - 1.5, back + 3.3, 'the runestone');
      this.inspectProp(left + 1.0, 0.3, 'Inspect the forge', 'An anvil, quench barrel and unfinished blades make it clear this forge is a workplace, not a showroom.');
      this.keeperSpot = { pos: this.at(0.9, back + 2.6), yaw: -Math.PI / 2, seated: false };
    } else if (kind === 'throne') {
      const g = grandMats(this.m);
      // The long carpet from the door to the dais, and two rows of columns.
      this.box(g.red, 3.2, 0.03, D - 5, 0, 0.015, 2.2);
      for (const sx of [-1, 1]) this.box(g.gold, 0.12, 0.031, D - 5, sx * 1.66, 0.016, 2.2);
      for (let z = back + 6; z < D / 2 - 2; z += 4.5) for (const sx of [-1, 1]) {
        this.cyl(g.wall, 0.5, 8.2, sx * (W / 2 - 3.2), 4.1, z, true, 16);
        this.box(g.gold, 1.2, 0.4, 1.2, sx * (W / 2 - 3.2), 7.9, z);
        this.box(g.floorDark, 1.3, 0.5, 1.3, sx * (W / 2 - 3.2), 0.25, z);
      }
      // The dais: three steps up to the throne.
      for (let k = 0; k < 3; k++) this.box(k === 2 ? g.red : g.floorDark, 9 - k * 1.8, 0.3, 5.2 - k * 1.0, 0, 0.15 + k * 0.3, back + 2.6 - k * 0.5, 0, true);
      const dy = 0.9;
      this.box(g.gold, 1.5, 0.5, 1.2, 0, dy + 0.25, back + 1.6, 0, true);
      this.box(g.red, 1.3, 0.12, 1.0, 0, dy + 0.56, back + 1.65);
      this.box(g.gold, 1.6, 3.0, 0.28, 0, dy + 1.5, back + 1.0, 0, true);
      this.box(g.red, 1.2, 2.2, 0.06, 0, dy + 1.5, back + 1.16);
      for (const sx of [-1, 1]) {
        this.box(g.gold, 0.18, 0.4, 1.0, sx * 0.72, dy + 0.75, back + 1.6);
        const point = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.45, 4), g.gold);
        point.position.set(sx * 0.5, dy + 3.2, back + 1.0);
        this.group.add(point);
      }
      {
        const point = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.6, 4), g.gold);
        point.position.set(0, dy + 3.3, back + 1.0);
        this.group.add(point);
      }
      // Banners of the Crown behind, braziers either side.
      for (const sx of [-1, 1]) {
        this.box(g.blue, 1.6, 5.2, 0.05, sx * 3.4, 4.2, back + 0.08);
        this.box(g.gold, 0.6, 0.6, 0.06, sx * 3.4, 4.6, back + 0.1, Math.PI / 4);
        this.brazier(sx * 5.4, back + 3.6);
      }
      this.keeperSpot = { pos: this.at(0, back + 1.75, dy), yaw: 0, seated: true };
      for (const sx of [-1, 1]) for (const z of [back + 6, back + 9]) this.seat(sx * 3.6, z, -sx * Math.PI / 2, false);
      this.inspectProp(2.6, back + 4.6, 'Inspect the throne', 'The Throne of Cresha: gold over oak older than the palace. The Sunwheel is worked into its back, worn smooth by four centuries of kings leaning against it.');
    } else if (kind === 'temple') {
      const g = grandMats(this.m);
      this.box(g.blue, 2.4, 0.03, D - 4, 0, 0.015, 1.5);
      // The altar under the great Sunwheel.
      this.box(g.floorDark, 6, 0.4, 3, 0, 0.2, back + 2.2, 0, true);
      this.box(g.wall, 3.2, 1.1, 1.3, 0, 0.95, back + 2.2, 0, true);
      this.box(g.gold, 3.4, 0.08, 1.5, 0, 1.54, back + 2.2);
      const wheel = new THREE.Mesh(new THREE.CircleGeometry(2.6, 40), g.sun);
      wheel.position.set(0, 4.8, back + 0.07);
      this.group.add(wheel);
      for (let i = 0; i < 5; i++) {
        const x = -1.2 + i * 0.6;
        this.cyl(this.m.plaster, 0.05, 0.3, x, 1.73, back + 2.0, false, 8);
        const f = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.12, 6), sharedMats().flameCore);
        f.position.set(x, 1.95, back + 2.0);
        this.group.add(f);
        this.flames.push(f);
      }
      this.wants.push({ pos: this.at(0, back + 2.6, 3), color: 0xffd080, intensity: 6, distance: 12, decay: 1.4, fire: false });
      // Pews either side of the aisle, facing the altar.
      for (let z = back + 6; z < D / 2 - 2.5; z += 1.7) for (const sx of [-1, 1]) {
        const len = Math.min(4.6, W / 2 - 2.2);
        this.bench(sx * (1.6 + len / 2), z, len, 0);
        this.box(this.m.planks, len, 0.6, 0.06, sx * (1.6 + len / 2), 0.75, z + 0.2);
        this.seat(sx * (1.6 + len / 2), z, Math.PI);
      }
      this.keeperSpot = { pos: this.at(0, back + 4.2), yaw: 0, seated: false };
      this.inspectProp(1.8, back + 3.6, 'Inspect the Sunwheel', 'The Dawn’s great wheel: twelve spokes, a ring, a point at the centre. The same mark is cut into the standing stones above Elder Glen and over the crypt door. The priests call it the oldest prayer in Cresha. Nobody can say who first carved it.');
    } else if (kind === 'library') {
      const g = grandMats(this.m);
      // Book-lined walls, a long carpet, reading tables, a lectern and a globe.
      for (const sx of [-1, 1]) for (let z = back + 2.4; z < D / 2 - 2.4; z += 3.4) this.bookcase(sx * (W / 2 - 0.7), z, -sx * Math.PI / 2, 3.0, 5.2);
      for (const sx of [-1, 1]) this.bookcase(sx * (W / 4 + 0.6), back + 0.5, 0, Math.min(5, W / 2 - 3), 5.6);
      this.box(g.red, 2.2, 0.03, D - 4, 0, 0.015, 1.5);
      for (const z of [back + D * 0.45, back + D * 0.7]) for (const sx of [-1, 1]) {
        this.table(sx * 3.2, z, 2.6, 1.1);
        this.seat(sx * 3.2 - 0.6, z + 0.85, Math.PI);
        this.seat(sx * 3.2 + 0.6, z - 0.85, 0);
        const f = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.12, 6), sharedMats().flameCore);
        f.position.set(sx * 3.2, 1.05, z);
        this.group.add(f);
        this.flames.push(f);
      }
      // The desk at the back where the keeper works.
      this.counter(0, back + 3.4, 3.4, 0);
      this.keeperSpot = { pos: this.at(0, back + 2.5), yaw: 0, seated: false };
      this.box(this.m.timber, 0.5, 1.1, 0.5, 2.6, 0.55, back + 5.2, 0, true);
      this.box(this.m.timber, 0.8, 0.06, 0.6, 2.6, 1.15, back + 5.2, -0.5);
      this.box(g.floor, 0.7, 0.04, 0.5, 2.6, 1.2, back + 5.2, -0.5);
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.42, 18, 12), new THREE.MeshStandardMaterial({ color: 0x3a6a8a, roughness: 0.6 }));
      globe.position.set(-2.6, 1.3, back + 5.2);
      this.group.add(globe);
      this.box(g.gold, 0.08, 0.9, 0.08, -2.6, 0.45, back + 5.2);
      this.inspectProp(2.6, back + 5.6, 'Read the open folio', 'A chronicle of the summoned. Four heroes in eighty years, twenty years apart, each arriving “as the old wheel turns”. The margins are crowded with a later hand: Sunwheel stones, Elder Glen, the Gravewood. Someone here has been asking the same questions you are.');
    } else {
      // A hall or warehouse: stacked goods, a clerk's desk.
      for (let i = 0; i < 10; i++) {
        const x = left + 1 + this.rnd() * (W - 2), z = back + 1 + this.rnd() * (D * 0.6);
        if (this.rnd() < 0.5) this.crate(x, z, 0.6 + this.rnd() * 0.5);
        else this.barrel(x, z);
      }
      this.table(right - 1.6, D / 2 - 2.2, 1.6, 0.8);
      this.keeperSpot = { pos: this.at(right - 1.6, D / 2 - 3.0), yaw: 0, seated: false };
    }
  }

  /** Lights by the hour outside: bright windows by day, a glow at dusk, dark at night. */
  setDaylight(day: number, hour = 12) {
    if (this.light) return this.light.setHour(hour, 1 - day);
    this.windowMat.color.setRGB(0.08, 0.1, 0.18).lerp(new THREE.Color(1.0, 0.94, 0.8), day);
    const sun = Math.pow(Math.max(0, day), 1.5);
    for (const b of this.sunBeams) {
      b.light.intensity = b.base * sun;
      b.light.visible = sun > 0.02;
      b.beam.uniforms.uI.value = sun;
      b.glass.color.setRGB(1, 0.95, 0.86).multiplyScalar(0.15 + 2.6 * sun);
    }
    if (this.motes) this.motes.mat.opacity = 0.75 * sun;
  }

  update(dt: number) {
    this.t += dt;
    if (this.light) return this.light.update(dt);
    for (const b of this.sunBeams) b.beam.uniforms.uT.value = this.t;
    // Dust drifting in the sunbeams.
    if (this.motes && this.motes.mat.opacity > 0.01) {
      const a = this.motes.points.geometry.getAttribute('position') as THREE.BufferAttribute;
      const p = a.array as Float32Array, v = this.motes.vel, bx = this.motes.box;
      for (let i = 0; i < p.length; i += 3) {
        p[i] += (v[i] + Math.sin(this.t * 0.7 + i) * 0.01) * dt;
        p[i + 1] += v[i + 1] * dt;
        p[i + 2] += (v[i + 2] + Math.cos(this.t * 0.5 + i) * 0.01) * dt;
        if (p[i + 1] < bx.min.y) p[i + 1] = bx.max.y;
        if (p[i] < bx.min.x) p[i] = bx.max.x; else if (p[i] > bx.max.x) p[i] = bx.min.x;
        if (p[i + 2] < bx.min.z) p[i + 2] = bx.max.z; else if (p[i + 2] > bx.max.z) p[i + 2] = bx.min.z;
      }
      a.needsUpdate = true;
    }
    // Torch flames lick and sway.
    this.flames.forEach((f, i) => {
      const k = 1 + Math.sin(this.t * 11 + i * 1.7) * 0.12 + Math.sin(this.t * 23 + i) * 0.06;
      f.scale.set(1, k, 1);
      f.rotation.z = Math.sin(this.t * 3.1 + i) * 0.08;
    });
    if (this.fire) {
      const f = 0.85 + Math.sin(this.t * 9.1) * 0.08 + Math.sin(this.t * 23.7) * 0.05 + Math.sin(this.t * 3.3) * 0.05;
      if (this.fire.light) this.fire.light.intensity = (this.kind === 'smithy' ? 12 : this.kind === 'undercity' ? 10 : 8) * f;
      this.fire.mat.emissiveIntensity = (this.kind === 'smithy' ? 2.6 : 1.8) * f;
    }
  }

  dispose() {
    this.light?.dispose();
    for (const b of this.sunBeams) {
      b.light.shadow.dispose();
      b.beam.dispose();
      b.glass.dispose();
    }
    this.sunBeams = [];
    this.motes?.mat.dispose();
    this.motes = null;
    for (const l of this.borrowed) {
      l.distance = 8;
      l.decay = 2;
      this.lender?.returnLight(l);
    }
    this.borrowed = [];
    for (const c of this.colliders) physics.removeStatic(c);
    this.colliders = [];
    this.scene.remove(this.group);
    this.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) mesh.geometry.dispose();
    });
  }
}

// ---- the guild hall's painted boards ---------------------------------------------------
/** The Quest Wall: notices pinned in rank columns (D to S), and wax-sealed bounty posters. */
function questWallTexture(columns: number[], bounties: number) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#4a3220';
  g.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 14; i++) {
    g.fillStyle = i % 2 ? 'rgba(0,0,0,.07)' : 'rgba(255,255,255,.03)';
    g.fillRect(0, i * 19, c.width, 19);
  }
  let r = 7;
  const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  const ranks = ['D', 'C', 'B', 'A', 'S'];
  const colW = 140;
  g.textAlign = 'center';
  ranks.forEach((rk, i) => {
    const x0 = 20 + i * colW;
    g.fillStyle = '#d9b15a';
    g.font = '700 22px IM Fell English SC, serif';
    g.fillText(rk, x0 + colW / 2 - 10, 26);
    for (let k = 0; k < Math.min(4, columns[i] ?? 0); k++) {
      const x = x0 + 12 + rnd() * 20, y = 38 + k * 52 + rnd() * 6, w = 82 + rnd() * 14, h = 46;
      g.save();
      g.translate(x + w / 2, y + h / 2);
      g.rotate((rnd() - 0.5) * 0.12);
      g.fillStyle = ['#efe3c2', '#f4ead0', '#e8d9b0'][k % 3];
      g.fillRect(-w / 2, -h / 2, w, h);
      g.fillStyle = '#5a4a3a';
      for (let l = 0; l < 4; l++) g.fillRect(-w / 2 + 6, -h / 2 + 8 + l * 9, w - 12 - (l % 2) * 18, 2);
      g.fillStyle = '#b8402e';
      g.beginPath(); g.arc(0, -h / 2 + 3, 3.5, 0, 7); g.fill();
      g.restore();
    }
  });
  // The bounty panel: posters with a face and a red wax seal.
  const bx = 20 + 5 * colW + 16;
  g.fillStyle = '#2e1e12';
  g.fillRect(bx - 8, 8, c.width - bx - 4, c.height - 16);
  g.fillStyle = '#e8c766';
  g.font = '700 20px IM Fell English SC, serif';
  g.fillText('WANTED', bx + (c.width - bx) / 2 - 6, 30);
  for (let k = 0; k < Math.min(3, bounties); k++) {
    const x = bx + 10 + k * 88, y = 44, w = 78, h = 112 + (k % 2) * 30;
    g.fillStyle = '#e6d3a4';
    g.fillRect(x, y, w, h);
    g.fillStyle = '#3a2a1a';
    g.beginPath(); g.ellipse(x + w / 2, y + 42, 18, 22, 0, 0, 7); g.fill();
    g.fillRect(x + w / 2 - 22, y + 62, 44, 18);
    for (let l = 0; l < 3; l++) g.fillRect(x + 8, y + 90 + l * 8, w - 16, 2);
    g.fillStyle = '#9a1a14';
    g.beginPath(); g.arc(x + w - 14, y + h - 14, 9, 0, 7); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** The Rank Ladder: carved rungs, a name or two burnt into each. */
function rankLadderTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 400;
  const g = c.getContext('2d')!;
  g.fillStyle = '#3a2614';
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = '#d9b15a';
  g.lineWidth = 6;
  g.strokeRect(6, 6, c.width - 12, c.height - 12);
  g.fillStyle = '#e8c766';
  g.font = '700 26px IM Fell English SC, serif';
  g.textAlign = 'center';
  g.fillText('THE RANK LADDER', c.width / 2, 40);
  const ranks = ['SSS', 'SS', 'S', 'A', 'B', 'C', 'D'];
  ranks.forEach((rk, i) => {
    const y = 72 + i * 46;
    g.fillStyle = 'rgba(217,177,90,.25)';
    g.fillRect(24, y, c.width - 48, 36);
    g.fillStyle = '#e8c766';
    g.font = '700 20px IM Fell English SC, serif';
    g.textAlign = 'left';
    g.fillText(rk, 36, y + 25);
    g.fillStyle = 'rgba(240,226,190,.7)';
    for (let k = 0; k < Math.max(1, i); k++) g.fillRect(110 + k * 70, y + 16, 54, 3);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** The Hunt Map's table top: the land in sepia, hatched mountains and a compass rose. */
function huntMapTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 332;
  const g = c.getContext('2d')!;
  const bg = g.createLinearGradient(0, 0, 0, c.height);
  bg.addColorStop(0, '#efdcae'); bg.addColorStop(1, '#d6bd87');
  g.fillStyle = bg;
  g.fillRect(0, 0, c.width, c.height);
  let r = 11;
  const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  g.strokeStyle = 'rgba(90,60,30,.55)';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(20, 200);
  for (let i = 0; i < 30; i++) g.lineTo(20 + i * 16, 200 + Math.sin(i * 0.7) * 40 + (rnd() - 0.5) * 20);
  g.stroke();
  for (let i = 0; i < 26; i++) {
    const x = rnd() * c.width, y = rnd() * c.height * 0.6;
    g.beginPath(); g.moveTo(x - 10, y + 8); g.lineTo(x, y - 8); g.lineTo(x + 10, y + 8); g.stroke();
  }
  g.fillStyle = 'rgba(70,104,128,.5)';
  g.beginPath(); g.ellipse(400, 260, 90, 50, 0.3, 0, 7); g.fill();
  g.strokeStyle = '#5a4326';
  g.lineWidth = 6;
  g.strokeRect(4, 4, c.width - 8, c.height - 8);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---- light and grime -----------------------------------------------------------------------
let cookie: THREE.CanvasTexture | null = null;
/** A window's panes as a spot light's cookie: four panes, a cross of mullions, soft edges. */
function windowCookie() {
  if (cookie) return cookie;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, 128, 128);
  g.filter = 'blur(3px)';
  g.fillStyle = '#fff';
  const x0 = 30, y0 = 26, w = 68, h = 76, bar = 6;
  for (const [px, py] of [[0, 0], [1, 0], [0, 1], [1, 1]]) g.fillRect(x0 + px * (w / 2 + bar / 2), y0 + py * (h / 2 + bar / 2), w / 2 - bar / 2, h / 2 - bar / 2);
  cookie = new THREE.CanvasTexture(c);
  cookie.colorSpace = THREE.SRGBColorSpace;
  return cookie;
}

let grimeTex: THREE.CanvasTexture | null = null;
/** Four floor decals in one atlas: tracked mud, straw, a dark stain, dust along a wall. */
function grimeAtlas() {
  if (grimeTex) return grimeTex;
  const S = 256, c = document.createElement('canvas');
  c.width = c.height = S * 2;
  const g = c.getContext('2d')!;
  let seed = 7;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const blob = (cx: number, cy: number, rad: number, col: string, a: number) => {
    const grd = g.createRadialGradient(cx, cy, 0, cx, cy, rad);
    grd.addColorStop(0, col.replace('A', String(a)));
    grd.addColorStop(1, col.replace('A', '0'));
    g.fillStyle = grd;
    g.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
  };
  // 0: mud tracked in (top-left cell): blotches and boot prints.
  for (let i = 0; i < 40; i++) blob(40 + r() * 176, 40 + r() * 176, 10 + r() * 40, 'rgba(62,46,30,A)', 0.35);
  for (let i = 0; i < 10; i++) {
    g.fillStyle = 'rgba(48,34,22,0.45)';
    g.beginPath();
    g.ellipse(70 + (i % 2) * 40 + r() * 20, 30 + i * 20, 9, 16, 0.2, 0, Math.PI * 2);
    g.fill();
  }
  // 1: straw (top-right cell).
  g.lineCap = 'round';
  for (let i = 0; i < 160; i++) {
    const x = S + 30 + r() * 196, y = 30 + r() * 196, a = r() * Math.PI, l = 10 + r() * 26;
    g.strokeStyle = `rgba(${190 + r() * 40},${160 + r() * 30},${90 + r() * 30},${0.6 + r() * 0.4})`;
    g.lineWidth = 1 + r() * 2;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
  }
  // 2: an old dark stain (bottom-left).
  for (let i = 0; i < 18; i++) blob(128 + (r() - 0.5) * 90, S + 128 + (r() - 0.5) * 90, 20 + r() * 50, 'rgba(30,24,18,A)', 0.3);
  // 3: dust and grit gathered along a wall (bottom-right): dense at one edge.
  for (let i = 0; i < 900; i++) {
    const x = S + r() * S, y = S + r() * S;
    const k = 1 - (x - S) / S;
    if (r() > k * k) continue;
    g.fillStyle = `rgba(${90 + r() * 40},${80 + r() * 30},${64 + r() * 20},${0.25 + r() * 0.4})`;
    g.fillRect(x, y, 1 + r() * 3, 1 + r() * 3);
  }
  for (let i = 0; i < 12; i++) blob(S + 20 + r() * 40, S + 20 + r() * 216, 30 + r() * 30, 'rgba(70,60,48,A)', 0.3);
  grimeTex = new THREE.CanvasTexture(c);
  grimeTex.colorSpace = THREE.SRGBColorSpace;
  return grimeTex;
}
