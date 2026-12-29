import * as THREE from 'three';
import { G, Q } from '../../core/settings';
import type { Renderer } from '../../render/renderer';
import { RoomAir, burn } from './air';
import type { RoomLight as Baked, RoomPlan, Sky } from './bake';
import type { RoomKit } from './kit';
import { INTERIOR_AT } from './place';
import { ROOM, clearRoom, picturesReady, setMirrorOf } from './shade';
import { lightOutlook, outlook, type Outlook } from './outside';

// The light of the room you are in: its own sun (always slanting in at the
// windows, following the hour), the bounced light solved in a worker, what
// polished things mirror, the beams, and the light people stand in.

/** The game's renderer, for rooms to look at themselves with (set once, dungeon/realm.ts). */
let stage: Renderer | null = null;
export const setStage = (r: Renderer) => { stage = r; };

export interface RoomLook {
  /** which way the sunny windows face: the direction from the room to the sun, flat */
  sunFrom?: 'w' | 'e' | 'n' | 's';
  /** steeper light, for skylights and wells */
  high?: number;
  /** what lies outside, by wall */
  views?: Partial<Record<'w' | 'e' | 'n' | 's', Outlook>>;
  /** a polished or wet floor that mirrors the room (0..1), and its height */
  mirror?: number;
  floor?: number;
  /** standing water on the floor, 0..1 */
  wet?: number;
  /** how thick the air is with dust and smoke */
  haze?: number;
  dust?: number;
  /** no daylight at all */
  underground?: boolean;
  /** how much of the lamps' light there is by day (they burn low, or not at all) */
  lampsByDay?: number;
  /** more daylight than its windows would give (the grand rooms) */
  day?: number;
}

let worker: Worker | null = null, calls = 0;
const waiting = new Map<number, (r: (Baked & { solved: number; took: number; missing?: boolean })) => void>();
export function solve(key: string, plan: RoomPlan | undefined, sky: Sky, again: boolean) {
  if (!worker) {
    worker = new Worker(new URL('./bake.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => { const f = waiting.get(e.data.id); waiting.delete(e.data.id); f?.(e.data); };
  }
  const id = ++calls;
  return new Promise<Baked & { solved: number; took: number; missing?: boolean }>((done) => {
    waiting.set(id, done);
    worker!.postMessage({ id, key, plan, sky, again });
  });
}

const v = new THREE.Vector3(), w = new THREE.Vector3();
let pmrem: THREE.PMREMGenerator | null = null;

/** Firelight on a face: half its colour is enough. */
const pale = (c: THREE.Color) => { const l = 0.3 * c.r + 0.55 * c.g + 0.15 * c.b; c.lerp(grey.setRGB(l, l, l), 0.5); }, grey = new THREE.Color();

export class RoomLight {
  /** the first light is in: the room can be shown */
  readonly ready: Promise<void>;
  /** triangles in the room, and how long its light took to solve (for the tools) */
  readonly stats = { triangles: 0, texels: 0, probes: 0, boxes: 0, solved: 0, relight: 0, build: 0 };
  private sunDir = new THREE.Vector3(0, 1, 0);
  private sunColor = new THREE.Color();
  private skyColor = new THREE.Color();
  private groundColor = new THREE.Color();
  private night = 0;
  private hour = -1;
  private air: RoomAir | null = null;
  private plan!: RoomPlan;
  private baked: Baked | null = null;
  private busy = false;
  private gone = false;
  private asked = { sun: new THREE.Vector3(), night: -1, at: 0 };
  private seen = { sun: new THREE.Vector3(), night: -1 };
  private image: THREE.WebGLRenderTarget | null = null;
  private oldEnv: THREE.Texture | null = null;
  private box = new THREE.Box3();
  private mirror: THREE.WebGLRenderTarget | null = null;
  private mirrorCam = new THREE.PerspectiveCamera();
  private mirrorFrame = 0;
  private t = 0;
  private wantImage = 0;

  constructor(readonly kit: RoomKit, readonly group: THREE.Group, private scene: THREE.Scene, readonly look: RoomLook) {
    this.ready = this.build();
  }

  private async build() {
    const { kit, look } = this, t0 = performance.now();
    this.box.min.copy(kit.lo);
    this.box.max.copy(kit.hi);
    // The outdoors beyond each wall with a view.
    const c = this.box.getCenter(new THREE.Vector3()), s = this.box.getSize(new THREE.Vector3());
    for (const [side, kind] of Object.entries(look.views ?? {}) as ['w' | 'e' | 'n' | 's', Outlook][]) {
      const far = 9, flat = side === 'w' || side === 'e', len = (flat ? s.z : s.x) + far * 3.2, x = side === 'w' ? kit.lo.x - far : side === 'e' ? kit.hi.x + far : c.x, z = side === 'n' ? kit.lo.z - far : side === 's' ? kit.hi.z + far : c.z;
      this.group.add(outlook(kind, len, 20, x, 3.2, z, side === 'w' ? Math.PI / 2 : side === 'e' ? -Math.PI / 2 : side === 's' ? Math.PI : 0));
    }
    await kit.furnish();
    await picturesReady();
    if (this.gone) return;
    this.plan = kit.plan(Q.post ? 64 : 40, Q.post ? 15000 : 8000);
    for (const m of kit.meshes(this.plan)) {
      m.updateMatrix();
      this.stats.triangles += m.geometry.index!.count / 3;
      this.group.add(m);
    }
    this.stats.texels = this.plan.panels.reduce((n, p) => n + p.nu * p.nv, 0);
    this.stats.probes = this.plan.count[0] * this.plan.count[1] * this.plan.count[2];
    this.stats.boxes = this.plan.boxes.length / 15;
    this.air = new RoomAir(kit, look.floor ?? 0, Q.post ? (look.dust ?? 420) : 0, !!stage?.post);
    this.group.add(this.air.group);
    this.stats.build = performance.now() - t0;
    ROOM.uBoxLo.value.copy(kit.lo); ROOM.uBoxHi.value.copy(kit.hi);
    ROOM.uEye.value.copy(c).setY(Math.min(c.y, (look.floor ?? 0) + 1.7));
    ROOM.uWet.value = look.wet ?? 0;
    ROOM.uAirLo.value.fromArray(this.plan.lo);
    ROOM.uAirSize.value.set(...(this.plan.gap.map((g, k) => g * (this.plan.count[k] - 1)) as [number, number, number]));
    ROOM.uAirCount.value.fromArray(this.plan.count);
    const hour = this.hour, night = this.night;
    this.hour = -1;
    this.setHour(hour < 0 ? 12 : hour, hour < 0 ? 0 : night);
    await this.relight(true);
    if (this.gone) return;
    if (stage) {
      this.oldEnv = this.scene.environment;
      setMirrorOf(this.oldEnv);
      stage.room = this;
      this.wantImage = 2;
    }
    if (new URLSearchParams(location.search).has('debug')) console.log(`[room] ${kit.name}: ${JSON.stringify(Object.fromEntries(Object.entries(this.stats).map(([k, n]) => [k, Math.round(n)])))}`);
  }

  /** The hour outside (0..24), and how far into the night it is (0..1). */
  setHour(hour: number, night: number) {
    if (Math.abs(hour - this.hour) < 0.004 && Math.abs(night - this.night) < 0.004) return;
    this.hour = hour;
    this.night = night;
    const { look } = this, from = look.sunFrom ?? 'w';
    // The sun goes round by the windows: from one shoulder of them to the other, never very high.
    const day = THREE.MathUtils.clamp((hour - 6) / 14, 0, 1), moon = night > 0.5, k = moon ? (((hour + 6) % 24) / 12) : day;
    const swing = (0.5 - k) * 1.75, base = { w: Math.PI, e: 0, n: -Math.PI / 2, s: Math.PI / 2 }[from];
    const up = THREE.MathUtils.degToRad(11 + 25 * Math.sin(Math.PI * THREE.MathUtils.clamp(k, 0.06, 0.94)) + (look.high ?? 0));
    const a = base + swing;
    this.sunDir.set(Math.cos(a) * Math.cos(up), Math.sin(up), Math.sin(a) * Math.cos(up));
    const low = Math.pow(Math.abs(day - 0.5) * 2, 1.7), lit = Math.pow(1 - night, 1.5);
    if (look.underground) { this.sunColor.setScalar(0); this.skyColor.setScalar(0); this.groundColor.setScalar(0); return; }
    this.sunColor.setRGB(1, 0.92, 0.77).lerp(new THREE.Color(1, 0.66, 0.34), low).multiplyScalar(22 * lit);
    if (moon) this.sunColor.add(new THREE.Color(0.42, 0.6, 1).multiplyScalar(0.7 * (night - 0.5) * 2));
    this.skyColor.setRGB(0.86, 0.95, 1.0).lerp(new THREE.Color(1.0, 0.8, 0.62), low * 0.75).multiplyScalar(17 * lit).add(new THREE.Color(0.03, 0.045, 0.09).multiplyScalar(1.6 * night));
    this.groundColor.setRGB(1, 0.86, 0.66).lerp(new THREE.Color(1, 0.62, 0.36), low * 0.7).multiplyScalar(8 * lit).add(new THREE.Color(0.02, 0.026, 0.05).multiplyScalar(night));
    this.sunColor.multiplyScalar(look.day ?? 1); this.skyColor.multiplyScalar(look.day ?? 1); this.groundColor.multiplyScalar(look.day ?? 1);
    this.glass(1);
    this.air?.sun(this.sunDir, this.sunColor, (look.haze ?? 1) * 0.0085 * (moon ? 1.6 : 1));
  }
  /** How bright the view through the windows is drawn: to the eye it is dimmed until you can make it out, to mirrors it is what it is. */
  private glass(k: number) { lightOutlook(seenSky.copy(this.skyColor).multiplyScalar(0.13 * k)); }
  private lampLevel() { return THREE.MathUtils.lerp(this.look.lampsByDay ?? 0.5, 1, this.night); }

  private async relight(first = false) {
    if (this.busy || this.gone) return;
    this.busy = true;
    this.asked.sun.copy(this.sunDir); this.asked.night = this.night; this.asked.at = this.t;
    const arr = (c: THREE.Color) => c.toArray() as [number, number, number];
    const sky: Sky = { sky: arr(this.skyColor), ground: arr(this.groundColor), sun: this.sunDir.toArray() as [number, number, number], sunColor: arr(this.sunColor), direct: !Q.shadows || !stage, lamps: this.lampLevel() };
    let r = await solve(this.kit.name, first ? this.plan : undefined, sky, first);
    if (r.missing) r = await solve(this.kit.name, this.plan, sky, true);
    this.busy = false;
    if (this.gone) return;
    if (r.solved) this.stats.solved = r.solved; else this.stats.relight = r.took;
    this.baked = r;
    const map = (data: Uint16Array, old: THREE.Texture | null) => {
      if (old && (old.image as { data?: Uint16Array }).data?.length === data.length && old !== ROOM.tLamp.value) { (old.image as { data: Uint16Array }).data = data; old.needsUpdate = true; return old; }
      const t = new THREE.DataTexture(data, this.plan.mw, this.plan.mh, THREE.RGBAFormat, THREE.HalfFloatType);
      t.minFilter = t.magFilter = THREE.LinearFilter;
      t.needsUpdate = true;
      return t;
    };
    ROOM.tDay.value = this.dayMap = map(r.day, this.dayMap);
    if (r.lamp) ROOM.tLamp.value = this.lampMap = map(r.lamp, null);
    if (!this.airMap) {
      this.airMap = new THREE.Data3DTexture(r.probes, this.plan.count[0], this.plan.count[1], this.plan.count[2] * 3);
      this.airMap.type = THREE.HalfFloatType;
      this.airMap.minFilter = this.airMap.magFilter = THREE.LinearFilter;
    } else this.airMap.image.data = r.probes as never;
    this.airMap.needsUpdate = true;
    ROOM.tAir.value = this.airMap;
    let mean = 0;
    for (let i = 0; i < r.air.length; i += 12) mean += 0.3 * r.air[i] + 0.55 * r.air[i + 4] + 0.15 * r.air[i + 8];
    ROOM.uMean.value = Math.max(0.05, (mean / (r.air.length / 12)) * Math.PI);
  }
  private dayMap: THREE.Texture | null = null;
  private lampMap: THREE.Texture | null = null;
  private airMap: THREE.Data3DTexture | null = null;

  update(dt: number) {
    this.t += dt;
    // Candle and hearth together: a slow breath with quick catches in it.
    const f = this.lampLevel() * (0.94 + 0.045 * Math.sin(this.t * 8.3) * Math.sin(this.t * 2.1) + 0.03 * Math.sin(this.t * 19.7 + 1.3));
    ROOM.uLamps.value = f;
    burn(0.55 + 0.45 * Math.min(1, this.lampLevel() * 1.2));
    const cam = stage?.camera;
    if (cam) {
      this.air?.update(dt, cam, stage!.renderer.domElement.height);
      this.lightPeople(cam.position);
    }
    if (!this.baked) return;
    const moved = this.asked.sun.angleTo(this.sunDir) > 0.011 || Math.abs(this.asked.night - this.night) > 0.02;
    if (moved && (this.t - this.asked.at > 1.2 || this.asked.sun.angleTo(this.sunDir) > 0.15)) void this.relight();
  }

  /** People, and anything not built with the room, take the light where they stand from the same solution. */
  private lightPeople(eye: THREE.Vector3) {
    if (!stage || stage.room !== this || !this.baked) return;
    const { count, lo, gap } = this.plan, at = (k: number, p: number) => THREE.MathUtils.clamp(Math.round((p - lo[k]) / gap[k]), 0, count[k] - 1);
    const i = (at(0, eye.x - INTERIOR_AT.x) + count[0] * (at(1, 1.3) + count[1] * at(2, eye.z - INTERIOR_AT.z))) * 12, a = this.baked.air;
    const up = v.set(a[i] + a[i + 2], a[i + 4] + a[i + 6], a[i + 8] + a[i + 10]).multiplyScalar(Math.PI).max(w.setScalar(0)), h = stage.hemi, k = 2.4; // (more than the room has: dark cloth against a bright window must still read)
    h.intensity = 1;
    h.color.setRGB(up.x * k, up.y * k, up.z * k);
    pale(h.color);
    const down = w.set(a[i] - a[i + 2], a[i + 4] - a[i + 6], a[i + 8] - a[i + 10]).multiplyScalar(Math.PI).max(v.setScalar(0));
    h.groundColor.setRGB(down.x * k, down.y * k, down.z * k);
    pale(h.groundColor);
    const here = 0.3 * a[i] + 0.55 * a[i + 4] + 0.15 * a[i + 8];
    this.scene.environmentIntensity = THREE.MathUtils.clamp((here * Math.PI) / ROOM.uMean.value, 0.45, 1.6) * 1.25;
  }

  // ---- what the renderer asks of the room it is in ---------------------------------------------
  /** The sun's shadow settings from before, given back on the way out. */
  private outdoors: { sun: THREE.DirectionalLight; radius: number; bias: number; normalBias: number } | null = null;
  /** Point the sun in at the windows and fit its shadows to the room. */
  aim(sun: THREE.DirectionalLight) {
    const s = sun.shadow.camera, c = this.box.getCenter(v), dir = this.sunDir;
    c.add(INTERIOR_AT);
    sun.color.copy(this.sunColor);
    sun.intensity = 1;
    sun.target.position.copy(c);
    sun.position.copy(c).addScaledVector(dir, 40);
    this.outdoors ??= { sun, radius: sun.shadow.radius, bias: sun.shadow.bias, normalBias: sun.shadow.normalBias };
    sun.shadow.radius = 1.6;
    sun.shadow.bias = -0.0009;
    sun.shadow.normalBias = 0.03;
    // The room's corners as the sun sees them.
    const right = new THREE.Vector3(0, 1, 0).cross(dir).normalize(), up = new THREE.Vector3().crossVectors(dir, right), half = this.box.getSize(w).multiplyScalar(0.5).addScalar(0.7);
    const reach = (a: THREE.Vector3) => Math.abs(a.x) * half.x + Math.abs(a.y) * half.y + Math.abs(a.z) * half.z;
    const rx = reach(right), ry = reach(up), rz = reach(dir);
    if (Math.abs(s.right - rx) + Math.abs(s.top - ry) + Math.abs(s.far - 40 - rz) > 0.01) {
      s.left = -rx; s.right = rx; s.bottom = -ry; s.top = ry; s.near = 40 - rz; s.far = 40 + rz;
      s.updateProjectionMatrix();
    }
  }
  before(r: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    if (this.wantImage > 0 && --this.wantImage === 0) this.lookRound(r, scene);
    else if (!this.wantImage && (this.seen.sun.angleTo(this.asked.sun) > 0.07 || Math.abs(this.seen.night - this.asked.night) > 0.06)) this.wantImage = 2;
    if (this.look.mirror && Q.post && G.reflections) this.drawMirror(r, scene, camera);
    else ROOM.uMirrorOn.value = 0;
  }
  after(r: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, target: THREE.WebGLRenderTarget) {
    this.air?.draw(r, camera, target);
  }

  /** The room as seen from its middle, for reflections and for the light on people. */
  private lookRound(r: THREE.WebGLRenderer, scene: THREE.Scene) {
    this.seen.sun.copy(this.asked.sun); this.seen.night = this.asked.night;
    const hidden: THREE.Object3D[] = [];
    for (const o of scene.children) {
      if (o === this.group || !o.visible) continue;
      let light = false, body = false;
      o.traverse((c) => { if ((c as THREE.Light).isLight) light = true; if ((c as THREE.Mesh).isMesh) body = true; });
      if (body && !light) { hidden.push(o); o.visible = false; }
    }
    const shadows = r.shadowMap.needsUpdate, on = ROOM.uMirrorOn.value;
    ROOM.uMirrorOn.value = 0;
    pmrem ??= new THREE.PMREMGenerator(r);
    this.glass(3);
    // (the sky's own picture size: another would make every material compile again)
    const size = (this.oldEnv?.image as { height?: number } | undefined)?.height ? Math.round((this.oldEnv!.image as { height: number }).height / 4) : 64;
    try {
      const next = pmrem.fromScene(scene, 0.012, 0.05, 60, { position: w.copy(ROOM.uEye.value).add(INTERIOR_AT).clone(), size });
      this.image?.dispose();
      this.image = next;
      setMirrorOf(next.texture);
      scene.environment = next.texture;
    } finally {
      for (const o of hidden) o.visible = true;
      r.shadowMap.needsUpdate = shadows;
      ROOM.uMirrorOn.value = on;
      this.glass(1);
    }
  }

  /** The floor's mirror: the room drawn again from under it, small. */
  private drawMirror(r: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    const level = (this.look.floor ?? 0) + 0.004, eye = camera.position;
    if (eye.y <= level + 0.05) { ROOM.uMirrorOn.value = 0; return; }
    if (this.mirror && ++this.mirrorFrame % 2) return;
    const width = Q.view > 1.2 ? 768 : 512, height = Math.max(128, Math.round(width / camera.aspect));
    this.mirror ??= new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.mirror.setSize(width, height);
    camera.updateMatrixWorld();
    const m = this.mirrorCam, dir = camera.getWorldDirection(new THREE.Vector3());
    m.position.copy(eye).setY(2 * level - eye.y);
    dir.y *= -1;
    m.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    m.up.y *= -1;
    m.lookAt(dir.add(m.position));
    m.updateMatrixWorld();
    m.projectionMatrix.copy(camera.projectionMatrix);
    // Clip at the floor.
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -level).applyMatrix4(m.matrixWorldInverse), p = new THREE.Vector4(...plane.normal.toArray(), plane.constant);
    const corner = new THREE.Vector4(Math.sign(p.x), Math.sign(p.y), 1, 1).applyMatrix4(camera.projectionMatrixInverse), d = p.dot(corner);
    if (d <= 0.001) return;
    p.multiplyScalar(2 / d);
    const e = m.projectionMatrix.elements;
    e[2] = p.x; e[6] = p.y; e[10] = p.z + 1; e[14] = p.w;
    m.projectionMatrixInverse.copy(m.projectionMatrix).invert();
    // (surfaces ask with room coordinates)
    ROOM.uMirror.value.multiplyMatrices(m.projectionMatrix, m.matrixWorldInverse).multiply(new THREE.Matrix4().makeTranslation(INTERIOR_AT));
    ROOM.uMirrorOn.value = 0;
    const was = r.getRenderTarget(), shadows = r.shadowMap.needsUpdate, tone = r.toneMapping;
    r.shadowMap.needsUpdate = false;
    r.toneMapping = THREE.NoToneMapping;
    ROOM.tMirror.value = null;
    r.setRenderTarget(this.mirror);
    this.glass(2.2);
    r.render(scene, m);
    this.glass(1);
    r.setRenderTarget(was);
    r.toneMapping = tone;
    r.shadowMap.needsUpdate = shadows;
    ROOM.tMirror.value = this.mirror.texture;
    ROOM.uMirrorOn.value = this.look.mirror!;
  }

  dispose() {
    this.gone = true;
    if (this.outdoors) { const { sun, ...was } = this.outdoors; Object.assign(sun.shadow, was); }
    if (stage?.room === this) {
      stage.room = null;
      this.scene.environment = this.oldEnv;
      setMirrorOf(this.oldEnv);
    }
    this.air?.dispose();
    this.image?.dispose();
    this.mirror?.dispose();
    this.dayMap?.dispose();
    this.lampMap?.dispose();
    this.airMap?.dispose();
    clearRoom();
  }
}
const seenSky = new THREE.Color();
