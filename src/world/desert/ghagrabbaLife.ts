import * as THREE from 'three';
import { mulberry32 } from '../../core/math';
import { physics } from '../../physics/physics';
import { heightAt } from '../terrainHeight';
import { sunspireY, SCAV_CAMPS, SUNSPIRE, campFloor } from './desertLayout';
import { cellWorld, cellTop, isStreet, cityDoors } from './cityGrid';
import {
  COURT_CENTER, GREAT_WELL, SUN_SHRINE, BAZAAR, ARTISANS, EAST_GATE, MAIN_STREET_J, AVENUE_J, RUST_MARKET, WAYSTOP,
  cityGround, tavernDoor, type XZ,
} from './ghagrabbaPlaces';
import * as P from './ghagrabbaProps';
import { desertAudio } from './desertAudio';
import type { Interactable } from '../../dungeon/instance';
import type { Species, Range } from '../fauna';
import type { GhagrabbaDeps } from './ghagrabbaTypes';

// Ghagrabba's street furniture: awnings, jars, rugs, lanterns, stalls, carts,
// camels, the Great Well and the bazaar fountain, a notice wall, a seer's
// tent, date palms and the Sun Disc's shrine, with braziers and lanterns lit
// after dark.

const cw = (i: number, j: number): XZ => cellWorld(i, j);
const v3 = (p: XZ, y = 0) => new THREE.Vector3(p[0], y, p[1]);
/** Fauna herds for Ghagrabba's squares (main.ts adds them to the Fauna system). */
export function ghagrabbaHerds(): { species: Species; count: number; range: Range }[] {
  const r = (p: XZ, radius: number): Range => ({ center: v3(p), radius });
  return [
    { species: 'pigeon', count: 10, range: r(COURT_CENTER, 12) },
    { species: 'pigeon', count: 8, range: r([BAZAAR[0] + 3, BAZAAR[1] - 2], 8) },
    { species: 'pigeon', count: 6, range: r(ARTISANS, 7) },
    { species: 'cat', count: 3, range: r(BAZAAR, 14) },
    { species: 'cat', count: 2, range: r(ARTISANS, 10) },
    { species: 'cat', count: 2, range: r(cw(199, 92), 18) },
    { species: 'donkey', count: 2, range: r([EAST_GATE[0] + 18, EAST_GATE[1] - 22], 8) },
    { species: 'chicken', count: 5, range: r(cw(140, 88), 8) },
    { species: 'dog', count: 1, range: r(RUST_MARKET, 18) },
    { species: 'donkey', count: 1, range: r(RUST_MARKET, 12) },
    { species: 'chicken', count: 4, range: r(WAYSTOP, 10) },
  ];
}

export class GhagrabbaLife {
  readonly interactables: Interactable[] = [];
  readonly group = new THREE.Group();
  private shown = true;
  private built = false;
  private flames: THREE.InstancedMesh | null = null;
  private flameSpots: THREE.Vector3[] = [];
  private lanternMat = new THREE.MeshStandardMaterial({ color: 0xffd090, emissive: 0xffa040, emissiveIntensity: 0, roughness: 0.4, metalness: 0.3 });
  private camels: { neck: THREE.Object3D; tail: THREE.Object3D; seed: number; at: THREE.Vector3 }[] = [];
  private fountainAt = new THREE.Vector3();
  private t = 0;

  constructor(readonly d: GhagrabbaDeps) {
    d.scene.add(this.group);
    this.buildInteractables();
  }

  private get night() {
    const h = this.d.time.hour;
    return h >= 19.5 || h < 5.5;
  }
  // ---- static furniture -------------------------------------------------------------------------------

  private build() {
    this.built = true;
    const rnd = mulberry32(5150);
    const y0 = sunspireY();
    const at = (i: number, j: number) => {
      const [x, z] = cw(i, j);
      return new THREE.Vector3(x, y0 + Math.max(0, cellTop(i, j)), z);
    };
    const doors = cityDoors();
    const awnCols = [0x1f7a7a, 0xb8402e, 0xd4a640, 0x5a2a7a, 0xe8dcc0, 0x2a5a8a, 0xc8641e];
    const awnM: THREE.Matrix4[] = [], awnC: THREE.Color[] = [], jarM: THREE.Matrix4[] = [], jarC: THREE.Color[] = [], lanM: THREE.Matrix4[] = [];
    const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
    for (const dr of doors) {
      if (dr.kind === 'palace') continue;
      const dir = new THREE.Vector3(dr.di, 0, dr.dj);
      const hit = physics.castRay(new THREE.Vector3(dr.x, y0 + 1.2, dr.z), dir, 8);
      if (hit === null) continue;
      const wall = new THREE.Vector3(dr.x, y0, dr.z).addScaledVector(dir, hit - 0.05);
      q.setFromAxisAngle(up, dr.yaw);
      if (dr.kind !== 'home' || dr.seed % 3 !== 0) {
        awnM.push(new THREE.Matrix4().compose(wall, q, one));
        awnC.push(new THREE.Color(dr.kind === 'shop' ? awnCols[dr.seed % 4] : awnCols[dr.seed % awnCols.length]));
        if (dr.seed % 2 === 0 || dr.kind !== 'home') {
          const lp = wall.clone().addScaledVector(dir, -1.35).setY(y0 + 2.75);
          lanM.push(new THREE.Matrix4().compose(lp, q, one));
        }
      }
      // A cluster of jars beside the door.
      const side = new THREE.Vector3(-dr.dj, 0, dr.di);
      const n = dr.kind === 'shop' ? 3 : dr.seed % 3;
      for (let k = 0; k < n; k++) {
        const p = wall.clone().addScaledVector(dir, -0.4 - (k % 2) * 0.35).addScaledVector(side, (dr.seed % 2 ? 1 : -1) * (1.2 + k * 0.45));
        const s = 0.75 + ((dr.seed + k * 7) % 5) * 0.1;
        jarM.push(new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromAxisAngle(up, k * 1.7), new THREE.Vector3(s, s, s)));
        jarC.push(new THREE.Color([0xb0623a, 0xa8744e, 0xc8946a, 0x8a4a2a][(dr.seed + k) % 4]));
      }
    }
    const inst = (geo: THREE.BufferGeometry, mat: THREE.Material, ms: THREE.Matrix4[], cs?: THREE.Color[]) => {
      const m = new THREE.InstancedMesh(geo, mat, Math.max(1, ms.length));
      ms.forEach((x, i) => m.setMatrixAt(i, x));
      cs?.forEach((c, i) => m.setColorAt(i, c));
      m.count = ms.length;
      m.castShadow = true;
      m.receiveShadow = true;
      this.group.add(m);
      return m;
    };
    inst(P.awningGeometry(), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, side: THREE.DoubleSide }), awnM, awnC);
    inst(P.jarGeometry(), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }), jarM, jarC);
    inst(P.lanternGeometry(), this.lanternMat, lanM);
    // Rugs laid out for sale round the bazaar, and the night braziers down the long streets.
    const rugM: THREE.Matrix4[] = [], rugC: THREE.Color[] = [];
    const rugCols = [0x8a2a2a, 0x2a4a7a, 0x6a2a5a, 0xb8642a, 0x1f6a6a];
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2 + 0.2, rr = 3 + (k % 3);
      const i = Math.round(215 + Math.cos(a) * rr), j = Math.round(64 + Math.sin(a) * rr);
      if (!isStreet(i, j)) continue;
      rugM.push(new THREE.Matrix4().compose(at(i, j), new THREE.Quaternion().setFromAxisAngle(up, a), one));
      rugC.push(new THREE.Color(rugCols[k % rugCols.length]));
    }
    inst(P.rugGeometry(), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), rugM, rugC);
    const brM: THREE.Matrix4[] = [];
    const brazierAt = (i: number, j: number) => {
      if (!isStreet(i, j) || !isStreet(i, j - 2) || !isStreet(i, j + 2)) return;
      // On the edge of the street, not the middle of it.
      let jj = j;
      while (isStreet(i, jj + 1) && jj - j < 3) jj++;
      const p = at(i, jj);
      brM.push(new THREE.Matrix4().compose(p, q.identity(), one));
      this.flameSpots.push(p);
    };
    for (let i = 20; i < 236; i += 9) brazierAt(i, MAIN_STREET_J);
    for (let i = 24; i < 214; i += 11) brazierAt(i, AVENUE_J);
    inst(P.brazierStandGeometry(), P.std(0x8a5a2a, 0.5, 0.7), brM);
    this.flames = inst(P.flameGeometry(), new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.85 }), brM);
    this.flames.castShadow = false;

    // Stalls in the artisans' square and along the avenue, carts, the seer's tent, the dice table, palms: one baked mesh.
    const props: THREE.Object3D[] = [];
    const place = (o: THREE.Object3D, p: THREE.Vector3, yaw: number) => {
      o.position.copy(p);
      o.rotation.y = yaw;
      props.push(o);
      return o;
    };
    const cols = [0x1f7a7a, 0xb8402e, 0xd4a640, 0x5a2a7a, 0x2a5a8a];
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + 0.3;
      const i = Math.round(86 + Math.cos(a) * 7), j = Math.round(71 + Math.sin(a) * 7);
      if (!isStreet(i, j) || cellTop(i, j) > 1) continue;
      place(P.stall(cols[k % cols.length], rnd), at(i, j), -a + Math.PI / 2);
    }
    for (let i = 40; i < 200; i += 23) {
      for (const j of [AVENUE_J - 2, AVENUE_J + 2]) {
        if (!isStreet(i, j) || !isStreet(i, j + (j < AVENUE_J ? -2 : 2))) continue;
        place(P.stall(cols[(i + j) % cols.length], rnd), at(i, j), j < AVENUE_J ? 0 : Math.PI);
        break;
      }
    }
    for (const [i, j, yaw] of [[220, 70, 0.6], [236, 112, 2.2], [90, 66, 4], [150, 129, 1.4], [60, 90, 3]] as const) if (isStreet(i, j)) place(P.cart(rnd), at(i, j), yaw);
    place(P.seerTent(), v3([BAZAAR[0] - 7.5, BAZAAR[1] + 7], y0), Math.PI * 0.8);
    place(P.noticeBoard(), this.noticeAt.clone().setY(cityGround(this.noticeAt.x, this.noticeAt.z)), Math.PI / 2);
    const tav = tavernDoor();
    if (tav) place(P.diceTable(), v3(tav.at, cityGround(tav.at[0], tav.at[1])), tav.door.yaw);
    for (const p of this.palms) place(P.palm(0.95), p.clone().setY(cityGround(p.x, p.z)), p.x * 7);
    const well = P.greatWell();
    place(well.group, v3(GREAT_WELL, cityGround(...GREAT_WELL)), 0);
    physics.addCylinder(v3(GREAT_WELL, cityGround(...GREAT_WELL) + 0.6), 0.6, 2.05);
    const ftn = P.fountain();
    this.fountainAt.copy(v3(BAZAAR, cityGround(...BAZAAR)));
    place(ftn.group, this.fountainAt, 0);
    physics.addCylinder(this.fountainAt.clone().setY(this.fountainAt.y + 0.4), 0.4, 2.6);
    const shrine = P.sunShrine();
    const sAt = v3(SUN_SHRINE, cityGround(...SUN_SHRINE));
    shrine.group.position.copy(sAt);
    shrine.group.rotation.y = Math.PI / 2;
    shrine.group.updateMatrixWorld(true);
    // The disc glows, so it stays its own mesh.
    const disc = shrine.disc;
    const discWorld = new THREE.Vector3();
    disc.getWorldPosition(discWorld);
    shrine.group.remove(disc);
    props.push(shrine.group);
    physics.addBox(sAt.clone().setY(sAt.y + 1.4), new THREE.Vector3(1.0, 1.4, 1.3));
    disc.material = new THREE.MeshStandardMaterial({ color: 0xe8b850, emissive: 0xffb040, emissiveIntensity: 0.15, roughness: 0.3, metalness: 0.85 });
    disc.position.copy(discWorld);
    disc.rotation.set(0, Math.PI / 2, Math.PI / 2);
    this.group.add(disc);
    this.group.add(P.bake(props, 'gh-props'));

    // Camels: kneeling and standing, at the caravanserai outside the east gate, the Rust Market and the Waystop.
    const herd: [number, number, boolean, number][] = [
      [EAST_GATE[0] + 16, EAST_GATE[1] - 18, true, 0.3], [EAST_GATE[0] + 21, EAST_GATE[1] - 21, false, 1.2], [EAST_GATE[0] + 26, EAST_GATE[1] - 16, true, 2.4],
      [EAST_GATE[0] + 14, EAST_GATE[1] + 20, false, -0.4], [EAST_GATE[0] + 20, EAST_GATE[1] + 24, true, 0.9],
      [RUST_MARKET[0] + 12, RUST_MARKET[1] + 6, true, 1.9], [RUST_MARKET[0] + 9, RUST_MARKET[1] - 11, false, 3.1], [RUST_MARKET[0] - 13, RUST_MARKET[1] + 4, true, 0.2],
      [WAYSTOP[0] + 10, WAYSTOP[1] + 8, false, 2.2], [WAYSTOP[0] + 13, WAYSTOP[1] + 4, true, 1.1],
    ];
    herd.forEach(([x, z, kneel, yaw], k) => {
      const c = P.camel(kneel, [0xc49a62, 0xb08050, 0xd8b07a][k % 3], [0x8a2a2a, 0x1f7a7a, 0x5a2a7a][k % 3]);
      const camp = SCAV_CAMPS.find(([cx, cz, r]) => Math.hypot(x - cx, z - cz) < r + 20);
      const y = camp ? campFloor(camp[0], camp[1]) : heightAt(x, z);
      c.group.position.set(x, y, z);
      c.group.rotation.y = yaw;
      // The body bakes; the neck and tail stay loose to move.
      c.group.remove(c.neck, c.tail);
      c.group.updateMatrixWorld(true);
      const body = P.bake([c.group], 'camel');
      const holder = new THREE.Group();
      holder.position.copy(c.group.position);
      holder.rotation.y = yaw;
      holder.add(c.neck, c.tail);
      this.group.add(body, holder);
      this.camels.push({ neck: c.neck, tail: c.tail, seed: k, at: c.group.position.clone() });
    });
  }

  /** Where the notice wall stands: a street cell on the bazaar's edge. */
  private get noticeAt() {
    for (const [i, j] of [[223, 66], [222, 62], [224, 64], [221, 68]]) if (isStreet(i, j) && isStreet(i + 1, j)) return v3(cw(i, j));
    return v3([BAZAAR[0] + 18, BAZAAR[1] + 4]);
  }
  /** The four date palms round the Sun Disc shrine. */
  private palms = [[190, 104], [190, 116], [208, 112], [212, 104]].map(([i, j]) => v3(cw(i, j)));

  // ---- interactables ------------------------------------------------------------------------------------

  private buildInteractables() {
    const d = this.d;
    const once = (key: string) => d.flags[key] === d.time.day;
    const well = v3(GREAT_WELL);
    this.interactables.push(
      {
        pos: well.clone().add(new THREE.Vector3(0, 0, 2.6)), radius: 2.6,
        label: () => 'The Great Well of the Sun',
        enabled: () => this.built,
        action: () => this.useWell(),
      },
      {
        pos: new THREE.Vector3(BAZAAR[0], 0, BAZAAR[1] + 2.9), radius: 2.4,
        label: () => 'Drink from the bazaar fountain', enabled: () => this.built,
        action: () => {
          d.player.stamina = d.player.maxStamina;
          d.player.hp = Math.min(d.player.maxHp, d.player.hp + d.player.maxHp * 0.05);
          desertAudio.splash(0.6);
          d.toast('Warm, a little salty — and still the best thing you have tasted all day.');
        },
      },
      {
        pos: v3(SUN_SHRINE).add(new THREE.Vector3(2.6, 0, 0)), radius: 2.6,
        label: () => 'Pray before the Sun Disc',
        enabled: () => this.built,
        action: () => this.pray(),
      },
      ...this.palms.map((p, k) => ({
        pos: p, radius: 2.2,
        label: () => (once('gh:palm' + k) ? 'Shaken bare (for today)' : 'Shake the date palm'),
        enabled: () => this.built && !once('gh:palm' + k),
        action: () => {
          d.flags['gh:palm' + k] = d.time.day;
          d.give('dates', 2);
          d.fx.add.spawn({ pos: p.clone().setY(cityGround(p.x, p.z) + 6.5), spread: 2, count: 18, life: [0.6, 1.2], size: [0.12, 0.04], color: 0x6a8a30, color2: 0x8a3a1a, gravity: 9 });
          d.toast('Dates patter down onto the paving. A priest pretends not to see.');
        },
      })),
    );
  }

  private useWell() {
    const d = this.d;
    d.talk('The Great Well', 'The Court of the Sun', 'The Well of the Sunborn: wide enough to drown a camel, and deep enough that the bucket takes a long breath to come up. The rope is wet for less of its length every year.', [
      {
        label: 'Drink', run: () => {
          d.player.stamina = d.player.maxStamina;
          d.player.hp = Math.min(d.player.maxHp, d.player.hp + d.player.maxHp * 0.08);
          d.close();
          d.toast('Cool, but it tastes of the bottom of the bucket.');
        },
      },
      { label: 'Leave.', run: () => d.close() },
    ]);
  }

  private pray() {
    const d = this.d, p = d.player;
    p.stamina = p.maxStamina;
    d.talk('The Sun Disc', 'The Court of the Sun', 'Gold beaten thin over a stone disc, polished every dawn. Offerings of dates and copper lie in the bowl.', [{ label: 'Leave a quiet prayer.', run: () => d.close() }]);
  }

  // ---- per frame --------------------------------------------------------------------------------------------

  update(dt: number) {
    const d = this.d;
    this.t += dt;
    const p = d.player.pos;
    const near = this.shown && p.x < -4800 && Math.hypot(p.x - SUNSPIRE.x, p.z - SUNSPIRE.z) < 1300;
    this.group.visible = near;
    if (!this.built && d.desert.cityLoaded && near && this.t > 2) this.build();
    if (!this.built) return;
    const lit = this.night;
    // Night: braziers and lanterns.
    if (this.flames) {
      this.flames.visible = lit;
      if (lit && near) {
        for (const f of this.flameSpots) {
          if (f.distanceToSquared(p) > 70 * 70 || Math.random() > dt * 10) continue;
          d.fx.add.spawn({ pos: f.clone().setY(f.y + 1.7), vel: new THREE.Vector3(0, 1.6, 0), spread: 0.3, count: 1, life: [0.3, 0.6], size: [0.3, 0.05], color: 0xffc060, color2: 0xff3a00, upBias: 1.4 });
        }
      }
    }
    this.lanternMat.emissiveIntensity = lit ? 1.6 + Math.sin(this.t * 3) * 0.1 : 0;
    // Camels chew and swish.
    for (const c of this.camels) {
      if (c.at.distanceToSquared(p) > 200 * 200) continue;
      c.neck.rotation.x = Math.sin(this.t * 0.4 + c.seed) * 0.12 + Math.max(0, Math.sin(this.t * 0.13 + c.seed * 2)) * 0.25;
      c.neck.rotation.y = Math.sin(this.t * 0.23 + c.seed) * 0.2;
      c.tail.rotation.z = Math.sin(this.t * 2.2 + c.seed) * 0.25;
    }
    // The fountain plays.
    if (this.fountainAt.distanceToSquared(p) < 60 * 60 && Math.random() < dt * 30) {
      const a = Math.random() * Math.PI * 2;
      d.fx.add.spawn({ pos: this.fountainAt.clone().setY(this.fountainAt.y + 1.8), vel: new THREE.Vector3(Math.cos(a) * 1.6, 2.4, Math.sin(a) * 1.6), spread: 0.2, count: 1, life: [0.6, 0.8], size: [0.09, 0.05], color: 0xcfeaff, color2: 0x7ab8d8, gravity: 9, alpha: 0.7 });
    }
  }

  setVisible(v: boolean) {
    this.shown = v;
    this.group.visible = v && this.group.visible;
  }
}
