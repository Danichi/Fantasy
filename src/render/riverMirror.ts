import { withStandIns } from './standIns';
import { VIEW } from './view';
import * as T from 'three';
import { G, Q } from '../core/settings';

const mirrors = new WeakMap<T.Scene, RiverMirror>();
/** Will a reflection be drawn from here? */
export function mirrorNear(scene: T.Scene, eye: T.Vector3) {
  const m = mirrors.get(scene);
  return !!m?.active && G.reflections && eye.distanceTo(m.middle) < 140;
}
export function renderRiverMirror(renderer: T.WebGLRenderer, scene: T.Scene, camera: T.PerspectiveCamera) {
  mirrors.get(scene)?.render(renderer, scene, camera);
}

// One planar capture for the nearly level reach at Lantern. Keep its view
// matrix paired with the image so a skipped frame still projects correctly.
export class RiverMirror {
  readonly uniforms = {
    riverImage: { value: null as T.Texture | null },
    riverProjection: { value: new T.Matrix4() },
    riverAmount: { value: 0 },
  };
  private target?: T.WebGLRenderTarget;
  private mirror = new T.PerspectiveCamera();
  private frame = 0;
  private bounds = new T.Sphere(new T.Vector3(820, 1, 113), 58);
  readonly middle = this.bounds.center;
  private frustum = new T.Frustum();
  private vp = new T.Matrix4();
  private lastEye = new T.Vector3();
  private lastRotation = new T.Quaternion();
  active = false;

  constructor(
    scene: T.Scene,
    private water: T.Material,
    private foam: T.Material,
  ) {
    mirrors.set(scene, this);
  }

  render(renderer: T.WebGLRenderer, scene: T.Scene, camera: T.PerspectiveCamera) {
    const level = 1.025;
    const u = this.uniforms,
      eye = camera.position;
    const distance = eye.distanceTo(this.bounds.center);
    u.riverAmount.value = 0;
    if (!this.active || distance >= 140 || !G.reflections || eye.y <= level || renderer.xr.isPresenting) {
      if (this.target && (!this.active || distance > 195)) {
        this.target.dispose();
        this.target = undefined;
        u.riverImage.value = null;
      }
      return;
    }
    camera.updateMatrixWorld();
    this.vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (!this.frustum.setFromProjectionMatrix(this.vp).intersectsSphere(this.bounds)) return;
    u.riverAmount.value = 1 - T.MathUtils.smoothstep(distance, 90, 140);
    const full = Q.view > 1.2;
    if (
      !full &&
      this.target &&
      ++this.frame % 2 &&
      eye.distanceToSquared(this.lastEye) < 0.09 &&
      camera.quaternion.angleTo(this.lastRotation) < 0.04
    )
      return;
    this.lastEye.copy(eye);
    this.lastRotation.copy(camera.quaternion);
    const width = full ? 768 : 448;
    const height = Math.max(128, Math.min(768, Math.round(width / camera.aspect)));
    this.target ??= new T.WebGLRenderTarget(width, height, {
      type: renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType,
    });
    this.target.setSize(width, height);
    const m = this.mirror;
    m.position.copy(eye);
    m.position.y = 2 * level - eye.y;
    const dir = camera.getWorldDirection(new T.Vector3());
    dir.y *= -1;
    m.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    m.up.y *= -1;
    m.lookAt(dir.add(m.position));
    m.updateMatrixWorld();
    m.projectionMatrix.copy(camera.projectionMatrix);
    // Replace near clip with the water plane, excluding the river bed.
    const plane = new T.Plane(new T.Vector3(0, 1, 0), -level).applyMatrix4(m.matrixWorldInverse);
    const p = new T.Vector4(...plane.normal.toArray(), plane.constant);
    const corner = new T.Vector4(Math.sign(p.x), Math.sign(p.y), 1, 1).applyMatrix4(camera.projectionMatrixInverse);
    const denom = p.dot(corner);
    if (denom <= 0.001) {
      u.riverAmount.value = 0;
      this.frame = 1;
      return;
    }
    p.multiplyScalar(2 / denom);
    const e = m.projectionMatrix.elements;
    e[2] = p.x;
    e[6] = p.y;
    e[10] = p.z + 1;
    e[14] = p.w;
    m.projectionMatrixInverse.copy(m.projectionMatrix).invert();
    u.riverProjection.value.multiplyMatrices(m.projectionMatrix, m.matrixWorldInverse);
    const previous = renderer.getRenderTarget();
    const visible = this.water.visible,
      foam = this.foam.visible;
    this.water.visible = this.foam.visible = false;
    try {
      renderer.setRenderTarget(this.target);
      VIEW.small = true;
      withStandIns(() => renderer.render(scene, m));
      u.riverImage.value = this.target.texture;
    } finally {
      VIEW.small = false;
      renderer.setRenderTarget(previous);
      this.water.visible = visible;
      this.foam.visible = foam;
    }
  }
}
