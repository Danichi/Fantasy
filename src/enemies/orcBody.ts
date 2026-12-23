import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { compressedGltf } from '../core/gltf';
import { G, Q, SOFTWARE_GL } from '../core/settings';
import { setStandIn } from '../render/standIns';

// The orcs' bodies: two scanned-quality models (about a million triangles each,
// 4K textures) bound to the kit's 65-bone skeleton by tools/rig-orcs, the same
// one the hero stands on, so they play every clip the hero plays.
//
// - orc: the ordinary orc. The cleaver is part of the right hand.
// - grukk: the warlord. The sword and the war bow are pieces of their own, so
//   they can change hands, and the hide cape hangs from three bones.
//
// Each file also holds four thinner copies. The real one is drawn up close,
// for the two nearest; at a distance where its triangles are smaller than a
// pixel, a copy takes over. The light copy always casts the shadow.

export type OrcKind = 'orc' | 'grukk';
type Part = 'full' | 'Near' | 'Mid' | 'Light' | 'Far';

/** Where the orc's cleaver starts and ends, and the warlord's sword, in the right hand's grip frame (metres). */
export const BLADE: Record<OrcKind, { base: THREE.Vector3; tip: THREE.Vector3 }> = {
  orc: { base: new THREE.Vector3(-0.01, 0.12, 0), tip: new THREE.Vector3(-0.02, 0.464, -0.02) },
  grukk: { base: new THREE.Vector3(0.03, 0.24, 0.02), tip: new THREE.Vector3(0.155, 1.209, 0.096) },
};

const files = new Map<OrcKind, Promise<GLTF>>();
function file(kind: OrcKind) {
  let f = files.get(kind);
  if (!f) {
    f = compressedGltf.loadAsync(`/assets/characters/${kind}.glb`);
    f.catch(() => files.delete(kind)); // (let a later try fetch it again)
    files.set(kind, f);
  }
  return f;
}

const casts = Object.assign(new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), { name: 'orc-shadow' });
const halves = new Map<THREE.Texture, THREE.Texture>();
/** A texture at half its size (2K for 4K): a quarter of the graphics memory, for the lighter settings. */
function halved(src: THREE.Texture | null) {
  if (!src) return null;
  let t = halves.get(src);
  if (!t) {
    const img = src.image as ImageBitmap;
    const c = document.createElement('canvas');
    c.width = img.width >> 1;
    c.height = img.height >> 1;
    const g = c.getContext('2d')!;
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, c.width, c.height);
    t = src.clone();
    t.source = new THREE.TextureSource(c);
    t.needsUpdate = true;
    halves.set(src, t);
  }
  return t;
}

const skins = new Map<string, THREE.MeshStandardMaterial>();
/** One material per body and colour, shared by every orc that wears it. The plain one shows the artist's own colours. */
function skin(kind: OrcKind, src: THREE.MeshStandardMaterial, tint?: number) {
  const key = `${kind}-${tint ?? ''}`;
  let m = skins.get(key);
  if (!m) {
    m = src.clone();
    m.name = 'orc-' + key;
    m.userData = { styleSoftness: 0, styleRim: 0.2 };
    if (tint !== undefined) m.color.set(tint);
    if (G.creatures === 'light') {
      m.map = halved(m.map);
      m.roughnessMap = halved(m.roughnessMap);
      m.metalnessMap = halved(m.metalnessMap);
    }
    skins.set(key, m);
  }
  return m;
}

type Slots = Map<OrcBody, { d: number; t: number }>;
/** The orcs drawn in full, and those drawn with the fine (Near) copy: how far each is, and when it last said so. */
const closeUps: Slots = new Map(), nearest: Slots = new Map();
/** A place among the `max` nearest: a free one, one nobody has used for half a second (it is hidden), or that of an orc further off. */
function claim(slots: Slots, me: OrcBody, d: number, max: number, drop: (o: OrcBody) => void) {
  const t = performance.now();
  if (!slots.has(me) && slots.size >= max) {
    let worst: OrcBody | null = null, far = d + 1;
    for (const [o, s] of slots) {
      const od = t - s.t > 500 ? Infinity : s.d;
      if (od > far) (worst = o), (far = od);
    }
    if (!worst) return false;
    drop(worst);
  }
  slots.set(me, { d, t });
  return true;
}
const fullWithin = () => (G.creatures === 'light' || SOFTWARE_GL ? 0 : 8);

const bare = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
/** The same body with everything past the fist drawn down to nothing. Shared by all who need it. */
function unarmed(mesh: THREE.SkinnedMesh, whole: THREE.BufferGeometry, hand: THREE.Object3D, grip: THREE.Matrix4) {
  let g = bare.get(whole);
  if (g) return g;
  g = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(whole.attributes)) g.setAttribute(name, attribute);
  g.setIndex(whole.index);
  g.groups = whole.groups;
  g.boundingBox = whole.boundingBox;
  g.boundingSphere = whole.boundingSphere;
  const bone = mesh.skeleton.bones.indexOf(hand as THREE.Bone), src = whole.attributes.position, at = whole.attributes.skinIndex, by = whole.attributes.skinWeight;
  const to = grip.clone().multiply(mesh.skeleton.boneInverses[bone]).multiply(mesh.bindMatrix), back = to.clone().invert();
  const pos = new Float32Array(src.count * 3), v = new THREE.Vector3();
  for (let i = 0; i < src.count; i++) {
    v.fromBufferAttribute(src, i);
    let held = 0;
    for (let k = 0; k < 4; k++) if (at.getComponent(i, k) === bone) held += by.getComponent(i, k);
    if (held > 0.5) {
      const p = v.clone().applyMatrix4(to);
      if (p.y > 0.09 && p.y < 0.9) v.set(0, 0.06, 0).applyMatrix4(back);
      else if (p.y < -0.09 && Math.hypot(p.x, p.z) < 0.07) v.set(0, -0.05, 0).applyMatrix4(back);
    }
    v.toArray(pos, i * 3);
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  bare.set(whole, g);
  return g;
}

export class OrcBody {
  private parts = {} as Record<Part, THREE.SkinnedMesh>;
  private gone = false;
  /** the warlord's sword, war bow in hand and war bow on the back (each a group with its light copy inside) */
  sword?: THREE.Group;
  bow?: THREE.Group;
  private backBow: THREE.Object3D[] = [];
  private bowOnBack = true;
  private dist = 10;
  readonly cape?: Cape;

  private constructor(readonly kind: OrcKind, readonly model: THREE.Object3D, tint?: number) {
    const loose: Record<string, THREE.Mesh> = {};
    model.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isMesh) return;
      m.material = skin(kind, m.material as THREE.MeshStandardMaterial, tint);
      m.frustumCulled = false;
      m.receiveShadow = true;
      if (!m.isSkinnedMesh) return void (loose[m.name.slice(5)] = m);
      // Without this, three would skin every point on the CPU to find the bounds.
      m.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 4);
      m.boundingBox = new THREE.Box3(new THREE.Vector3(-4, -4, -4), new THREE.Vector3(4, 4, 4));
      if (m.name.includes('BackBow')) this.backBow.push(m);
      else this.parts[(/(Near|Mid|Light|Far)$/.exec(m.name)?.[1] ?? 'full') as Part] = m;
      m.userData.noShadow = !/(Light|Far)$/.test(m.name);
    });
    if (kind === 'grukk') {
      // Loose things carry a light copy for their shadow, and to be drawn from afar.
      const hold = (name: string) => {
        const g = new THREE.Group();
        g.name = 'grukk' + name;
        const full = loose[name], light = loose[name + 'Light'];
        light.material = casts;
        light.castShadow = true;
        g.add(full, light);
        return g;
      };
      this.sword = hold('Sword');
      this.bow = hold('Bow');
      this.bow.userData.nock = NOCK.clone();
      this.bow.add((this.bow.userData.string = bowString()));
      this.bow.visible = false;
      this.cape = new Cape(model);
    }
    this.lod(this.dist);
  }

  static async load(kind: OrcKind, tint?: number) {
    const g = await file(kind);
    return new OrcBody(kind, SkeletonUtils.clone(g.scene), tint);
  }

  /** The bow hangs on the back, or is off it (in the hand). */
  setBowOnBack(on: boolean) {
    this.bowOnBack = on;
    this.lod(this.dist);
  }

  /** Put the orc's cleaver away (it is part of the hand: another copy of the hand goes without), or take it out again. */
  sheathe(hand: { hand: THREE.Object3D; socket: THREE.Object3D }, away: boolean) {
    if (away === this.away) return;
    this.away = away;
    if (!this.grip) {
      hand.hand.updateWorldMatrix(true, true);
      this.grip = hand.socket.matrixWorld.clone().invert().multiply(hand.hand.matrixWorld);
      this.handBone = hand.hand;
    }
    this.dress();
  }
  private away = false;
  private grip?: THREE.Matrix4;
  private handBone?: THREE.Object3D;
  private armed = new Map<THREE.SkinnedMesh, THREE.BufferGeometry>();
  /** The right hand for each copy in sight (the finest is only made over once somebody sees it). */
  private dress() {
    if (!this.grip) return;
    for (const m of Object.values(this.parts)) {
      if (!this.armed.has(m)) this.armed.set(m, m.geometry);
      const whole = this.armed.get(m)!;
      if (this.away && m === this.parts.full && !m.visible) continue;
      m.geometry = this.away ? unarmed(m, whole, this.handBone!, this.grip) : whole;
    }
  }

  /** Show the version that suits how far away it is seen from. `size`: how much bigger than its own metres it stands. */
  lod(dist: number, size = 1) {
    this.dist = dist;
    if (this.gone) return;
    const p = this.parts, d = dist / size;
    const keen = Math.min(1, Q.detail + 0.1), far = d > 45 * keen;
    const full = d < fullWithin() && claim(closeUps, this, d, 2, (o) => o.letGo());
    if (full) setStandIn(this, { full: p.full, light: p.Light });
    else this.letGo();
    // The few nearest get the fine copy, the rest of a crowd the middling one.
    const near = !full && !SOFTWARE_GL && d < 14 * keen && claim(nearest, this, d, G.creatures === 'light' ? 2 : 4, (o) => nearest.delete(o));
    if (!near) nearest.delete(this);
    const mid = !full && !near && !SOFTWARE_GL && d < 24 * keen;
    const shown = full && !p.full.visible;
    p.full.visible = full;
    if (shown && this.away) this.dress();
    p.Near.visible = near;
    p.Mid.visible = mid;
    p.Far.visible = far;
    p.Light.visible = !far;
    p.Light.material = full || near || mid ? casts : p.full.material;
    for (const b of this.backBow) b.visible = this.bowOnBack && b.name.endsWith('Light') !== (full || near || mid);
  }

  private letGo() {
    if (closeUps.delete(this)) setStandIn(this, null);
  }

  dispose() {
    this.gone = true;
    this.letGo();
    nearest.delete(this);
  }
}

// ---- the war bow --------------------------------------------------------------

/** The nock and the limb tips in the bow's own frame: +Y up the limb, the archer on the -Z side. */
const NOCK = new THREE.Vector3(0, 0, -0.069);
const LIMB = 0.25;

function bowString() {
  const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, LIMB, NOCK.z), NOCK.clone(), new THREE.Vector3(0, -LIMB, NOCK.z)]);
  const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xcabfa4 }));
  l.frustumCulled = false;
  return l;
}

// ---- the cape -----------------------------------------------------------------

const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _x = new THREE.Vector3();
const _f = new THREE.Vector3();
const _want = new THREE.Quaternion();
const _tip = new THREE.Vector3();
const X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1);

/**
 * The hide cape: three bones that hang straight down in the file. Each is a
 * damped pendulum, pushed back by the way he moves and never let through his
 * back or his legs.
 */
class Cape {
  private bones: THREE.Bone[] = [];
  private len: number[] = [];
  private back: THREE.Object3D[][] = [];
  /** swing back (+) and sideways of each bone, and how fast */
  private a = [0, 0, 0];
  private av = [0, 0, 0];
  private s = [0, 0, 0];
  private sv = [0, 0, 0];
  private last = new THREE.Vector3();
  private lastYaw = 0;
  private speed = new THREE.Vector3();
  private fresh = true;

  constructor(model: THREE.Object3D) {
    const b = (n: string) => model.getObjectByName(n) as THREE.Bone;
    this.bones = [b('cape_01'), b('cape_02'), b('cape_03')];
    this.len = [this.bones[1].position.length(), this.bones[2].position.length(), 0.3];
    this.back = [[b('pelvis')], [b('thigh_l'), b('thigh_r'), b('calf_l'), b('calf_r')], [b('calf_l'), b('calf_r'), b('foot_l'), b('foot_r')]];
  }

  /** After the body is posed. `root` is the figure's own root (at its feet, turned the way it faces). */
  update(dt: number, root: THREE.Object3D) {
    const size = root.scale.y;
    root.updateWorldMatrix(true, false);
    const rq = root.getWorldQuaternion(_q).clone();
    const yaw = Math.atan2(2 * (rq.w * rq.y), 1 - 2 * rq.y * rq.y);
    const f = _f.set(0, 0, 1).applyQuaternion(rq), x = _x.set(1, 0, 0).applyQuaternion(rq);
    this.bones[0].getWorldPosition(_p);
    if (this.fresh || dt <= 0 || _p.distanceToSquared(this.last) > 4) {
      this.last.copy(_p);
      this.lastYaw = yaw;
      this.speed.set(0, 0, 0);
      this.fresh = false;
    }
    if (dt > 0) {
      // How fast the shoulders go through the air: that is the wind the cape feels.
      const k = 1 - Math.exp(-12 * dt);
      this.speed.lerp(_tip.copy(_p).sub(this.last).divideScalar(dt), k);
    }
    const spin = dt > 0 ? THREE.MathUtils.clamp(Math.atan2(Math.sin(yaw - this.lastYaw), Math.cos(yaw - this.lastYaw)) / dt, -6, 6) : 0;
    this.last.copy(_p);
    this.lastYaw = yaw;
    const fwd = this.speed.dot(f) / size, side = this.speed.dot(x) / size, down = -this.speed.y / size;
    const steps = Math.max(1, Math.ceil(dt / 0.012)), h = dt / steps;
    for (let i = 0; i < 3; i++) {
      const loose = 0.55 + i * 0.3;
      const wantA = THREE.MathUtils.clamp((fwd * 0.17 + Math.max(0, down) * 0.2) * loose, -0.25, 1.15);
      const wantS = THREE.MathUtils.clamp((-side * 0.13 + spin * 0.06) * loose, -0.6, 0.6);
      const stiff = 46 - i * 10, damp = 7.5 - i;
      for (let n = 0; n < steps; n++) {
        this.av[i] += (stiff * (wantA - this.a[i]) - damp * this.av[i]) * h;
        this.a[i] += this.av[i] * h;
        this.sv[i] += (stiff * (wantS - this.s[i]) - damp * this.sv[i]) * h;
        this.s[i] += this.sv[i] * h;
      }
      const bone = this.bones[i];
      bone.updateWorldMatrix(true, false);
      const at = bone.getWorldPosition(_p), L = this.len[i] * size;
      // The hem of this piece has to end up behind the body it covers.
      let limit = Infinity;
      for (const b of this.back[i]) limit = Math.min(limit, b.getWorldPosition(_tip).dot(f));
      limit -= (i === 0 ? 0.19 : 0.13) * size;
      const least = Math.asin(THREE.MathUtils.clamp((at.dot(f) - limit) / L, -0.5, 0.97));
      const ang = Math.max(this.a[i], least);
      if (ang > this.a[i]) this.av[i] = Math.max(this.av[i], 0);
      _want.copy(rq).multiply(_q.setFromAxisAngle(X, ang)).multiply(_q.setFromAxisAngle(Z, this.s[i]));
      bone.parent!.getWorldQuaternion(_q).invert();
      bone.quaternion.copy(_q.multiply(_want));
      bone.updateMatrixWorld(true);
    }
  }
}
