import { forgetTraversalSurface } from '../player/traversalSurfaces';
import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';

// Collision membership bits.
export const G_STATIC = 0x0001;
export const G_PLAYER = 0x0002;
export const G_ENEMY = 0x0004;

/** Interaction-group word: high 16 bits = membership, low 16 = filter. */
export const groups = (membership: number, filter: number) => ((membership & 0xffff) << 16) | (filter & 0xffff);
/** Query groups that only see static world geometry. */
export const STATIC_ONLY = groups(0xffff, G_STATIC);

export class Physics {
  world!: RAPIER.World;
  R = RAPIER;

  async init() {
    await RAPIER.init();
    // Gravity is handled by the character controllers themselves.
    this.world = new RAPIER.World({ x: 0, y: 0, z: 0 });
    // After each step Rapier looks through every body and collider for ones that
    // soft bodies made or cut away. There are none here, and it cost more than
    // the step itself.
    (this.world as unknown as { mapNewSoftBodies(): void }).mapNewSoftBodies = () => {};
  }

  step(dt: number) {
    this.world.timestep = dt;
    this.world.step();
  }

  private fixedBody(pos: THREE.Vector3, rot?: THREE.Quaternion) {
    const d = RAPIER.RigidBodyDesc.fixed().setTranslation(pos.x, pos.y, pos.z);
    if (rot) d.setRotation({ x: rot.x, y: rot.y, z: rot.z, w: rot.w });
    return this.world.createRigidBody(d);
  }

  // ---- the veil (the Dark) ----
  // In the Dark the land is the same land, but nothing anyone built stands on
  // it: every fixed collider except the terrain's heightfields switches off
  // while the veil is up, including ones that stream in meanwhile. Colliders
  // made inside `physics.dark(...)` belong to the Dark and stay solid.
  private veiled: Set<RAPIER.Collider> | null = null;
  private darkDepth = 0;
  private darkOwned = new WeakSet<RAPIER.Collider>();
  get veilUp() {
    return !!this.veiled;
  }
  private veilable(c: RAPIER.Collider) {
    if (!c.isEnabled() || this.darkOwned.has(c)) return false;
    const b = c.parent();
    if (b && !b.isFixed()) return false;
    return c.shapeType() !== RAPIER.ShapeType.HeightField;
  }
  /** Raise (true) or lower (false) the veil. */
  veil(on: boolean) {
    if (on && !this.veiled) {
      const v = (this.veiled = new Set());
      this.world.forEachCollider((c) => {
        if (this.veilable(c)) {
          c.setEnabled(false);
          v.add(c);
        }
      });
    } else if (!on && this.veiled) {
      const v = this.veiled;
      this.veiled = null;
      // Only colliders that still exist are visited (some were removed meanwhile).
      this.world.forEachCollider((c) => {
        if (v.has(c)) c.setEnabled(true);
      });
    }
  }
  /** Make colliders that belong to the Dark (they stay solid under the veil). */
  dark<T>(fn: () => T): T {
    this.darkDepth++;
    try {
      return fn();
    } finally {
      this.darkDepth--;
    }
  }
  private track(c: RAPIER.Collider) {
    if (this.darkDepth > 0) this.darkOwned.add(c);
    else if (this.veiled && this.veilable(c)) {
      c.setEnabled(false);
      this.veiled.add(c);
    }
    return c;
  }

  addBox(pos: THREE.Vector3, half: THREE.Vector3, rot?: THREE.Quaternion) {
    const b = this.fixedBody(pos, rot);
    return this.track(this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(half.x, half.y, half.z).setCollisionGroups(groups(G_STATIC, 0xffff)),
      b,
    ));
  }

  addCylinder(pos: THREE.Vector3, halfHeight: number, radius: number) {
    const b = this.fixedBody(pos);
    return this.track(this.world.createCollider(
      RAPIER.ColliderDesc.cylinder(halfHeight, radius).setCollisionGroups(groups(G_STATIC, 0xffff)),
      b,
    ));
  }

  addTrimesh(vertices: Float32Array, indices: Uint32Array) {
    const b = this.fixedBody(new THREE.Vector3());
    return this.track(this.world.createCollider(
      RAPIER.ColliderDesc.trimesh(vertices, indices).setCollisionGroups(groups(G_STATIC, 0xffff)),
      b,
    ));
  }

  /**
   * Terrain heightfield centred at `center`, spanning sizeX x sizeZ metres.
   * `heights` is (rows+1) x (cols+1) samples in column-major order: the sample
   * for column c (along +X) and row r (along +Z) is heights[c * (rows + 1) + r].
   */
  addHeightfield(center: THREE.Vector3, rows: number, cols: number, heights: Float32Array, sizeX: number, sizeZ: number) {
    const b = this.fixedBody(center);
    return this.world.createCollider(
      RAPIER.ColliderDesc.heightfield(rows, cols, heights, { x: sizeX, y: 1, z: sizeZ }).setCollisionGroups(groups(G_STATIC, 0xffff)),
      b,
    );
  }

  /** Remove a static collider and the fixed body it was created on. */
  removeStatic(c: RAPIER.Collider) {
    forgetTraversalSurface(c);
    this.veiled?.delete(c);
    const body = c.parent();
    this.world.removeCollider(c, false);
    if (body) this.world.removeRigidBody(body);
  }

  /**
   * Nothing static (walls, houses, rocks, the terrain's colliders) stands
   * between two points. Stops a hair short of the far end so the target's
   * own footing doesn't count.
   */
  lineOfSight(from: THREE.Vector3, to: THREE.Vector3, margin = 0.3) {
    const d = from.distanceTo(to);
    if (d <= margin) return true;
    const dir = to.clone().sub(from).divideScalar(d);
    return this.castRay(from, dir, d - margin) === null;
  }

  /** Ray against static geometry. Returns hit distance or null. */
  castRay(origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number, filterGroups = STATIC_ONLY): number | null {
    const ray = new RAPIER.Ray(origin, dir);
    const hit = this.world.castRay(ray, maxDist, true, undefined, filterGroups);
    return hit ? hit.timeOfImpact : null;
  }

  createCharacterController(offset = 0.02) {
    const c = this.world.createCharacterController(offset);
    c.setUp({ x: 0, y: 1, z: 0 });
    c.setMaxSlopeClimbAngle((48 * Math.PI) / 180);
    c.setMinSlopeSlideAngle((55 * Math.PI) / 180);
    c.enableAutostep(0.4, 0.15, false);
    c.enableSnapToGround(0.35);
    c.setApplyImpulsesToDynamicBodies(false);
    c.setSlideEnabled(true);
    return c;
  }
}

/** Wireframe of every collider (?debug=physics). Call update() each frame. */
export class PhysicsDebug {
  private lines: THREE.LineSegments;
  constructor(scene: THREE.Scene) {
    this.lines = new THREE.LineSegments(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true, opacity: 0.8 }),
    );
    this.lines.frustumCulled = false;
    this.lines.renderOrder = 999;
    scene.add(this.lines);
  }
  update() {
    const { vertices, colors } = physics.world.debugRender();
    const g = this.lines.geometry;
    g.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
    g.setAttribute('color', new THREE.BufferAttribute(colors, 4));
  }
}

export const physics = new Physics();
