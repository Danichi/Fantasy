import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import { Q } from '../../../core/settings';
import type { Interactable } from '../../../dungeon/instance';
import { physics } from '../../../physics/physics';
import type { Renderer } from '../../../render/renderer';
import { STYLE } from '../../../render/stylize';
import { flicker } from '../../rooms/air';
import { heightAt } from '../../terrainHeight';
import type { Valley } from '../valley.js';
import { Doors, type LeafAt } from './doors';
import { Home, type HomeHooks } from './home';
import { Lodging } from './light';
import { FLOOR } from './plan';
import { sitesOf, type Site } from './sites';

// Elder Glen's houses, all of them open: doors on hinges, and a room behind
// each. Only the rooms near you are built; the walls, floors and doorways you
// walk through are always there.

const UPRIGHT = new THREE.Vector3(0, 1, 0);
/** metres from a house's walls at which its room is built, let go of, and seen through the glass */
const NEAR = 24, FAR = 40, GLASS = 13;

interface Place { site: Site; mine: number; leaves: number[]; c: number; s: number; far: number; home: Home | null; asked: boolean }

export class Homes {
  readonly doors: Doors;
  readonly sites: Site[];
  /** the house you stand in */
  here: Home | null = null;
  private readonly places: Place[];
  private readonly slots: Lodging[] = [];
  private readonly free: Lodging[] = [];
  private building: Home | null = null;
  private current: Home | null = null;
  private relit = 0;
  private readonly most = Q.post ? 5 : 2;

  constructor(private readonly v: Valley, private readonly r: Renderer, private readonly scene: THREE.Object3D, private readonly hooks: HomeHooks, private readonly list: Interactable[], private readonly you: () => THREE.Vector3, free: () => boolean) {
    this.doors = new Doors(v);
    scene.add(this.doors.group);
    this.sites = sitesOf(v.lots, heightAt);
    this.places = this.sites.map((site) => {
      const mine = v.obstacles.findIndex((o) => o.hollow === site.id), leaves = v.leaves.flatMap((l, i) => (l.id === site.id || (site.door.leaves === 2 && l.id === site.id + 1) ? [i] : []));
      walls(site, v.obstacles[mine]);
      return { site, mine, leaves, c: Math.cos(site.a), s: Math.sin(site.a), far: 1e9, home: null, asked: false };
    });
    for (const p of this.places) {
      const at = this.out(p, 0, p.site.kind === 'mill' ? 4.6 : p.site.D / 2 + 0.2), door = this.leaf(p);
      list.push({
        pos: new THREE.Vector3(at.x, p.site.y + 0.4, at.z), radius: p.site.door.leaves === 2 ? 2.6 : 1.7, level: 1.4,
        label: () => (p.asked ? '…' : `${door.want ? 'Close' : 'Open'} the door`), enabled: free,
        action: () => { if (door.want) this.swing(p, 0); else p.asked = true; },
      });
    }
  }
  private leaf(p: Place): LeafAt { return this.doors.leaves[p.leaves[0]]; }
  /** A point of a house's own ground plan, in the world. */
  private out(p: Place, x: number, z: number) { return { x: p.site.x + x * p.c + z * p.s, z: p.site.z - x * p.s + z * p.c }; }
  private within(p: Place, at: THREE.Vector3, pad = 0) {
    const dx = at.x - p.site.x, dz = at.z - p.site.z, x = dx * p.c - dz * p.s, z = dx * p.s + dz * p.c;
    return { x, z, off: Math.hypot(Math.max(0, Math.abs(x) - p.site.W / 2 - pad), Math.max(0, Math.abs(z) - p.site.D / 2 - pad)) };
  }
  private swing(p: Place, to: number) { for (const i of p.leaves) this.doors.leaves[i].want = to; }

  /** Is this point under one of these roofs? */
  indoors(at: THREE.Vector3) { return this.places.some((p) => p.far < 30 && this.within(p, at, 0.15).off === 0 && at.y > p.site.y - 0.6 && at.y < p.site.y + p.site.eave + 6); }
  /** The doorstep of the house this point is in, if it is in one. */
  doorstep(at: THREE.Vector3) {
    const p = this.places.find((q) => this.within(q, at, 0.3).off === 0);
    if (!p) return null;
    const o = this.out(p, 0, p.site.D / 2 + 1.7);
    return new THREE.Vector3(o.x, heightAt(o.x, o.z), o.z);
  }

  update(dt: number, night: number, living = true) {
    if (!living) { // (you are in the Dark, a dungeon, or a room elsewhere)
      for (const p of this.places) { p.far = 1e9; p.asked = false; if (p.home) this.drop(p); }
      for (const b of this.v.live.box) b.w = 0;
      STYLE.roomBox.value.w = 0;
      return;
    }
    const at = this.you();
    let inside: Place | null = null, next: Place | null = null;
    for (const p of this.places) {
      p.far = Math.abs(at.x - p.site.x) + Math.abs(at.z - p.site.z) > 90 ? 1e9 : this.within(p, at).off;
      if (p.far === 0 && at.y > p.site.y - 0.6 && at.y < p.site.y + p.site.eave + 6) inside = p;
      if (p.asked) { // (the door waits the moment it takes for the room behind it)
        if (p.far > 6) p.asked = false;
        else if (p.home?.ready && (p.home.clear > 0.1 || !Q.post)) { p.asked = false; this.swing(p, this.within(p, at).z > p.site.D / 2 + 0.1 ? 1 : -1); }
      }
      if (p.far > FAR * 0.85 && this.leaf(p).want) this.swing(p, 0);
      if (p.home && p.far > FAR && p !== inside) this.drop(p);
      if (!p.home && p.far < NEAR && (!next || p.far - (p.asked ? 99 : 0) < next.far - (next.asked ? 99 : 0))) next = p;
    }
    if (next && !this.building) this.settle(next);
    this.doors.update(dt);

    // Whose room it is: the one you are in, or the open one you are about to walk into.
    this.here = inside?.home?.ready ? inside.home : null;
    const by = this.places.filter((p) => p.home?.ready).sort((a, b) => a.far - b.far);
    const near = this.here ?? by.find((p) => p.far < 5 && this.leaf(p).open)?.home ?? null;
    if (near !== this.current) { this.current?.enter(false); near?.enter(true); this.current = near; }
    if (this.here) this.here.light!.lend(this.r.camera, at); else STYLE.roomBox.value.w = 0;

    let stale = 1, worst: Home | null = null, n = 0;
    const { live } = this.v;
    for (const p of by) {
      const home = p.home!, open = Math.abs(this.leaf(p).open), own = home === near;
      const want = own || open ? 1 : near && this.here ? 0 : Q.post ? 1 - THREE.MathUtils.smoothstep(p.far, GLASS * 0.6, GLASS) : 0;
      home.clear += Math.sign(want - home.clear) * Math.min(Math.abs(want - home.clear), dt * 1.8);
      const seen = home.clear > 0.01;
      home.group.visible = seen;
      if (!seen) continue;
      if (!home.reveal()) home.clear = Math.min(home.clear, 0.02);
      if (n < live.at.length) {
        const m = p.site.kind === 'mill' ? 4.4 : 0;
        live.at[n].set(p.site.x, p.site.z, p.c, p.s);
        live.box[n++].set((m || p.site.W / 2 + 0.45) + 0.35, (m || p.site.D / 2 + 0.45) + 0.35, p.site.y + p.site.eave + 1.2, home.clear);
      }
      home.night = night;
      home.light!.update(dt, home === this.here, open, night);
      home.swing(p.leaves.map((i) => this.doors.leaves[i].yaw - this.doors.leaves[i].leaf.yaw));
      home.stir(dt);
      const s = home.light!.stale * (own ? 4 : 1);
      if (s > stale) { stale = s; worst = home; }
    }
    for (; n < live.at.length; n++) live.box[n].w = 0;
    if (n) flicker(dt);
    this.relit -= dt;
    if (worst && this.relit < 0) { this.relit = worst === near ? 0.3 : 0.8; void worst.light!.solve(); }
  }

  /** Build the room of a house you are coming to. */
  private settle(p: Place) {
    let lodging = this.free.pop();
    if (!lodging) {
      if (this.slots.length >= this.most) {
        const last = this.places.filter((q) => q.home && q.home !== this.current && !this.leaf(q).open).sort((a, b) => b.far - a.far)[0];
        if (!last || (last.far < p.far + 5 && !p.asked)) return;
        this.drop(last);
        lodging = this.free.pop();
      } else this.slots.push((lodging = new Lodging(this.r)));
    }
    const home = (p.home = this.building = new Home(p.site, lodging!, this.r, this.v.obstacles, p.mine, this.hooks));
    this.scene.add(home.group);
    home.build().then(() => { if (!home.gone) this.list.push(...home.interactables); }, (e) => console.error('house', p.site.name, e)).finally(() => { if (this.building === home) this.building = null; });
  }
  private drop(p: Place) {
    const home = p.home!;
    p.home = null;
    if (this.building === home) this.building = null;
    if (this.current === home) this.current = null;
    if (this.here === home) this.here = null;
    this.swing(p, 0);
    for (const it of home.interactables) { const i = this.list.indexOf(it); if (i >= 0) this.list.splice(i, 1); }
    this.free.push(home.lodging);
    home.dispose();
  }
  /** Everything about them, for tests and the debugger. */
  get state() { return this.places.map((p) => ({ id: p.site.id, name: p.site.name, far: p.far, open: this.leaf(p).open, ready: !!p.home?.ready, clear: p.home?.clear ?? 0, stats: p.home?.stats })); }
}

/** The walls of a house with its doorway, the floor in it, and the roof over it. */
function walls(site: Site, o: Valley['obstacles'][number]) {
  const { W, D, x, y, z, a, door, eave } = site, turn = new THREE.Quaternion().setFromAxisAngle(UPRIGHT, a), made: RAPIER.Collider[] = [];
  const box = (w: number, h: number, d: number, px: number, py: number, pz: number, ry = 0) => made.push(physics.addBox(new THREE.Vector3(px, py, pz).applyQuaternion(turn).add(new THREE.Vector3(x, y, z)), new THREE.Vector3(w / 2, h / 2, d / 2), ry ? turn.clone().multiply(new THREE.Quaternion().setFromAxisAngle(UPRIGHT, ry)) : turn));
  const top = eave + 1.0;
  if (site.kind === 'mill') {
    const R = 4.35, n = 16;
    for (let i = 1; i < n; i++) { const q = (i / n) * Math.PI * 2; box(2 * R * Math.tan(Math.PI / n) + 0.1, 9, 0.6, Math.sin(q) * R, 4, Math.cos(q) * R, q); }
    box(8, 0.5, 8, 0, -0.25, 0); box(door.w + 0.4, 0.5, 1.2, 0, -0.25, 4.5); box(7, 3, 7, 0, 7.2, 0); box(1.8, 6, 0.6, 0, door.h - FLOOR + 3, R);
    // (up the steps outside: a slope to walk on)
    { const drop = 6 * 0.165, run = 6 * 0.32, tilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.atan2(drop, run)); made.push(physics.addBox(new THREE.Vector3(0, -drop / 2 - 0.15 * Math.hypot(1, drop / run), 5.1 + run / 2).applyQuaternion(turn).add(new THREE.Vector3(x, y, z)), new THREE.Vector3(1.05, 0.15, Math.hypot(drop, run) / 2 + 0.1), turn.clone().multiply(tilt))); }
    return made;
  }
  const hw = o[2], hd = o[3], tx = hw - W / 2, tz = hd - D / 2, low = -0.6, h = top - low, mid = (top + low) / 2;
  for (const s of [-1, 1]) {
    box(tx, h, hd * 2, s * (W / 2 + tx / 2), mid, 0);
    box(hw - door.w / 2, h, tz, s * (door.w / 2 + (hw - door.w / 2) / 2), mid, D / 2 + tz / 2);
  }
  box(hw * 2, h, tz, 0, mid, -D / 2 - tz / 2);
  const lintel = door.h - FLOOR;
  box(door.w + 0.02, top - lintel, tz, 0, (top + lintel) / 2, D / 2 + tz / 2);
  box(hw * 2, 0.5, D + 2 * tz, 0, -0.25, 0);
  const roof = Math.max(8 - FLOOR - 0.28, top + 0.8);
  box(hw * 2, roof - top, hd * 2, 0, (roof + top) / 2, 0);
  return made;
}
