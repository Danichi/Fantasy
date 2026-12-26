import * as THREE from 'three';
import type { FX } from '../../../fx/particles';
import type { PortAurelle } from '../../portAurelle';
import type { WorldMats } from '../../buildings';
import type { Renderer } from '../../../render/renderer';
import { mulberry32 } from '../../../core/math';
import { PortYard } from '../../port/build/context';
import { RockContacts } from '../../glen/rockCollision';
import { COAST_ROAD } from '../../port/coast';
import { PLACES } from '../land';
import { BARROW, BEACONS, FARM, TUNNEL } from '../places';
import { Mason, ground, type CoastYard } from './yard';
import { basket, beacons } from './beacons';
import { HOUSES, saltreach } from './saltreach';
import { hulks } from './hulks';
import { oldAurelle } from './oldAurelle';
import { lavenderMile } from '../mile';
import { HEAD_TOWER, LAMP_Y, barrow, lavenderFarm, wreckers } from './hills';

// The Drowned Coast's buildings, raised once with the world and always there
// to be seen from the road. What happens at each is in ../sites.ts.

const glowTexture = () => {
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = c.height = 128;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [t, a] of [[0, 1], [0.08, 0.75], [0.22, 0.3], [0.5, 0.08], [1, 0]]) r.addColorStop(t, `rgba(255,255,255,${a})`);
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
};
/** The Wrong Wood's fog: banks of it lying in the hollow, that hardly move. */
class Mist {
  private mat = new THREE.MeshBasicMaterial({ map: puff(), color: 0xb9c4c2, transparent: true, depthWrite: false, fog: false });
  private mesh: THREE.InstancedMesh;
  private at: [number, number, number, number][] = [];
  constructor(parent: THREE.Object3D) {
    const r = mulberry32(886), W = PLACES.wrongWood;
    for (let i = 0; i < 900; i++) {
      const a = r() * 6.283, d = Math.sqrt(r()) * W.r * 1.02, x = W.x + Math.cos(a) * d, z = W.z + Math.sin(a) * d;
      this.at.push([x, ground(x, z) + 1.4 + r() * 4.2, z, 17 + r() * 19]);
    }
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), this.mat, this.at.length);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.mesh.name = 'The Wrong Wood, mist';
    parent.add(this.mesh);
  }
  update(t: number, night: number, eye: THREE.Vector3) {
    const W = PLACES.wrongWood, d = Math.hypot(eye.x - W.x, eye.z - W.z);
    this.mesh.visible = d < W.r + 260;
    if (!this.mesh.visible) return;
    this.mat.color.setRGB(0.6, 0.66, 0.65).multiplyScalar(1 - 0.78 * night);
    this.mat.opacity = 0.8;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    let n = 0;
    this.at.forEach(([x, y, z, size], i) => {
      const gap = Math.hypot(x - eye.x, z - eye.z);
      // (a bank you are standing in would only fill the screen)
      if (gap < 5 || (gap > 150 && i % 3)) return;
      q.setFromAxisAngle(up, Math.atan2(eye.x - x, eye.z - z));
      m.compose(p.set(x + 2 * Math.sin(t * 0.04 + i), y, z + 2 * Math.cos(t * 0.03 + i * 1.7)), q, s.set(size, size * 0.5, 1).multiplyScalar(Math.min(1, (gap - 5) / 9)));
      this.mesh.setMatrixAt(n++, m);
    });
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
const puff = () => {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, r = mulberry32(31);
  c.width = 256; c.height = 128;
  for (let i = 0; i < 46; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()), x = 128 + Math.cos(a) * d * 78, y = 68 + Math.sin(a) * d * 30, q = 22 + r() * 26, s = g.createRadialGradient(x, y, 0, x, y, q);
    s.addColorStop(0, 'rgba(255,255,255,0.13)');
    s.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = s;
    g.fillRect(0, 0, 256, 128);
  }
  return new THREE.CanvasTexture(c);
};
export class DrownedCoast {
  readonly root = new THREE.Group();
  readonly yard: PortYard;
  readonly clearings: [number, number, number][] = [];
  readonly timings: Record<string, number> = {};
  /** set from the save: which beacons burn, whether Saltreach is at peace, whether the false light is out */
  readonly state = { lit: [false, false, false, false], peace: false, wreckersDown: false };
  private masons: Mason[] = [];
  private solids = new RockContacts();
  private moving: ((t: number, night: number) => void)[] = [];
  private fires: { glow: THREE.Sprite; light: THREE.PointLight }[] = [];
  private falseLight: THREE.Sprite;
  private lamps: THREE.MeshStandardMaterial;
  private windows: THREE.MeshStandardMaterial;
  private mist: Mist;
  private t = 0;
  private smoke = 0;

  constructor(private scene: THREE.Scene, port: PortAurelle, mats: WorldMats, private fx: FX | null) {
    this.root.name = 'The Drowned Coast';
    scene.add(this.root);
    // Saltreach's lamps are its own: they go green when its people come home.
    this.lamps = port.city.mats.glow.clone();
    this.windows = port.city.mats.fittings.clone();
    this.windows.emissiveMap = port.city.mats.fittings.emissiveMap;
    const raise = (name: string, build: (c: CoastYard) => void, own = false) => {
      const t0 = performance.now(), m = Mason.beside(port.city, name);
      if (own) (m as { mats: Mason['mats'] }).mats = { ...m.mats, glow: this.lamps, fittings: this.windows };
      const y = new PortYard(m, port.kit, mats);
      this.root.add(m.root);
      build({ m, y, root: this.root, solids: this.solids, moving: this.moving });
      m.finish();
      this.masons.push(m);
      this.timings[name] = Math.round(performance.now() - t0);
      return y;
    };
    this.yard = raise('beacons', beacons);
    raise('Saltreach', saltreach, true);
    raise('the Hulks', hulks);
    raise('Old Aurelle', oldAurelle);
    raise('Wreckers’ Head', wreckers);
    lavenderMile(this.root);
    raise('the barrow', barrow);
    raise('the lavender farm', lavenderFarm);
    this.clearings.push([3345, -1306, 104], [3352, -1102, 40], [3410, -1090, 48], [3462, -1090, 50], [3515, -1070, 50], [3565, -1052, 46], [3606, -1036, 34], ...HOUSES.map(([x, z]) => [x, z, 9] as [number, number, number]), [PLACES.saltreach.x, PLACES.saltreach.z + 20, 44], ...BEACONS.map((b) => [b.x, b.z, 8] as [number, number, number]), [PLACES.wreckers.x, PLACES.wreckers.z, 27], [BARROW.x, BARROW.z + 4, 12], [FARM.x - 3, FARM.z + 3, 21], [TUNNEL.foot.x, TUNNEL.foot.z, 6], [PLACES.hulks.x + 20, PLACES.hulks.z - 20, 70]);
    const map = glowTexture(), sprite = (color: number) => new THREE.Sprite(new THREE.SpriteMaterial({ map, color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
    for (let n = 0; n < BEACONS.length; n++) {
      const at = basket(n), glow = sprite(0xffa050), light = new THREE.PointLight(0xff8c3a, 0, 46, 1.6);
      glow.position.copy(at).y += 0.9; light.position.copy(at).y += 1.4;
      glow.visible = light.visible = false;
      this.root.add(glow, light);
      this.fires.push({ glow, light });
    }
    this.mist = new Mist(this.root);
    this.falseLight = sprite(0xffd9a0);
    this.falseLight.position.set(HEAD_TOWER.x, ground(HEAD_TOWER.x, HEAD_TOWER.z) + LAMP_Y - 0.2, HEAD_TOWER.z);
    this.root.add(this.falseLight);
  }
  update(dt: number, night: number, eye: THREE.Vector3, feet: THREE.Vector3) {
    this.t += dt;
    const t = this.t, near = eye.x > 1500 && eye.x < 4500 && eye.z < 1400 && eye.z > -2600;
    this.root.visible = near;
    if (!near) return;
    for (const f of this.moving) f(t, night);
    this.solids.update(feet);
    this.mist.update(t, night, eye);
    const haunted = !this.state.peace && night > 0.55;
    this.lamps.emissive.setHex(haunted ? 0x3fe0b0 : 0xffae4a);
    this.lamps.color.setHex(haunted ? 0x9ff0d8 : 0xffffff);
    this.lamps.emissiveIntensity = haunted ? 1.5 : 0.7 + night * 3;
    this.windows.emissive.setHex(haunted ? 0x7fffdc : 0xffffff);
    this.windows.emissiveIntensity = 0.12 + night * (haunted ? 0.9 : 1.5);
    this.smoke -= dt;
    const puff = this.smoke < 0;
    if (puff) this.smoke = 0.11;
    this.fires.forEach(({ glow, light }, n) => {
      const on = this.state.lit[n];
      glow.visible = on;
      light.visible = on && light.position.distanceToSquared(eye) < 150 * 150;
      if (!on) return;
      const f = 1 + 0.07 * Math.sin(t * 11 + n) + 0.05 * Math.sin(t * 17.3 + n * 2);
      const far = glow.position.distanceTo(eye);
      glow.scale.setScalar((6 + 9 * night + far * 0.012) * f);
      (glow.material as THREE.SpriteMaterial).opacity = 0.35 + 0.5 * night;
      light.intensity = (18 + 60 * night) * f;
      if (this.fx && far < 170) {
        const at = basket(n);
        if (Math.random() < dt * 34) this.fx.add.spawn({ pos: at.clone().add(new THREE.Vector3(0, 0.25, 0)), jitter: 0.8, spread: 0.5, count: 2, life: [0.5, 1.15], size: [0.95, 0.15], color: 0xffa040, color2: 0xc22a08, gravity: -5.5, upBias: 1.1, alpha: 0.55 });
        if (Math.random() < dt * 5) this.fx.add.spawn({ pos: at, jitter: 0.6, spread: 1.4, count: 1, life: [1, 2.4], size: [0.07, 0.02], color: 0xffd080, gravity: -2, upBias: 1.4 });
        if (puff && Math.random() < 0.5) this.fx.alpha.spawn({ pos: at.clone().add(new THREE.Vector3(0, 2.2, 0)), jitter: 0.5, vel: new THREE.Vector3(1.1, 1.6, 0.4), spread: 0.4, count: 1, life: [3, 5], size: [0.8, 3.6], color: 0x5c564e, alpha: 0.24 });
      }
    });
    // The wreckers' lamp turns slowly, and only seaward.
    const on = night > 0.4 && !this.state.wreckersDown;
    this.falseLight.visible = on;
    if (on) { const k = 0.35 + 0.65 * Math.max(0, Math.sin(t * 0.55)) ** 3; this.falseLight.scale.setScalar((9 + this.falseLight.position.distanceTo(eye) * 0.02) * k); }
  }
  /** Grey, still air under the Wrong Wood's trees. */
  atmosphere(r: Renderer, at: THREE.Vector3) {
    const W = PLACES.wrongWood, k = 1 - THREE.MathUtils.smoothstep(Math.hypot(at.x - W.x, at.z - W.z), W.r * 0.55, W.r * 1.15);
    if (k <= 0.001) return;
    const u = r.post?.finalMat.uniforms, sun = r.sun.intensity;
    if (u) {
      const lit = (u.uHazeColor.value as THREE.Color), dim = Math.max(0.12, 0.3 * (lit.r + lit.g + lit.b)), grey = new THREE.Color(0.55, 0.62, 0.61).multiplyScalar(Math.min(0.8, dim));
      u.uHaze.value += k * 0.026;
      lit.lerp(grey, k * 0.8);
      (u.uSunColor.value as THREE.Color).lerp(grey, k * 0.7);
      u.uMist.value = Math.max(u.uMist.value, k * 0.5);
      u.uClouds.value *= 1 - k;
    } else if (r.scene.fog instanceof THREE.Fog) {
      const f = r.scene.fog, dim = Math.min(0.75, Math.max(0.1, 0.3 * (f.color.r + f.color.g + f.color.b)));
      f.color.lerp(new THREE.Color(0.62, 0.69, 0.68).multiplyScalar(dim), k);
      f.near = THREE.MathUtils.lerp(f.near, 4, k);
      f.far = THREE.MathUtils.lerp(f.far, 105, k);
    }
    r.sun.intensity = sun * (1 - 0.55 * k);
  }
  dispose() {
    for (const m of this.masons) m.dispose();
    this.root.removeFromParent();
    this.scene.remove(this.root);
    void COAST_ROAD;
  }
}
