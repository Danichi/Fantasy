import * as THREE from 'three';
import type { Renderer } from '../../render/renderer';
import { DarkWilds } from './wilds';
import { GravewoodDark } from './gravewoodDark';
import { GlenDark } from './glenDark';
import { AurelleDark } from './aurelleDark';
import { MID } from './landform/aurelleLand';
import { nearestTrodden } from './ground';
import { LandRock } from './landform/rock';
import { DarkWater } from './water';
import { DarkSkyline } from './skyline';
import { darkTexturesReady } from './surfaces';

// Everything there is to see in the Dark besides its own ruins and its dead
// (world.ts): the forest, the Court of the Sunwheel in the Gravewood, the river
// city where Elder Glen is, the dry harbour under Port Aurelle, the black
// water, the mountains. Made once, the first time anyone touches a Sunwheel,
// and kept: crossing back and forth must not wait on it.

/** Aurelle is most of an hour's walk from the rest: it is made when somebody comes this near it (m). */
const NEAR_AURELLE = 1500;

export class DarkScenery {
  readonly group = new THREE.Group();
  readonly wilds = new DarkWilds();
  readonly court = new GravewoodDark();
  readonly glen = new GlenDark();
  readonly land = new LandRock();
  aurelle: AurelleDark | null = null;
  private aurelleLand: LandRock | null = null;
  readonly water = new DarkWater();
  readonly skyline = new DarkSkyline();
  ready: Promise<unknown>;
  private here = false;
  constructor(private r: Renderer, at: THREE.Vector3) {
    this.group.name = 'dark-scenery';
    this.water.unreflected = () => this.wilds.small;
    this.group.add(this.wilds.group, this.court.group, this.glen.group, this.land.group, this.water.group, this.skyline.group);
    this.ready = Promise.all([this.wilds.ready, this.court.ready, this.glen.ready, this.land.ready, darkTexturesReady()]).then(() => this.compile());
    this.reach(at);
  }
  /** Somebody is here, or soon will be: whatever is near and not made yet is begun. */
  reach(at: THREE.Vector3) {
    if (this.aurelle || Math.hypot(at.x - MID.x, at.z - MID.z) > NEAR_AURELLE) return;
    const place = (this.aurelle = new AurelleDark()), land = (this.aurelleLand = new LandRock('aurelle'));
    this.group.add(place.group, land.group);
    this.ready = Promise.all([this.ready, place.ready, land.ready]).then(() => (this.here ? undefined : this.compile()));
    // Coming from afar there is time to cut its rock between frames; set down beside it there is none.
    if (!this.here) return;
    if (Math.hypot(at.x - MID.x, at.z - MID.z) < 700) land.warm();
    void land.ready.then(() => this.here && land.warm());
    place.warm();
  }
  /** Shaders built before they're needed, in parallel where the browser can. */
  private compile() {
    const was = this.group.parent;
    const list = new THREE.Scene();
    list.add(this.group);
    list.environment = this.r.scene.environment;
    return this.r.renderer.compileAsync(list, this.r.camera, this.r.scene).catch(() => {}).finally(() => {
      if (this.group.parent === list) this.group.removeFromParent();
      if (was && !this.group.parent) was.add(this.group);
    });
  }
  enter(at: THREE.Vector3) {
    this.r.scene.add(this.group);
    this.r.reflect = (a, b, c) => this.water.reflect(a, b, c);
    this.warm(at);
  }
  warm(at: THREE.Vector3) {
    this.here = true;
    this.reach(at);
    this.wilds.warm(at);
    this.court.warm();
    this.glen.warm();
    this.land.warm();
    this.aurelleLand?.warm();
    this.aurelle?.warm();
    this.water.warm(at);
  }
  update(dt: number) {
    const eye = this.r.camera.position;
    this.reach(eye);
    this.wilds.update(dt, eye);
    this.court.update(dt, eye);
    this.glen.update(dt, eye);
    this.aurelle?.update(dt, eye);
    nearestTrodden(eye);
    this.land.update(dt, eye);
    this.aurelleLand?.update(dt, eye);
    this.water.update(dt, eye);
    this.skyline.update(dt, eye);
  }
  leave() {
    this.here = false;
    this.wilds.leave();
    this.court.leave();
    this.glen.leave();
    this.land.leave();
    this.aurelleLand?.leave();
    this.aurelle?.leave();
    this.group.removeFromParent();
    this.r.reflect = null;
  }
}
