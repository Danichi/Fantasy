import * as THREE from 'three';
import { compressedGltf } from '../../core/gltf';
import { G, Q, SOFTWARE_GL } from '../../core/settings';
import { castsOnly, setStandIn } from '../../render/standIns';
import { SCAN_EYES, SCAN_RIG } from './rig';

// The base wolf's body: a scanned-quality model (assets-src/bodies/wolf.glb, 1.5
// million triangles) bound to SCAN_RIG by tools/rig-wolf and made light enough
// for a pack by tools/thin-bodies.mjs. The file holds the near body (100,000
// triangles, with the rest of the sculpt painted into its normal map), the
// inside of the mouth (hidden until it opens) and two thinner copies.

const FILE = '/assets/creatures/wolf.glb';
type Part = 'Mouth' | 'Near' | 'Light' | 'Far';
interface Scan {
  parts: Record<Part, { geometry: THREE.BufferGeometry; inverses: THREE.Matrix4[] }>;
  joints: string[];
  /** the near body's surface has the sculpt's relief; the thinner copies go without */
  near: THREE.MeshStandardMaterial;
  skin: THREE.MeshStandardMaterial;
  mouth: THREE.MeshStandardMaterial;
}
let scan: Scan | null = null;
let loading: Promise<Scan> | null = null;

export function loadWolfScan() {
  loading ??= compressedGltf.loadAsync(FILE).then((g) => {
    const parts = {} as Scan['parts'];
    let joints: string[] = [], near!: THREE.MeshStandardMaterial, skin!: THREE.MeshStandardMaterial, mouth!: THREE.MeshStandardMaterial;
    g.scene.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh) return;
      const part = /(Mouth|Near|Light|Far)$/.exec(m.name)![1] as Part;
      parts[part] = { geometry: m.geometry, inverses: m.skeleton.boneInverses };
      joints = m.skeleton.bones.map((b) => b.name);
      // Every joint moves the skin by itself: no need to skin every point to find the bounds.
      m.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 4);
      if (part === 'Mouth') mouth = m.material as THREE.MeshStandardMaterial;
      else if (part === 'Near') near = m.material as THREE.MeshStandardMaterial;
      else skin = m.material as THREE.MeshStandardMaterial;
    });
    return (scan = { parts, joints, near, skin, mouth });
  });
  return loading.catch((e) => {
    loading = null; // (let a later try fetch it again)
    throw e;
  });
}

export type ScanLook = 'grey' | 'leader' | 'gloam';
type Coat = { near: THREE.MeshStandardMaterial; plain: THREE.MeshStandardMaterial };
const skins = new Map<ScanLook, Coat>();
let casts: THREE.Material | null = null;
let lit: THREE.MeshStandardMaterial | null = null;

/** The grey wolf wears the artist's own colours; the others are the same coat, tinted. */
function skinFor(look: ScanLook) {
  let c = skins.get(look);
  if (c) return c;
  const m = scan!.skin.clone();
  m.name = 'wolf-' + look;
  m.userData = { styleSoftness: 0, styleRim: look === 'gloam' ? 0.8 : 0.2 };
  if (look === 'leader') m.color.set(0xa9a6ac);
  if (look === 'gloam') {
    m.color.set(0x35313f);
    m.emissive.set(0x0a0314);
  }
  skins.set(look, (c = { plain: m, near: withRelief(m) }));
  return c;
}
/** The same coat for the near body, with the sculpt's relief. The two share their colours, so a tint or a glow shows on both. */
function withRelief(plain: THREE.MeshStandardMaterial) {
  const m = plain.clone();
  m.userData = plain.userData;
  m.normalMap = scan!.near.normalMap;
  m.normalScale.copy(scan!.near.normalScale);
  m.color = plain.color;
  m.emissive = plain.emissive;
  return m;
}

export class ScanBody {
  readonly group = new THREE.Group();
  private mesh: Record<Part, THREE.SkinnedMesh> | null = null;
  private skeletons: THREE.Skeleton[] = [];
  private eyes: THREE.Mesh[] = [];
  private gone = false;
  private dist = 10;
  private told = false;

  /** a champion's own coat and lit eyes (everyone else shares theirs) */
  own: { skin: THREE.MeshStandardMaterial; eyes: THREE.MeshStandardMaterial | null } | null = null;
  private worn: Coat | null = null;

  constructor(private bones: Record<string, THREE.Bone>, private look: ScanLook, private size: number, private coat?: { tint?: THREE.Color; eyes?: boolean }) {
    if (scan) this.build();
    else void loadWolfScan().then(() => !this.gone && this.build());
  }

  private build() {
    const s = scan!, list = s.joints.map((n) => this.bones[n]), shared = skinFor(this.look);
    if (this.coat) {
      this.own = { skin: Object.assign(shared.plain.clone(), { userData: shared.plain.userData }), eyes: this.coat.eyes ? new THREE.MeshStandardMaterial({ color: 0x0c0612, roughness: 0.3 }) : null };
      if (this.coat.tint) this.own.skin.color.multiply(this.coat.tint);
    }
    const coat = (this.worn = this.own ? { plain: this.own.skin, near: withRelief(this.own.skin) } : shared);
    casts ??= Object.assign(new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), { name: 'wolf-shadow' });
    const mesh = {} as Record<Part, THREE.SkinnedMesh>;
    for (const part of Object.keys(s.parts) as Part[]) {
      const { geometry, inverses } = s.parts[part];
      const m = (mesh[part] = new THREE.SkinnedMesh(geometry, part === 'Mouth' ? s.mouth : part === 'Near' ? coat.near : coat.plain));
      m.name = 'wolf' + part;
      const sk = new THREE.Skeleton(list, inverses);
      this.skeletons.push(sk);
      m.bind(sk, new THREE.Matrix4());
      m.frustumCulled = false;
      m.receiveShadow = true;
      m.castShadow = part === 'Light' || part === 'Far';
      if (part === 'Light') castsOnly(m);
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
    const d = dist / Math.max(0.6, this.size), keen = Math.min(1, Q.detail + 0.1);
    const near = !SOFTWARE_GL && d < (G.creatures === 'light' ? 11 : 19) * keen + (m.Near.visible ? 0.8 : 0), far = d > 45 * keen - (m.Far.visible ? 1.5 : 0);
    if (near !== m.Near.visible || !this.told) (this.told = true), setStandIn(this, near ? { full: m.Near, light: m.Light } : null);
    m.Near.visible = near;
    m.Far.visible = far;
    m.Light.visible = !far;
    m.Light.material = near ? casts! : this.worn!.plain;
    for (const e of this.eyes) e.visible = d < 60;
  }

  /** The mouth's inside is only there to see when it is open. */
  mouth(open: boolean) {
    if (this.mesh) this.mesh.Mouth.visible = open && this.dist < 30;
  }

  dispose() {
    this.gone = true;
    setStandIn(this, null);
    for (const e of this.eyes) e.removeFromParent();
    this.eyes[0]?.geometry.dispose();
    for (const s of this.skeletons) s.dispose();
    if (this.own) (this.own.skin.dispose(), this.worn?.near.dispose());
    this.own?.eyes?.dispose();
  }
}
