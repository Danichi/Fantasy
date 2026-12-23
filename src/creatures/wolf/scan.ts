import * as THREE from 'three';
import { compressedGltf } from '../../core/gltf';
import { G, Q, SOFTWARE_GL } from '../../core/settings';
import { setStandIn } from '../../render/standIns';
import { SCAN_EYES, SCAN_RIG } from './rig';

// The base wolf's body: a scanned-quality model (1.5 million triangles, 4K
// textures) bound to SCAN_RIG by tools/rig-wolf. The file also holds the inside
// of its mouth (hidden until it opens) and three thinner copies. The real one is
// drawn up close, for the two nearest wolves; at a distance where its triangles
// are smaller than a pixel, a copy takes over.

const FILE = '/assets/creatures/wolf.glb';
type Part = 'full' | 'Mouth' | 'Near' | 'Light' | 'Far';
interface Scan {
  parts: Record<Part, { geometry: THREE.BufferGeometry; inverses: THREE.Matrix4[] }>;
  joints: string[];
  skin: THREE.MeshStandardMaterial;
  mouth: THREE.MeshStandardMaterial;
}
let scan: Scan | null = null;
let loading: Promise<Scan> | null = null;

export function loadWolfScan() {
  loading ??= compressedGltf.loadAsync(FILE).then((g) => {
    const parts = {} as Scan['parts'];
    let joints: string[] = [], skin!: THREE.MeshStandardMaterial, mouth!: THREE.MeshStandardMaterial;
    g.scene.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh) return;
      const part = (/(Mouth|Near|Light|Far)$/.exec(m.name)?.[1] ?? 'full') as Part;
      parts[part] = { geometry: m.geometry, inverses: m.skeleton.boneInverses };
      joints = m.skeleton.bones.map((b) => b.name);
      // Every joint moves the skin by itself: no need to skin a million points to find the bounds.
      m.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 4);
      if (part === 'Mouth') mouth = m.material as THREE.MeshStandardMaterial;
      else if (part === 'full') skin = m.material as THREE.MeshStandardMaterial;
    });
    return (scan = { parts, joints, skin, mouth });
  });
  return loading.catch((e) => {
    loading = null; // (let a later try fetch it again)
    throw e;
  });
}

export type ScanLook = 'grey' | 'leader' | 'gloam';
const skins = new Map<ScanLook, THREE.MeshStandardMaterial>();
let casts: THREE.Material | null = null;
let lit: THREE.MeshStandardMaterial | null = null;

/** The grey wolf wears the artist's own colours; the others are the same coat, tinted. */
function skinFor(look: ScanLook) {
  let m = skins.get(look);
  if (m) return m;
  m = scan!.skin.clone();
  m.name = 'wolf-' + look;
  m.userData = { styleSoftness: 0, styleRim: look === 'gloam' ? 0.8 : 0.2 };
  if (look === 'leader') m.color.set(0xa9a6ac);
  if (look === 'gloam') {
    m.color.set(0x35313f);
    m.emissive.set(0x0a0314);
  }
  skins.set(look, m);
  return m;
}

/** The two wolves drawn in full (the nearest). */
const closeUps = new Map<ScanBody, number>();
const fullWithin = () => (G.creatures === 'light' || SOFTWARE_GL ? 0 : 7);

export class ScanBody {
  readonly group = new THREE.Group();
  private mesh: Record<Part, THREE.SkinnedMesh> | null = null;
  private skeletons: THREE.Skeleton[] = [];
  private eyes: THREE.Mesh[] = [];
  private gone = false;
  private dist = 10;

  /** a champion's own coat and lit eyes (everyone else shares theirs) */
  own: { skin: THREE.MeshStandardMaterial; eyes: THREE.MeshStandardMaterial | null } | null = null;

  constructor(private bones: Record<string, THREE.Bone>, private look: ScanLook, private size: number, private coat?: { tint?: THREE.Color; eyes?: boolean }) {
    if (scan) this.build();
    else void loadWolfScan().then(() => !this.gone && this.build());
  }

  private build() {
    const s = scan!, list = s.joints.map((n) => this.bones[n]), shared = skinFor(this.look);
    if (this.coat) {
      this.own = { skin: Object.assign(shared.clone(), { userData: shared.userData }), eyes: this.coat.eyes ? new THREE.MeshStandardMaterial({ color: 0x0c0612, roughness: 0.3 }) : null };
      if (this.coat.tint) this.own.skin.color.multiply(this.coat.tint);
    }
    const skin = this.own?.skin ?? shared;
    casts ??= Object.assign(new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), { name: 'wolf-shadow' });
    const mesh = {} as Record<Part, THREE.SkinnedMesh>;
    for (const part of Object.keys(s.parts) as Part[]) {
      const { geometry, inverses } = s.parts[part];
      const m = (mesh[part] = new THREE.SkinnedMesh(geometry, part === 'Mouth' ? s.mouth : skin));
      m.name = 'wolf' + part;
      const sk = new THREE.Skeleton(list, inverses);
      this.skeletons.push(sk);
      m.bind(sk, new THREE.Matrix4());
      m.frustumCulled = false;
      m.receiveShadow = true;
      m.castShadow = part === 'Light' || part === 'Far';
      this.group.add(m);
    }
    this.mesh = mesh;
    if (this.look === 'gloam' || this.own?.eyes) {
      lit ??= new THREE.MeshStandardMaterial({ color: 0x0c0612, emissive: 0xb070ff, emissiveIntensity: 2.4, roughness: 0.3 });
      const ball = new THREE.SphereGeometry(0.0125, 12, 8), head = this.bones.head, at = SCAN_RIG.bones[SCAN_RIG.bone('head')].at;
      for (const e of SCAN_EYES) {
        const o = new THREE.Mesh(ball, this.own?.eyes ?? lit);
        o.position.set(e[0] - at[0], e[1] - at[1], e[2] - at[2]);
        o.scale.set(1, 0.7, 0.8);
        head.add(o);
        this.eyes.push(o);
      }
    }
    this.lod(this.dist);
  }

  /** Show the version that suits how far away it is seen from. */
  lod(dist: number) {
    this.dist = dist;
    const m = this.mesh;
    if (!m) return;
    const d = dist / Math.max(0.6, this.size);
    let full = false;
    if (d < fullWithin()) {
      full = closeUps.has(this) || closeUps.size < 2;
      if (!full) for (const [other, od] of closeUps) if (od > d + 1) (closeUps.delete(other), setStandIn(other, null), (full = true));
      if (full) (closeUps.set(this, d), setStandIn(this, { full: m.full, light: m.Light }));
    }
    if (!full && closeUps.delete(this)) setStandIn(this, null);
    const near = !full && !SOFTWARE_GL && d < 20 * Math.min(1, Q.detail + 0.1), far = d > 45 * Math.min(1, Q.detail + 0.1);
    m.full.visible = full;
    m.Near.visible = near;
    m.Far.visible = far;
    m.Light.visible = !far;
    m.Light.material = full || near ? casts! : m.full.material;
    for (const e of this.eyes) e.visible = d < 60;
  }

  /** The mouth's inside is only there to see when it is open. */
  mouth(open: boolean) {
    if (this.mesh) this.mesh.Mouth.visible = open && this.dist < 30;
  }

  dispose() {
    this.gone = true;
    closeUps.delete(this);
    setStandIn(this, null);
    for (const e of this.eyes) e.removeFromParent();
    this.eyes[0]?.geometry.dispose();
    for (const s of this.skeletons) s.dispose();
    this.own?.skin.dispose();
    this.own?.eyes?.dispose();
  }
}
