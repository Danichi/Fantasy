import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { captureRest, retargetClip, HUMANOID_TO_UE } from '../../anim/retarget';
import { Character } from '../../player/character';
import { Animator } from '../../player/animator';
import { RigLayer } from '../../player/rigLayer';
import { Mantle } from '../../player/mantle';
import { Equipment } from '../../items/equipment';
import { twoBoneIK } from '../../player/ik';
import { Walker } from './walk';
import type { inventory } from './lane';

type Bag = ReturnType<typeof inventory>['bag'];
const slot = 'sunwheel.traveller.v1';
const V = T.Vector3;
const gear = ['wayfarerCloak', 'pauldrons', 'gauntlets'];
const angle = (v: number) => Math.atan2(Math.sin(v), Math.cos(v));

export class Traveller {
  readonly actor = new Character();
  readonly rig = new RigLayer(this.actor);
  readonly kit = new Equipment(this.actor, this.rig);
  readonly cloak = new Mantle();
  private animator!: Animator;
  private velocity = new V();
  private reach?: T.Vector3;
  private gesture = 0;
  private time = 0;
  private distance = 2.65;
  private boom = 2.65;
  private airborne = 0;
  private airTime = 0;
  private saved = true;
  private stamina = 1;
  private exhausted = false;
  first = false;
  constructor(
    private walker: Walker,
    private bag: Bag,
  ) {}
  async load(scene: T.Scene) {
    const c = this.actor;
    await c.load(
      '/assets/character/',
      {
        model: 'character.glb',
        keepOutfit: true,
        clips: [
          'walk',
          'run',
          'jump',
          'walk_back',
          'run_back',
          'strafe_l',
          'strafe_r',
          'strafe_run_l',
          'strafe_run_r',
        ],
      },
      {
        body: 'male',
        outfit: 'ranger',
        hood: false,
        hair: 'simpleparted',
        hairColor: 0x593827,
        beard: true,
        pauldron: true,
        bracers: true,
      },
    );
    // The combat idle is a sideways guard. Use the relaxed civilian stance for travel.
    const rest = await new GLTFLoader().loadAsync('/assets/anims/idle.glb');
    const idle = retargetClip(rest.animations[0], captureRest(rest.scene), c.restPose!, HUMANOID_TO_UE);
    idle.name = 'idle';
    c.clips.set('idle', idle);
    this.animator = new Animator(c);
    this.animator.update(0, { local: { x: 0, z: 0 }, grounded: true });
    this.rig.setup();
    c.root.add(this.cloak.mesh);
    c.root.rotation.y = Math.PI;
    scene.add(c.root);
    this.kit.showArmor = false;
    let worn = gear;
    try {
      const data = JSON.parse(localStorage.getItem(slot) ?? 'null');
      if (
        data &&
        Array.isArray(data.worn) &&
        Object.keys(this.bag).every((k) => {
          const value = data.bag?.[k];
          return typeof this.bag[k as keyof Bag] === 'boolean'
            ? typeof value === 'boolean'
            : Number.isSafeInteger(value) && value >= 0;
        })
      ) {
        worn = data.worn;
        for (const key of Object.keys(this.bag)) Object.assign(this.bag, { [key]: data.bag[key] });
      }
    } catch {
      this.saved = false;
    }
    for (const id of gear) {
      const item = this.kit.add(id);
      if (worn.includes(id)) this.kit.equip(item.uid);
    }
    this.dress();
  }
  private dress() {
    this.cloak.mesh.visible = !!this.kit.inSlot('cloak');
    this.actor.model.traverse((o) => {
      if (/Pauldron/.test(o.name)) o.visible = !!this.kit.inSlot('shoulders');
      if (/Bracer/.test(o.name)) o.visible = !!this.kit.inSlot('hands');
    });
  }
  save() {
    try {
      localStorage.setItem(
        slot,
        JSON.stringify({
          bag: this.bag,
          worn: this.kit.items.filter((i) => this.kit.slotOf(i.uid)).map((i) => i.def.id),
        }),
      );
      this.saved = true;
    } catch {
      this.saved = false;
    }
  }
  toggle(index: number) {
    const item = this.kit.items[index];
    if (!item) return;
    const where = this.kit.slotOf(item.uid);
    if (where) this.kit.unequip(where);
    else this.kit.equip(item.uid);
    this.dress();
    this.save();
  }
  panel() {
    return (
      this.kit.items
        .map(
          (item, i) =>
            `<div style="display:flex;gap:24px;justify-content:space-between"><span>${i + 1}　${item.def.name}</span><span style="color:#ebc17d">${this.kit.slotOf(item.uid) ? 'Worn' : 'Packed'}</span></div>`,
        )
        .join('') +
      `<small style="margin:10px 0">1 – 3　EQUIP / STOW</small>${this.saved ? '' : 'Session only · storage unavailable<br>'}`
    );
  }
  zoom(delta: number) {
    this.distance = T.MathUtils.clamp(this.distance + delta * 0.002, 1.12, 4.1);
  }
  interact(where: T.Vector3) {
    this.reach = where.clone();
    this.gesture = 0.62;
  }
  jump() {
    if (this.airTime === 0 && this.stamina > 0.17) {
      this.airTime = 0.001;
      this.stamina -= 0.16;
      this.rig.releaseFeet();
    }
  }
  private ground = (x: number, z: number) => {
    let floor = 0;
    for (const p of this.walker.plots) {
      const [u, v] = p.local(x, z);
      floor = Math.max(floor, p.height(u, v, this.walker.feet));
    }
    return Math.abs(floor - this.walker.feet) < 0.34 ? floor : this.walker.feet;
  };
  move(dt: number, yaw: number, f: number, s: number, keys: Set<string>, wind: number, wet: number) {
    this.time += dt;
    const c = this.actor,
      eye = this.walker.eye,
      old = eye.clone();
    const sprint = (keys.has('ShiftLeft') || keys.has('ShiftRight')) && !this.exhausted && !!(f || s);
    this.stamina = T.MathUtils.clamp(this.stamina + dt * (sprint ? -0.125 : 0.09), 0, 1);
    if (this.stamina <= 0.01) this.exhausted = true;
    if (this.stamina > 0.28) this.exhausted = false;
    const rate = keys.has('KeyX') ? 1.42 : sprint ? 5.65 : 2.85;
    const desired = new V(s, 0, -f)
      .normalize()
      .multiplyScalar(rate)
      .applyAxisAngle(new V(0, 1, 0), yaw);
    this.velocity.lerp(desired, 1 - Math.exp(-dt * (this.airTime ? 3 : f || s ? 10 : 15)));
    if (this.velocity.lengthSq() < 0.0001) this.velocity.setScalar(0);
    this.walker.move(this.velocity.x * dt, this.velocity.z * dt);
    const dx = eye.x - old.x,
      dz = eye.z - old.z,
      speed = dt > 0 ? Math.hypot(dx, dz) / dt : 0;
    const facing = this.first
      ? yaw + Math.PI
      : speed > 0.055
        ? Math.atan2(dx, dz)
        : this.reach && this.gesture > 0.3
          ? Math.atan2(this.reach.x - eye.x, this.reach.z - eye.z)
          : c.root.rotation.y;
    const turn = angle(facing - c.root.rotation.y) * (1 - Math.exp(-dt * 15));
    c.root.rotation.y = this.first ? facing : c.root.rotation.y + turn;
    if (this.airTime) {
      this.airTime += dt;
      const phase = Math.min(1, this.airTime / 0.65);
      this.airborne = 1.95 * phase * (1 - phase);
      this.animator.setFull('jump_air', phase * this.animator.duration('jump_air'), 0.085, 0.13);
      if (phase >= 1) {
        this.airTime = 0;
        this.animator.setFull(null, 0);
      }
    }
    c.root.position.set(eye.x, this.walker.feet + this.airborne, eye.z);
    const local = new V(dx, 0, dz)
      .applyAxisAngle(new V(0, 1, 0), -c.root.rotation.y)
      .multiplyScalar(dt ? 1 / dt : 0);
    // In first person the player capsule remains centred on the eyes. Set
    // the rendered torso slightly behind them, keeping the camera out of walls.
    if (this.first) c.root.position.addScaledVector(new V(Math.sin(facing), 0, Math.cos(facing)), -0.23);
    this.animator.update(dt, {
      local: this.first ? local : { x: 0, z: speed },
      grounded: !this.airTime,
      strafe: this.first,
    });
    this.rig.apply(null);
    if (!this.airTime) this.rig.plantFeet(this.ground, 1, 0, speed < 0.1 ? 1 : 0, dt);
    if (this.reach && this.gesture > 0) {
      this.gesture = Math.max(0, this.gesture - dt);
      const pole = c.root.localToWorld(new V(-0.65, 0.82, -0.23));
      twoBoneIK(
        c.bone('RightArm')!,
        c.bone('RightForeArm')!,
        c.bone('RightHand')!,
        this.reach,
        pole,
        Math.sin((Math.PI * this.gesture) / 0.62) * 0.9,
      );
    }
    if (this.cloak.mesh.visible) {
      const joint = (name: string) => c.root.worldToLocal(c.bone(name)!.getWorldPosition(new V()));
      this.cloak.update(
        dt,
        this.time,
        joint('LeftArm'),
        joint('RightArm'),
        speed,
        turn / Math.max(dt, 0.001),
        wind,
        wet,
      );
    }
  }
  camera(camera: T.Camera, forward: T.Vector3, dt: number) {
    const eye = this.walker.eye,
      from = eye.clone();
    from.y += this.airborne;
    for (const mesh of this.actor.meshes) if (mesh.name.endsWith(':rebound')) mesh.visible = !this.first;
    if (this.first) {
      camera.position.copy(from).addScaledVector(new V(forward.x, 0, forward.z).normalize(), 0.115);
      this.actor.root.visible = true;
      return;
    }
    from.y -= 0.47;
    // Retract immediately at obstructions. Ease back out to avoid a hard cut at doorways.
    let limit = this.distance;
    const point = new V();
    for (let t = 0.08; t <= this.distance; t += 0.065) {
      point.copy(from).addScaledVector(forward, -t);
      if (
        point.y < this.walker.feet + 0.18 ||
        this.walker.plots.some((p) => {
          const [x, z] = p.local(point.x, point.z);
          if (p.kind !== 'street' && Math.abs(x) < p.w && Math.abs(z) < p.d && point.y > this.walker.feet + 2.96)
            return true;
          if (p.doors.some((d) => Math.abs(point.y - d.hinge.position.y - 1.1) < 1.2 && p.doorHits(d, x, z)))
            return true;
          return p.walls.some(
            (b) =>
              point.y >= b.min - 0.13 &&
              point.y <= b.max + 0.13 &&
              Math.abs(x - b.x) < b.w * 0.5 + 0.15 &&
              Math.abs(z - b.z) < b.d * 0.5 + 0.15,
          );
        })
      ) {
        limit = Math.max(0, t - 0.08);
        break;
      }
    }
    this.boom = Math.min(limit, T.MathUtils.damp(this.boom, limit, 6, dt));
    this.actor.root.visible = this.boom > 0.64;
    if (this.actor.root.visible) camera.position.copy(from).addScaledVector(forward, -this.boom);
    else camera.position.copy(eye).add(new V(0, this.airborne, 0));
  }
}
