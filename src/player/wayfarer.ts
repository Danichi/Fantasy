import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { twoBoneIK, setWorldQuat } from './ik';

const V = T.Vector3,
  Q = T.Quaternion;
const base = '/assets/wayfarer/';
const faceParts = ['Face', 'Hair', 'Ivory', 'Iris', 'Pupil', 'Glint', 'Sable', 'Umber'];
export class Wayfarer {
  readonly root = new T.Group();
  readonly meshes: T.SkinnedMesh[] = [];
  readonly bones = new Map<string, T.Bone>();
  model!: T.Group;
  private rest = new V();
  private phase = 0;
  private gait = 0;
  private direction = new V(0, 0, 1);
  bone(key: string) {
    const b = this.bones.get(key);
    if (!b) throw Error('Missing traveller joint ' + key);
    return b;
  }
  async load() {
    const loader = new T.TextureLoader();
    const surface = new Map<string, T.MeshStandardMaterial>();
    async function paint(names: string, color: number, roughness: number, metalness = 0, file = '', normal = '') {
      const m = new T.MeshStandardMaterial({ color, roughness, metalness, side: T.DoubleSide });
      const texture = async (id: string) => {
        const t = await loader.loadAsync(base + id + '.webp');
        t.anisotropy = 8;
        t.wrapS = t.wrapT = T.RepeatWrapping;
        return t;
      };
      if (file) {
        m.map = await texture(file);
        m.map.colorSpace = T.SRGBColorSpace;
      }
      if (normal) {
        m.normalMap = await texture(normal);
        m.normalScale.setScalar(file === 'skin' ? 0.56 : 0.78);
      }
      if (names === 'Pauldron') {
        m.normalMap = await texture('brown_leather-nor_gl');
        m.normalScale.setScalar(0.19);
      }
      if (file === 'skin') m.vertexColors = true;
      if (names === 'Glint') m.emissive.setHex(0xffebce);
      if (file === 'hair') m.alphaTest = 0.38;
      for (const name of names.split(' ')) surface.set(name, m);
    }
    const [asset] = await Promise.all([
      new GLTFLoader().loadAsync(base + 'wayfarer.glb'),
      paint('Face Hands', 0xf3e7e0, 0.59, 0, 'skin', 'normal'),
      paint('Sable', 0x301d16, 0.88),
      paint('Umber', 0x583522, 0.83),
      paint('Hair', 0xe1b496, 0.7, 0, 'hair'),
      paint('Ivory', 0xb3a28b, 0.28),
      paint('Iris', 0x324339, 0.21),
      paint('Pupil', 0x110f09, 0.21),
      paint('Glint', 0xffffff, 0.09),
      paint('Wool', 0x5c948c, 0.84, 0, 'poly_wool_herringbone-Diffuse', 'poly_wool_herringbone-nor_gl'),
      paint('Linen', 0xe3d2a8, 0.8, 0, 'rough_linen-Diffuse', 'rough_linen-nor_gl'),
      paint('Breeches Sole', 0x464351, 0.91, 0, 'rough_linen-Diffuse', 'rough_linen-nor_gl'),
      paint('Boot Bracer Facing', 0xd49868, 0.54, 0, 'brown_leather-Diffuse', 'brown_leather-nor_gl'),
      paint('Straps BracerTrim', 0x905532, 0.49, 0, 'brown_leather-Diffuse', 'brown_leather-nor_gl'),
      paint('Brass BracerGold PauldronGold', 0xd49c44, 0.33, 0.68),
      paint('Pauldron', 0x6f7880, 0.43, 0.62),
    ]);
    this.model = asset.scene;
    this.root.add(this.model);
    this.model.traverse((o) => {
      if (o instanceof T.Bone) this.bones.set(o.name, o);
      if (o instanceof T.SkinnedMesh) {
        const m = surface.get(o.name);
        if (!m) throw Error('No surface for ' + o.name);
        o.material = m;
        if (o.name === 'Hands') {
          o.material = m.clone();
          o.material.vertexColors = false;
        }
        o.castShadow = o.receiveShadow = true;
        o.frustumCulled = false;
        this.meshes.push(o);
      }
    });
    this.rest.copy(this.bone('pelvis').position);
  }
  showHead(v: boolean) {
    for (const m of this.meshes) if (faceParts.includes(m.name)) m.visible = v;
  }
  // Gait is driven by distance on the floor. Both feet use a linear support
  // interval and a cubic return arc, then solve against the actual stair surface.
  pose(
    dt: number,
    time: number,
    local: T.Vector3,
    jump: number,
    ground: (x: number, z: number) => number,
    reach: T.Vector3 | undefined,
    grip: number,
  ) {
    const speed = local.length(),
      run = T.MathUtils.smoothstep(speed, 1.65, 4.7);
    this.gait = T.MathUtils.damp(this.gait, Math.min(1, speed / 1.05), 15, dt);
    if (speed > 0.02) this.direction.lerp(local.clone().normalize(), 1 - Math.exp(-dt * 20)).normalize();
    const cycle = 1.46 + run * 1.52;
    this.phase = (this.phase + (speed * dt) / cycle) % 1;
    const wave = Math.sin(this.phase * Math.PI * 2),
      weight = this.gait * (1 - jump);
    for (const b of this.bones.values()) b.quaternion.identity();
    const hips = this.bone('pelvis');
    hips.position.copy(this.rest);
    hips.position.x += 0.025 * wave * weight;
    hips.position.y -=
      0.013 + weight * (0.028 + 0.035 * run) * (1 + Math.cos(this.phase * 4 * Math.PI)) * 0.5 + 0.095 * jump;
    hips.rotation.y = 0.095 * Math.cos(this.phase * 2 * Math.PI) * weight;
    this.bone('lumbar').rotation.x = 0.024 + 0.145 * run + 0.08 * jump;
    this.bone('ribs').rotation.set(0.014 * Math.sin(time * 2.4), -hips.rotation.y * 1.95, 0.035 * wave * weight);
    this.bone('throat').rotation.x = -0.11 * run;
    this.bone('skull').rotation.set(
      -0.022 + 0.017 * Math.cos(time * 1.34),
      0.046 * Math.sin(time * 0.84) + hips.rotation.y * 0.7,
      0,
    );
    this.root.updateMatrixWorld(true);
    const at = (p: T.Vector3) => p.applyMatrix4(this.root.matrixWorld);
    for (const s of ['l', 'r']) {
      const sign = s === 'l' ? 1 : -1;
      const phase = (this.phase + (sign === 1 ? 0 : 0.5)) % 1,
        stance = 0.58 - 0.23 * run;
      const q = Math.max(0, (phase - stance) / (1 - stance));
      const reachZ = (phase < stance ? 0.5 - phase / stance : q * q * (3 - 2 * q) - 0.5) * stance * cycle * weight;
      const lift = Math.sin(Math.PI * q) * weight;
      const leg = this.bone(s + 'hip'),
        knee = this.bone(s + 'knee'),
        ankle = this.bone(s + 'ankle');
      const foot = at(
        new V(
          sign * 0.128 + reachZ * this.direction.x,
          0.08 + lift * (0.135 + 0.21 * run) + jump * (sign > 0 ? 0.29 : 0.12),
          0.018 + reachZ * this.direction.z + jump * sign * 0.23,
        ),
      );
      if (!jump) foot.y += ground(foot.x, foot.z) - this.root.position.y;
      twoBoneIK(leg, knee, ankle, foot, at(new V(sign * 0.17, 0.51, 0.87)), 1);
      setWorldQuat(
        ankle,
        this.root.quaternion
          .clone()
          .multiply(new Q().setFromEuler(new T.Euler(lift * (0.31 + 0.5 * run) + jump * 0.3, sign * 0.08, 0))),
      );
      this.bone(s + 'toe').rotation.x = -0.19 * lift;
      this.bone(s + 'lid').rotation.x = 0.14 + 0.43 * Math.pow(Math.max(0, Math.cos(1.86 * time + 2.4)), 190);
      this.bone(s + 'eye').rotation.y = 0.046 * Math.sin(time * 2.2);
      const arm = this.bone(s + 'arm'),
        elbow = this.bone(s + 'elbow'),
        palm = this.bone(s + 'palm');
      const swing = -sign * Math.cos(this.phase * 2 * Math.PI) * weight;
      const hand = at(
        new V(
          sign * (0.286 + 0.08 * jump),
          0.971 + 0.09 * swing * swing + run * 0.184 + 0.16 * jump,
          0.085 + swing * (0.235 + 0.1 * run) + 0.13 * run,
        ),
      );
      if (sign < 0 && reach) hand.lerp(reach, grip);
      twoBoneIK(arm, elbow, palm, hand, at(new V(sign * 0.44, 1.24, -0.53)), 1);
      const twist = this.bone(s + 'twist');
      twist.quaternion.setFromAxisAngle(palm.position.clone().normalize(), sign * (0.35 + run * 0.24));
      for (let digit = 1; digit <= 5; digit++)
        for (let j = 1; j <= 3; j++) {
          const curl = (digit === 1 ? 0.11 : 0.22 + 0.018 * digit) + 0.2 * run + 0.36 * grip;
          this.bone(s + digit + j).rotation.z = -sign * curl;
        }
    }
    this.root.updateMatrixWorld(true);
  }
}
