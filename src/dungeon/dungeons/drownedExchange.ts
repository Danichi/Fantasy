import * as THREE from 'three';
import { Bandit } from '../../enemies/bandit';
import type { HitInfo } from '../../combat/targets';
import type { Player } from '../../player/player';
import type { KitDungeonDef } from '../kit/build';
import type { BossActor, BossDef, BossFight } from '../kit/boss';
import { baseTable } from '../kit/loot';
import { EXCHANGE_PLANS } from './plans';

// ---------------------------------------------------------------------------
// The Drowned Exchange (docs/design/drowned-coast.md): the counting-hall of
// Old Aurelle, that went under the sea in one piece with everybody in it. One
// floor: bells open the way to the long room, where Orrin Vale, Harbourmaster,
// still takes the dues. He sold the port for one more good season.
//
// He fights with a boathook like a man half his age. At 60% he calls the
// clerks up from their desks; at 30% the tide comes in, and so does he.
// ---------------------------------------------------------------------------

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

class Harbourmaster implements BossActor {
  inner: Bandit;
  name = 'Orrin Vale';
  constructor(at: THREE.Vector3, private f: BossFight) {
    this.inner = this.make(at);
  }
  private make(at: THREE.Vector3) {
    const b = new Bandit('chief', at.clone(), this.f.c.scene, this.f.c.inst.bolts, at.clone(), {
      body: 'male', outfit: 'ranger', hood: false, hair: 'long', hairColor: 0x9fb8ac, skin: 0x7f9c8e, cloth: 0x1c3a3c, linen: 0x6f8478, pauldron: true, bracers: true, height: 1.94,
    });
    b.kind = 'harbourmaster';
    b.name = this.name;
    b.hp = b.maxHp = 1050;
    b.hitDamage = 25;
    return b;
  }
  get id() { return this.inner.id; }
  get kind() { return this.inner.kind; }
  get alive() { return this.inner.alive; }
  get center() { return this.inner.center; }
  get radius() { return this.inner.radius; }
  get position() { return this.inner.position; }
  get stunned() { return this.inner.stunned; }
  get lockable() { return this.inner.lockable; }
  get hp() { return this.inner.hp; }
  get maxHp() { return this.inner.maxHp; }
  get dead() { return this.inner.dead; }
  get awake() { return this.inner.alerted; }
  takeHit(h: HitInfo) { this.inner.takeHit(h); }
  update(dt: number, player: Player) { this.inner.update(dt, player); }
  reset(at: THREE.Vector3) {
    if (!this.inner.alive) return;
    this.inner.dispose();
    this.inner = this.make(at);
  }
  dispose() { this.inner.dispose(); }
}

const VALE: BossDef = {
  name: 'Orrin Vale, Harbourmaster',
  subtitle: 'Who sold Old Aurelle',
  kind: 'harbourmaster',
  phases: [0.6, 0.3],
  async create(at, _yaw, f) {
    return new Harbourmaster(at, f);
  },
  arena(f) {
    // The long room: two rows of clerks' desks, their ledgers open, under green lamps.
    const c = f.c, r = f.room, m = c.theme.m, O = c.inst.origin, ctr = c.centre(r);
    for (const s of [-1, 1]) for (const z of [-4.6, 0.4, 5.4]) {
      const p = ctr.clone().add(V(s * 9.5, 0, z));
      c.mesh(r, new THREE.BoxGeometry(2.8, 0.12, 1.2), m.planks, p.x, O.y + 1, p.z);
      c.mesh(r, new THREE.BoxGeometry(2.4, 0.95, 0.9), m.planks, p.x, O.y + 0.48, p.z);
      c.mesh(r, new THREE.BoxGeometry(0.62, 0.05, 0.44), m.trim, p.x - 0.4, O.y + 1.09, p.z, 0.2 * s);
      c.solid(p.clone().setY(O.y + 0.5), V(1.4, 0.5, 0.6));
      c.flame(r, p.clone().add(V(0.9, 1.35, 0)).setY(O.y + 1.4), 'cold', 0.7);
    }
    const s = c.size(r), water = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.d), m.water);
    water.rotation.x = -Math.PI / 2;
    water.position.copy(ctr).setY(O.y + 0.1);
    c.group(r).add(water);
    f.s.water = water;
    f.s.level = 0.1;
    f.s.target = 0.1;
  },
  onIntro(f) {
    f.c.hooks.banner('ORRIN VALE, HARBOURMASTER');
    f.c.toast('"You’ll have your papers. Everyone has papers. Name of vessel, port of origin, number of souls aboard."');
  },
  onPhase(f, phase) {
    const c = f.c, v = f.target as Harbourmaster, ctr = c.centre(f.room);
    if (phase === 1) {
      for (const s of [-1, 1]) c.spawnNow('zombie', ctr.clone().add(V(s * 6.5, 0, 2)), f.room.id);
      c.toast('"Clerks! There’s a discrepancy." At the desks along the wall, something puts down its pen.');
    } else {
      f.s.target = 0.42;
      v.inner.pace = 1.4;
      v.inner.hitDamage = 33;
      c.toast('"She gave me a season. One season. You think I don’t know what it cost?" The tide comes in under the doors.');
    }
  },
  update(f, dt) {
    f.s.level += Math.sign(f.s.target - f.s.level) * Math.min(Math.abs(f.s.target - f.s.level), dt * 0.12);
    (f.s.water as THREE.Mesh).position.y = f.c.inst.origin.y + f.s.level + Math.sin(performance.now() * 0.001) * 0.015;
  },
  onReset(f) {
    f.s.target = 0.1;
  },
  loot(f, first, at) {
    f.s.target = 0.1;
    f.c.hooks.giveGold(at, first ? 340 : 150);
    return first ? 'He looks at his hands, and then at the door, as if he has just remembered he left it open. Then there is only a coat.' : 'The coat falls down empty again.';
  },
};

export function drownedExchangeDef(): KitDungeonDef {
  return {
    id: 'drownedExchange',
    name: 'The Drowned Exchange',
    theme: 'drowned',
    origin: new THREE.Vector3(64000, 0, 0),
    plans: EXCHANGE_PLANS,
    traps: ['darts', 'gas', 'collapse'],
    mobs: () => ['zombie', 'blue', 'zombie', 'armour'],
    mobLevel: 14,
    loot: baseTable([[['seaGlass', 2]], [['seaGlass', 2]], [['seaGlass', 1]], []]),
    boss: { floor: 1, def: VALE },
    reward: 'harbourmastersHook',
    exitLabel: () => 'Climb back up to Old Aurelle',
    arrive: () => 'The Drowned Exchange. Ledgers float in the hall, still open, still dry on the page.',
  };
}
