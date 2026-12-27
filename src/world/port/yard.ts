// The building yard: a free camera over Port Aurelle alone, for building and
// reviewing it against its five reference paintings. Open /aurelle.html.
//   ?view=1..5   a reference camera     ?only=academy,town   just those quarters
//   ?hour=15     time of day            1-5 views · WASD/QE fly · drag to look
import * as T from 'three';
import { Renderer, SUN_DIR } from '../../render/renderer';
import { paintedMaterials } from '../../render/painted';
import { initCompressedGltf } from '../../core/gltf';
import { physics } from '../../physics/physics';
import { loadWorldMap } from '../worldMap';
import { Terrain, initTerrainData, heightAt } from '../terrain';
import { WorldTime } from '../worldTime';
import { Weather } from '../weather';
import { Q } from '../../core/settings';
import { Ocean } from '../sea/ocean';
import { SEA, dangerAt, dangerWaves } from '../sea/seaState';
import { prefetchTiles } from '../tilePool';
import { greenery } from '../glen/greenery';
import { PORT_ORIGIN } from '../portCity';
import { buildPortAurelle, type PortQuarter } from '../portAurelle';

/** Eye u, v, y and target u, v, y, in city metres (y absolute): the five paintings, then working views. */
export const PORT_VIEWS: Record<string, [number, number, number, number, number, number, number?, number?]> = {
  1: [5.6, 246.4, 72.7, 5.6, 146, 48.2],
  2: [600, -454, 9, 460, -400, 16, 25, 9.4],
  3: [-289.5, 106, 82.4, -205, 40, 66, 62],
  4: [-55, 9, 7.8, -17.4, -4.7, 8.9, 50],
  5: [58, 141, 4.8, 58, 101.1, 1.2, 58],
};
async function yard() {
  const q = new URLSearchParams(location.search), tag = document.getElementById('tag')!;
  // Review pictures are drawn at full quality even on a software rasteriser.
  if (q.has('still')) Object.assign(Q, { post: !q.has('nopost'), pixelRatio: 1, shadowMapSize: 4096, shadows: true });
  const r = new Renderer(document.getElementById('game')!), { camera, scene, renderer } = r, canvas = renderer.domElement, eye = camera.position;
  camera.fov = Number(q.get('fov') ?? 45); camera.updateProjectionMatrix();
  initCompressedGltf(renderer);
  await Promise.all([physics.init(), loadWorldMap(), r.useValleySky()]);
  initTerrainData();
  const list: [number, number][] = [];
  for (let x = PORT_ORIGIN[0] - 520; x <= PORT_ORIGIN[0] + 680; x += 128) for (let z = PORT_ORIGIN[1] - 760; z <= PORT_ORIGIN[1] + 520; z += 128) list.push([x, z]);
  await prefetchTiles(list);
  const terrain = new Terrain(scene, renderer), t0 = performance.now();
  const only = q.get('only')?.split(',') as PortQuarter[] | undefined;
  const port = buildPortAurelle(scene, { ...paintedMaterials(renderer.capabilities.getMaxAnisotropy()), glass: new T.MeshStandardMaterial({ color: '#8fb4c4' }) }, null, only);
  const built = Math.round(performance.now() - t0), ocean = new Ocean(scene, SUN_DIR), time = new WorldTime(), weather = new Weather();
  weather.forced = 'clear';
  time.skipTo(Number(q.get('hour') ?? 16.2));
  for (let i = 0; i < 130; i++) weather.update(1, 'cresha', time.hour); // the sky settles
  let yaw = 0, pitch = 0, drag = false, last = performance.now();
  const look = (u: number, v: number, y: number, tu: number, tv: number, ty: number) => {
    eye.set(PORT_ORIGIN[0] + u, y, PORT_ORIGIN[1] + v);
    yaw = Math.atan2(u - tu, v - tv); pitch = Math.atan2(ty - y, Math.hypot(u - tu, v - tv));
    terrain.warm(eye);
  };
  const view = (n: string) => { const [a, b, c, d, e, f, wide, hour] = PORT_VIEWS[n] ?? PORT_VIEWS[1]; time.skipTo(Number(q.get('hour') ?? hour ?? 16.2)); camera.fov = Number(q.get('fov') ?? wide ?? 45); camera.updateProjectionMatrix(); look(a, b, c, d, e, f); tag.textContent = `Port Aurelle · view ${n}`; };
  const frame = (dt: number) => {
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
    weather.update(dt, 'cresha', time.hour);
    ocean.setConditions(weather.p.wind, time.state.zenith, time.state.horizon, weather.p.cloud, time.state.night);
    terrain.update(eye, eye);
    r.applyTime(dt, time.state, weather.p);
    r.followShadow(eye);
    SEA.amp = dangerWaves(dangerAt(eye.x, eye.z));
    ocean.update(dt, eye);
    port.update(dt, time.state.night);
    // (in the game the countryside sees to the leaves' light)
    const g = greenery(); g.sun.copy(time.state.lightDir); g.night.value = time.state.night; g.rain.value = weather.p.wet;
    r.render(dt, null);
  };
  const keys = new Set<string>(), held = (k: string) => Number(keys.has('Key' + k));
  addEventListener('keydown', (e) => { keys.add(e.code); if (/^Digit[1-5]$/.test(e.code)) view(e.code.slice(-1)); });
  addEventListener('keyup', (e) => keys.delete(e.code));
  canvas.onpointerdown = (e) => { drag = true; canvas.setPointerCapture(e.pointerId); };
  canvas.onpointerup = () => (drag = false);
  canvas.onpointermove = (e) => { if (drag) { yaw -= e.movementX * 0.003; pitch = T.MathUtils.clamp(pitch - e.movementY * 0.003, -1.5, 1.5); } };
  view(q.get('view') ?? '1');
  Object.assign(window, { yard: { port, scene, camera, renderer, terrain, heightAt, built, look, view, frame, eye, time, weather, sky: r, info: () => ({ built, timings: port.timings, triangles: Math.round(port.city.triangles), meshes: port.city.root.children.length, calls: renderer.info.render.calls, drawn: renderer.info.render.triangles }) } });
  if (q.has('still')) return;
  const tick = (t: number) => {
    const dt = Math.min(0.08, (t - last) * 0.001), s = (keys.has('ShiftLeft') ? 90 : 22) * dt, f = held('W') - held('S'), g = held('D') - held('A');
    last = t;
    eye.x += s * (-Math.sin(yaw) * f + Math.cos(yaw) * g); eye.z -= s * (Math.cos(yaw) * f + Math.sin(yaw) * g); eye.y += s * (held('E') - held('Q'));
    frame(dt); requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
void yard();
