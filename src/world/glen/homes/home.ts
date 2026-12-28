import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import { Q } from '../../../core/settings';
import type { Interactable } from '../../../dungeon/instance';
import { physics } from '../../../physics/physics';
import type { Renderer } from '../../../render/renderer';
import { paintedBoards, stationHook } from '../../interior';
import { fires, RoomAir } from '../../rooms/air';
import { PAINTED } from '../../rooms/dress';
import { picturesReady } from '../../rooms/shade';
import { pictured, surface } from '../../rooms/stuff';
import type { Obstacle } from '../valley.js';
import type { Deed } from './bones';
import type { Built, Pile } from './build.worker';
import { HomeLight, type Lodging } from './light';
import type { Site } from './sites';

// One house you can walk into, while it is near: its room put together and lit
// in the background, standing exactly inside the walls you see from the street.

/** What the houses ask of the game. */
export interface HomeHooks {
  /** read something: a title and what it says */
  read(title: string, text: string): void;
  rest(name: string): void;
  sleep(name: string): void;
  trade(name: string, stock: [string, number][]): void;
  herbs(name: string): void;
  guild: { wall(): void; map(): void; ladder(): void; quartermaster(): void };
}
let worker: Worker | null = null;
const waiting = new Map<number, (b: Built) => void>();
/** Have a room put together (a tenth of a second, on another thread). */
export function order(site: Site) {
  if (!worker) {
    worker = new Worker(new URL('./build.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<Built>) => { waiting.get(e.data.id)?.(e.data); waiting.delete(e.data.id); };
    worker.onerror = (e) => console.error('house builder', e.message);
  }
  const id = ++orders;
  return new Promise<Built>((done) => {
    waiting.set(id, done);
    worker!.postMessage({ id, site, props: new URL(`${import.meta.env.BASE_URL}assets/rooms/props.bin`, document.baseURI).href, rays: Q.post ? 44 : 32, texels: Q.post ? 6400 : 3800 });
  });
}
let orders = 0;
const breathe = () => new Promise<void>((done) => setTimeout(done));
const BOARDS: Record<string, 'wall' | 'map' | 'ladder'> = { 'quest wall': 'wall', 'hunt map': 'map', 'rank ladder': 'ladder' };

export class Home {
  readonly group = new THREE.Group();
  readonly interactables: Interactable[] = [];
  ready = false;
  gone = false;
  /** how clear its windows are to look through, 0..1 */
  clear = 0;
  light: HomeLight | null = null;
  night = 0;
  readonly stats = { triangles: 0, meshes: 0, built: 0, longest: 0, ready: 0 };
  private readonly colliders: RAPIER.Collider[] = [];
  private portals: Built['portals'] = [];
  private dust: RoomAir | null = null;
  private readonly place = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  private readonly inner: { m: THREE.Object3D; x: number; z: number; yaw: number }[] = [];
  private readonly meshes: THREE.Mesh[] = [];
  private shown = 0;

  constructor(readonly site: Site, readonly lodging: Lodging, private readonly r: Renderer, private readonly others: Obstacle[], private readonly mine: number, private readonly hooks: HomeHooks) {
    this.turn.setFromAxisAngle(new THREE.Vector3(0, 1, 0), site.a);
    this.place.compose(new THREE.Vector3(site.x, site.y, site.z), this.turn, new THREE.Vector3(1, 1, 1));
    this.group.name = `inside ${site.name}`;
    this.group.matrixAutoUpdate = false;
    this.group.matrix.copy(this.place);
    this.group.visible = false;
  }
  /** From the room's coordinates to the world's. */
  at(x: number, y: number, z: number) { return new THREE.Vector3(x, y, z).applyMatrix4(this.place); }

  async build() {
    const t0 = performance.now(), { site } = this, built = await order(site);
    if (this.gone) return;
    this.stats.built = built.took;
    let mark = performance.now();
    const lap = async () => { this.stats.longest = Math.max(this.stats.longest, performance.now() - mark); await breathe(); mark = performance.now(); return this.gone; };
    this.boards(built);
    for (const p of built.piles) { this.group.add(this.mesh(p)); if (performance.now() - mark > 3 && (await lap())) return; }
    for (const l of built.leaves) {
      const swing = new THREE.Group();
      swing.matrixAutoUpdate = false;
      for (const p of l.piles) swing.add(this.mesh(p));
      this.group.add(swing);
      this.inner.push({ m: swing, x: l.x, z: l.z, yaw: 0 });
    }
    if (built.flames.length) this.group.add(fires(built.flames));
    this.group.updateMatrixWorld(true);
    if (await lap()) return;
    this.solids(built);
    this.deeds(built);
    if (await lap()) return;
    this.portals = built.portals;
    this.light = new HomeLight(site.name, built, this.place, this.lodging, this.r, this.others, this.mine, { x: 0, y: site.door.h / 2, z: site.D / 2 + 0.14, w: site.door.w, h: site.door.h });
    this.light.night = this.night;
    const solved = this.light.solve(true);
    await picturesReady();
    try { await this.r.renderer.compileAsync(this.group, this.r.camera, this.r.scene); } catch { /* (drawn all the same) */ }
    await solved;
    if (this.gone) return;
    for (const m of this.meshes) m.visible = false;
    this.ready = true;
    this.stats.ready = performance.now() - t0;
    if (new URLSearchParams(location.search).has('debug')) console.log(`[house] ${site.name}: ${JSON.stringify({ ...Object.fromEntries(Object.entries(this.stats).map(([k, n]) => [k, Math.round(n)])), solved: Math.round(this.light.stats.solved) })}`);
  }
  /** Its things go to the graphics card a few at a time. True when all of them are there. */
  reveal() {
    if (this.shown >= this.meshes.length) return true;
    for (let i = 0; i < 3 && this.shown < this.meshes.length; i++) this.meshes[this.shown++].visible = true;
    return false;
  }

  private mesh(p: Pile) {
    const g = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(p.attributes)) g.setAttribute(k, new THREE.BufferAttribute(a.array, a.size, a.normalized).onUpload(drop));
    g.setIndex(new THREE.BufferAttribute(p.index, 1).onUpload(drop));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), p.radius + 20);
    const m = new THREE.Mesh(g, this.lodging.paint(p.material in BOARDS ? pictured(p.material, () => new THREE.Texture()) : (PAINTED[p.material]?.() ?? surface(p.material))));
    m.name = `room ${p.material}`;
    m.userData.casts = p.shadow;
    m.receiveShadow = true;
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    this.stats.triangles += p.index.length / 3;
    this.stats.meshes++;
    this.meshes.push(m);
    return m;
  }
  /** The guild's boards, painted as the game stands today. */
  private boards(b: Built) {
    if (!b.piles.some((p) => p.material in BOARDS)) return;
    const maps = paintedBoards('glen');
    for (const [name, k] of Object.entries(BOARDS)) {
      const m = pictured(name, () => maps[k]);
      if (m.map !== maps[k]) { m.map?.dispose(); m.map = maps[k]; }
      (this.lodging.paint(m) as THREE.MeshStandardMaterial).map = maps[k];
    }
  }
  private solids(b: Built) {
    for (const s of b.solids) {
      const q = this.turn.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(s.rx, s.ry, 0, 'YXZ')));
      this.colliders.push(physics.addBox(this.at(s.x, s.y, s.z), new THREE.Vector3(s.w / 2, s.h / 2, s.d / 2), q));
    }
  }
  private deeds(b: Built) {
    for (const { x, y, z, radius, label, deed } of b.deeds) {
      const kind = deed[0] === 'station' ? deed[1] : '';
      this.interactables.push({
        pos: this.at(x, y, z), radius, level: 1.4,
        label: () => (!kind ? label : kind === 'alchemy' ? 'Brew at the still' : stationHook.label?.(kind) ?? ''),
        enabled: () => this.ready && (!kind || kind === 'alchemy' || !!stationHook.use),
        action: () => this.act(deed),
      });
    }
  }
  private act(d: Deed) {
    const { hooks } = this;
    if (d[0] === 'trade') hooks.trade(d[1], d[2]);
    else if (d[0] === 'read') hooks.read(d[1], d[2]);
    else if (d[0] === 'guild') hooks.guild[d[1]]();
    else if (d[0] !== 'station') hooks[d[0]](d[1]);
    else if (d[1] === 'alchemy') hooks.herbs(d[2]);
    else stationHook.use?.(d[1], d[2], 0);
  }

  /** Turn the inside of the doors with their leaves (radians). */
  swing(yaws: number[]) {
    this.inner.forEach((l, i) => {
      const a = yaws[i] ?? 0;
      if (l.yaw === a) return;
      l.yaw = a;
      l.m.matrix.makeTranslation(l.x, 0, l.z).multiply(new THREE.Matrix4().makeRotationY(a)).multiply(new THREE.Matrix4().makeTranslation(-l.x, 0, -l.z));
      l.m.updateMatrixWorld(true);
    });
  }

  /** You came in, or went out: whose furniture throws shadows, and whose dust dances. */
  enter(here: boolean) {
    for (const m of this.meshes) { m.castShadow = here && m.userData.casts; m.renderOrder = here ? -1 : 1; }
    if (here && !this.dust && Q.post && this.portals.length) {
      const u = this.lodging.room;
      this.dust = new RoomAir({ portals: this.portals, flames: [], lo: u.uBoxLo.value, hi: u.uBoxHi.value }, 0, 260, true);
      this.group.add(this.dust.group);
      this.dust.group.updateMatrixWorld(true);
    } else if (!here && this.dust) {
      this.dust.group.removeFromParent();
      this.dust.dispose();
      this.dust = null;
    }
  }
  stir(dt: number) {
    if (!this.dust) return;
    const u = this.lodging.room;
    this.dust.sun(u.uSunIn.value, u.uSunHue.value, 0.01);
    this.dust.update(dt, this.r.camera, this.r.renderer.domElement.height);
  }

  dispose() {
    this.gone = true;
    this.enter(false);
    this.group.removeFromParent();
    this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    for (const c of this.colliders) physics.removeStatic(c);
    this.colliders.length = 0;
    this.light?.dispose();
  }
}
/** (The processor's copy is not needed once the card has it.) */
function drop(this: THREE.BufferAttribute) { this.array = new (this.array.constructor as Uint8ArrayConstructor)(0) as never; }
