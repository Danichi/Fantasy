import * as THREE from 'three';
import type { Renderer } from '../../render/renderer';
import { DarkWilds } from './wilds';
import { GravewoodDark } from './gravewoodDark';
import { GlenDark } from './glenDark';
import { nearestTrodden } from './ground';
import { LandRock } from './landform/rock';
import { DarkWater } from './water';
import { DarkSkyline } from './skyline';
import { darkTexturesReady } from './surfaces';

// Everything there is to see in the Dark besides its own ruins and its dead
// (world.ts): the forest, the Court of the Sunwheel in the Gravewood, the river
// city where Elder Glen is, the black water, the mountains. Made once, the first time anyone touches a Sunwheel,
// and kept: crossing back and forth must not wait on it.

export class DarkScenery {
  readonly group = new THREE.Group();
  readonly wilds = new DarkWilds();
  readonly court = new GravewoodDark();
  readonly glen = new GlenDark();
  readonly land = new LandRock();
  readonly water = new DarkWater();
  readonly skyline = new DarkSkyline();
  readonly ready: Promise<unknown>;
  constructor(private r: Renderer) {
    this.group.name = 'dark-scenery';
    this.water.unreflected = () => this.wilds.small;
    this.group.add(this.wilds.group, this.court.group, this.glen.group, this.land.group, this.water.group, this.skyline.group);
    this.ready = Promise.all([this.wilds.ready, this.court.ready, this.glen.ready, this.land.ready, darkTexturesReady()]).then(() => this.compile());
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
    this.wilds.warm(at);
    this.court.warm();
    this.glen.warm();
    this.land.warm();
    this.water.warm(at);
  }
  update(dt: number) {
    const eye = this.r.camera.position;
    this.wilds.update(dt, eye);
    this.court.update(dt, eye);
    this.glen.update(dt, eye);
    nearestTrodden(eye);
    this.land.update(dt, eye);
    this.water.update(dt, eye);
    this.skyline.update(dt, eye);
  }
  leave() {
    this.wilds.leave();
    this.court.leave();
    this.glen.leave();
    this.land.leave();
    this.group.removeFromParent();
    this.r.reflect = null;
  }
}
