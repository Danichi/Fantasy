import * as T from 'three';

// The sun's own shadow map covers a few tens of metres round the player, so that
// what is near stays sharp. Beyond it a second, wide one takes over: it is
// drawn once in a while (when you have walked on, turned, or the sun has moved),
// and only the screen pass reads it, so no material pays for it.

const empty = new T.Scene();

export class FarShadow {
  private light = new T.DirectionalLight();
  private at = new T.Vector3(Infinity, 0, 0);
  private from = new T.Vector3();
  private look = new T.Vector3();
  private wait = 0;
  on = true;
  readonly uniforms = {
    farShade: { value: null as T.Texture | null },
    farSpace: { value: new T.Matrix4() },
  };
  constructor() {
    const s = this.light.shadow;
    s.camera.near = 1;
    this.light.add(this.light.target);
    this.light.matrixWorldAutoUpdate = false;
  }
  reset() {
    this.at.x = Infinity;
    this.wait = 0;
  }
  /** Draw it anew if it has gone stale. `reach`: half its width in metres. True when it is there to read. */
  update(r: T.WebGLRenderer, scene: T.Scene, camera: T.PerspectiveCamera, sun: T.Vector3, reach: number, size: number) {
    const u = this.uniforms, l = this.light, s = l.shadow;
    if (!this.on || !r.shadowMap.enabled || sun.y < 0.03) return this.drop();
    this.wait--;
    const f = camera.getWorldDirection(new T.Vector3()).setY(0).normalize();
    const ahead = f.clone().multiplyScalar(reach * 0.62).add(camera.position);
    const fresh = this.at.distanceTo(ahead) < reach * 0.22 && this.from.dot(sun) > 0.99993 && this.look.dot(f) > 0.93 && s.camera.right === reach;
    if (u.farShade.value && (fresh || this.wait > 0)) return true;
    this.wait = 14;
    this.at.copy(ahead);
    this.from.copy(sun);
    this.look.copy(f);
    if (s.camera.right !== reach) {
      s.camera.left = s.camera.bottom = -reach;
      s.camera.right = s.camera.top = reach;
      s.camera.far = reach * 4;
      s.camera.updateProjectionMatrix();
    }
    s.mapSize.setScalar(size);
    // (snapped to its own texels, so that nothing crawls when it is redrawn)
    const texel = (reach * 2) / size;
    ahead.set(Math.round(ahead.x / texel) * texel, Math.round(camera.position.y / 8) * 8, Math.round(ahead.z / texel) * texel);
    l.position.copy(ahead).addScaledVector(sun, reach * 2);
    l.matrixWorld.makeTranslation(l.position);
    l.target.matrixWorld.makeTranslation(ahead);
    // (three.js only draws a shadow map from inside a render: give it an empty one)
    const map = r.shadowMap, needs = map.needsUpdate, clear = r.autoClear;
    empty.onAfterRender = () => {
      map.needsUpdate = true;
      map.render([l], scene, camera);
    };
    r.autoClear = false;
    try {
      r.render(empty, camera);
    } finally {
      map.needsUpdate = needs;
      r.autoClear = clear;
    }
    const depth = s.map?.depthTexture;
    u.farShade.value = depth?.compareFunction ? depth : null;
    u.farSpace.value.copy(s.matrix);
    return !!u.farShade.value;
  }
  private drop() {
    if (this.uniforms.farShade.value) this.light.shadow.map?.dispose(), (this.light.shadow.map = null);
    this.uniforms.farShade.value = null;
    this.reset();
    return false;
  }
}
