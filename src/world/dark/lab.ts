import '../../render/stylize';
import * as THREE from 'three';
import { Renderer } from '../../render/renderer';
import { DarkAir } from '../../render/darkAir';
import { DARK } from '../../render/post';
import { initCompressedGltf } from '../../core/gltf';
import { physics } from '../../physics/physics';
import { loadWorldMap } from '../worldMap';
import { heightAt, initTerrainData, Terrain } from '../terrain';
import { GRAVEWOOD } from '../terrainHeight';
import { nearestTrodden } from './ground';
import { darkTexturesReady } from './surfaces';

// The Dark by itself, for looking at (dark-lab.html): the real land, light and
// air, without the rest of the game, so it opens in seconds. Dev server only.
//   ?night=0..1  ?hour=0..24  ?bare (no land)
const q = new URLSearchParams(location.search);
const r = new Renderer(document.getElementById('game')!);
initCompressedGltf(r.renderer);
await physics.init();
await loadWorldMap();
initTerrainData();
const terrain = new Terrain(r.scene, r.renderer);
terrain.setDark(true);
const air = new DarkAir();
air.enter(r);
DARK.value = 1;
r.scene.add(r.camera);

const lab = {
  THREE, r, air, terrain, physics, heightAt, night: Number(q.get('night') ?? 0), hour: Number(q.get('hour') ?? 12),
  /** things that want telling where the eye is */
  updates: [] as ((dt: number, eye: THREE.Vector3) => void)[],
  /** Stand at x, z, h metres up, look at a point; draw `n` frames. */
  look(x: number, z: number, h: number, tx: number, tz: number, th: number, fov = 58, n = 3) {
    const c = r.camera;
    c.position.set(x, heightAt(x, z) + h, z);
    c.fov = fov;
    c.updateProjectionMatrix();
    c.lookAt(tx, heightAt(tx, tz) + th, tz);
    c.updateMatrixWorld();
    const d = Math.hypot(tx - x, tz - z), k = Math.min(1, 26 / d), focus = new THREE.Vector3(x + (tx - x) * k, 0, z + (tz - z) * k);
    focus.y = heightAt(focus.x, focus.z);
    terrain.update(c.position, focus, 1000);
    for (let i = 0; i < n; i++) {
      air.apply(r, 0.016, lab.hour, lab.night);
      for (const f of lab.updates) f(0.016, c.position);
      r.followShadow(focus);
      r.render(0.05);
    }
  },
};
(window as any).lab = lab;
// The Dark's parts, each by name: ?with=wilds,gravewood,water,skyline
const PARTS: Record<string, () => Promise<{ make: () => { group: THREE.Object3D; ready?: Promise<unknown>; warm?(at: THREE.Vector3): void; update?(dt: number, eye: THREE.Vector3): void } }>> = {
  wilds: () => import('./wilds').then((m) => ({ make: () => new m.DarkWilds() })),
  water: () =>
    import('./water').then((m) => ({
      make: () => {
        const w = new m.DarkWater();
        r.reflect = (a, b, c) => w.reflect(a, b, c);
        return w;
      },
    })),
  // every wild ruin, in a row on the plain south of the Glen road
  ruins: () =>
    import('./ruins').then((m) => ({
      make: () => {
        const group = new THREE.Group(), mats = m.ruinMats(), crack = new THREE.MeshBasicMaterial({ color: 0x6a3cff, side: THREE.DoubleSide });
        m.RUIN_KINDS.forEach((kind, i) => {
          const kit = new m.RuinKit(300 + i * 60, 420, 0.4, 77 + i);
          m.ruin(kit, kind);
          group.add(kit.finish(mats, crack).group);
        });
        return { group };
      },
    })),
  skyline: () => import('./skyline').then((m) => ({ make: () => new m.DarkSkyline() })),
  land: () => import('./landform/rock').then((m) => ({ make: () => new m.LandRock() })),
  aurelleLand: () => import('./landform/rock').then((m) => ({ make: () => new m.LandRock('aurelle') })),
  aurelle: () => import('./aurelleDark').then((m) => ({ make: () => new m.AurelleDark() })),
  glen: () => import('./glenDark').then((m) => ({ make: () => new m.GlenDark() })),
  gravewood: () => import('./gravewoodDark').then((m) => ({ make: () => new m.GravewoodDark() })),
};
/** where you start (?at=aurelle) */
const START = q.get('at') === 'aurelle' ? new THREE.Vector3(4140, 0, -1260) : new THREE.Vector3(GRAVEWOOD.x, 6, GRAVEWOOD.y);
for (const name of (q.get('with') ?? '').split(',').filter(Boolean)) {
  const part = (await PARTS[name]!()).make();
  await part.ready;
  part.warm?.(START);
  r.scene.add(part.group);
  if (part.update) lab.updates.push((dt, eye) => part.update!(dt, eye));
  (lab as any)[name] = part;
}
lab.updates.push((_, eye) => nearestTrodden(eye));
await darkTexturesReady();
(window as any).__ready = true;
