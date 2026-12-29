// The room yard: one room of Port Aurelle alone, for building and reviewing it
// without the world outside. Open /rooms.html.
//   ?room=Exchange   part of a name in ROOMS     ?hour=17.5
//   WASD/QE fly, drag to look, [ and ] change the room, - and = the hour
import * as T from 'three';
import { Renderer } from '../../render/renderer';
import { paintedMaterials } from '../../render/painted';
import { physics } from '../../physics/physics';
import { Q } from '../../core/settings';
import type { InteriorKind } from '../doors';
import { Interior } from '../interior';
import { PORT_ORIGIN } from '../portCity';
import { Weather } from '../weather';
import { WorldTime } from '../worldTime';
import { INTERIOR_AT } from './place';
import { setStage } from './light';
import { Home } from '../glen/homes/home';
import { Lodging } from '../glen/homes/light';
import type { Site } from '../glen/homes/sites';

/** Name, kind, and the house outside (width, depth). */
export const ROOMS: [string, InteriorKind, number, number][] = [
  ['The Salty Anchor', 'tavern', 15, 12], ['Merchants’ Exchange', 'hall', 16, 12], ['Academy Library', 'library', 16, 13], ['Aurelle Light - Signal Chamber', 'lighthouse', 10, 12],
  ['Old Customs Vaults', 'undercity', 22, 44], ['Adventurer’s Guild', 'guild', 24, 16], ['The Drowned Lantern', 'tavern', 14, 12], ['The Netmaker’s Arms', 'tavern', 11, 10], ['Netters’ Communal Kitchen', 'tavern', 15, 10],
  ['Aurelle Citadel - Chart Room', 'hall', 17, 14], ['Academy Mess & Assembly Hall', 'hall', 18, 13], ['Cadets’ Dormitory', 'home', 14, 12], ['Academy Armoury', 'shop', 14, 12], ['Customs House', 'hall', 14, 10],
  ['Renn Maritime Bonded Warehouse', 'hall', 22, 15], ['Fish Market', 'hall', 18, 10], ['Kingsgate Coach House', 'hall', 14, 10], ['White Mountain Expedition Office', 'hall', 12, 10], ['Aurelle Shipwrights', 'smithy', 14, 10], ['Forgewater Foundry', 'smithy', 16, 11],
  ['Sail Loft', 'shop', 12, 11], ['Exchange Apothecary', 'shop', 14, 13], ['Chart & Lantern', 'shop', 10, 9], ['Lune’s Rings & Charts', 'shop', 13, 14], ['The Oyster Vault', 'shop', 9, 8], ['The Bosun’s Locker', 'shop', 9, 8],
  ['Your Room at the Salty Anchor', 'home', 9, 10], ['Lighthouse Keeper’s House', 'hall', 9, 7], ['A Merchant’s House', 'home', 9, 8], ['Goldsmiths’ House', 'home', 10, 9], ['Harbour Notary', 'home', 10, 9], ['Wisteria Quay Lodgings', 'home', 8, 10], ['Captain’s Cabin', 'cabin', 9, 9],
];
async function yard() {
  const q = new URLSearchParams(location.search), tag = document.getElementById('tag')!;
  // Review pictures are drawn at full quality even on a software rasteriser.
  if (q.has('still')) Object.assign(Q, { post: !q.has('nopost'), pixelRatio: 1, shadowMapSize: 2048, shadows: true });
  const r = new Renderer(document.getElementById('game')!), { camera, scene, renderer } = r, eye = camera.position;
  if (q.has('still')) (r as unknown as { trackFrame(): void }).trackFrame = () => {};
  await physics.init();
  setStage(r);
  const mats = { ...paintedMaterials(4), glass: new T.MeshStandardMaterial() }, time = new WorldTime(), weather = new Weather();
  time.skipTo(12);
  r.applyTime(0.1, time.state, weather.p);
  // (what dungeon/realm.ts does to the sky, for a room)
  if (r.sky) r.sky.mesh.visible = false;
  scene.background = new T.Color(0x140e09);
  r.sun.intensity = 0;
  camera.near = 0.08; camera.far = 80;
  renderer.toneMappingExposure = 1;
  const u = r.post?.finalMat.uniforms;
  if (r.post) r.post.outdoors = false;
  if (u) { u.uExposure.value = 0.92; u.uHaze.value = 0.004; u.uClouds.value = 0; (u.uHazeColor.value as T.Color).setRGB(0.08, 0.06, 0.04); }
  let it: Interior | null = null, hour = Number(q.get('hour') ?? 17.5), n = 0, yaw = Math.PI, pitch = -0.1;
  const night = () => { const h = hour < 12 ? T.MathUtils.smoothstep(hour, 5, 6.6) : 1 - T.MathUtils.smoothstep(hour, 18.6, 20.4); return 1 - h; };
  const open = async (i: number) => {
    n = (i + ROOMS.length) % ROOMS.length;
    it?.dispose();
    const [name, kind, w, d] = ROOMS[n], t = performance.now();
    it = new Interior({ name, kind, pos: new T.Vector3(PORT_ORIGIN[0], 0, PORT_ORIGIN[1]), yaw: 0, spec: { w, d, floors: 1, roof: 'slate', seed: 7 + n } }, kind, scene, mats, () => {});
    it.setDaylight(1 - night(), hour);
    camera.fov = 60;
    eye.copy(it.spawn).setY(1.7); yaw = 0; pitch = -0.06;
    const built = performance.now() - t;
    await it.ready;
    tag.textContent = `${name} · ${hour.toFixed(1)} h`;
    return { name, kind, W: it.W, D: it.D, built: Math.round(built), ready: Math.round(performance.now() - t), stats: it.stats };
  };
  // A house of Elder Glen, as it stands in the open world: its sun and sky, no village round it.
  let home: Home | null = null, slot: Lodging | null = null;
  const house = async (site: Site, dayHour: number, open = 0) => {
    it?.dispose(); it = null;
    const t = performance.now();
    if (home?.site.id !== site.id) {
      if (home) { home.gone || home.dispose(); }
      home = new Home(site, (slot ??= new Lodging(r)), r, [], -1, { read() {}, rest() {}, sleep() {}, trade() {}, herbs() {}, guild: { wall() {}, map() {}, ladder() {}, quartermaster() {} } });
      scene.add(home.group);
    }
    time.skipTo(dayHour); hour = dayHour;
    r.applyTime(0.1, time.state, weather.p);
    if (r.post) { r.post.outdoors = true; }
    scene.background = new T.Color().copy(r.hemi.color).multiplyScalar(r.hemi.intensity);
    home.night = time.state.night;
    if (!home.ready) await home.build();
    while (!home.reveal());
    home.group.visible = true;
    home.enter(true);
    home.swing(site.door.leaves === 2 ? [open * 1.6, -open * 1.6] : [open * 1.6]);
    home.light!.update(4, true, open, time.state.night);
    await home.light!.solve();
    const near = home;
    indoors = (dt) => { r.applyTime(dt, time.state, weather.p); near.light!.update(dt, true, open, time.state.night); near.light!.lend(camera, near.at(0, 0, 0)); near.stir(dt); };
    return { ms: Math.round(performance.now() - t), ...home.stats, solved: home.light!.stats };
  };
  let indoors: ((dt: number) => void) | null = null;
  const into = (x: number, y: number, z: number, tx: number, ty: number, tz: number) => { eye.copy(home!.at(x, y, z)); camera.lookAt(home!.at(tx, ty, tz)); };
  const frame = (dt: number) => {
    if (indoors) { indoors(dt); r.followShadow(eye); r.render(dt, null); return; }
    it?.setDaylight(1 - night(), hour);
    it?.update(dt);
    r.followShadow(eye);
    r.render(dt, null);
  };
  const setHour = (h: number) => { hour = (h + 24) % 24; };
  const look = (x: number, y: number, z: number, tx: number, ty: number, tz: number) => { eye.set(x, y, z).add(INTERIOR_AT); camera.lookAt(new T.Vector3(tx, ty, tz).add(INTERIOR_AT)); };
  Object.assign(window, { yard: { r, lit: () => home?.light?.room, open, house, into, frame, setHour, look, scene, camera, renderer, rooms: ROOMS, get room() { return it; } } });
  if (q.has('still')) return;
  await open(Math.max(0, ROOMS.findIndex(([a]) => a.includes(q.get('room') ?? 'Salty Anchor'))));
  const keys = new Set<string>(), held = (k: string) => Number(keys.has('Key' + k)), canvas = renderer.domElement;
  let drag = false, last = performance.now();
  addEventListener('keydown', (e) => { keys.add(e.code); if (e.code === 'BracketLeft') void open(n - 1); if (e.code === 'BracketRight') void open(n + 1); if (e.code === 'Minus') setHour(hour - 0.5); if (e.code === 'Equal') setHour(hour + 0.5); });
  addEventListener('keyup', (e) => keys.delete(e.code));
  canvas.onpointerdown = (e) => { drag = true; canvas.setPointerCapture(e.pointerId); };
  canvas.onpointerup = () => (drag = false);
  canvas.onpointermove = (e) => { if (drag) { yaw -= e.movementX * 0.003; pitch = T.MathUtils.clamp(pitch - e.movementY * 0.003, -1.5, 1.5); } };
  const tick = (t: number) => {
    const dt = Math.min(0.08, (t - last) * 0.001), s = 3 * dt, f = held('W') - held('S'), g = held('D') - held('A');
    last = t;
    eye.x += s * (-Math.sin(yaw) * f + Math.cos(yaw) * g); eye.z -= s * (Math.cos(yaw) * f + Math.sin(yaw) * g); eye.y += s * (held('E') - held('Q'));
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
    frame(dt); requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
void yard();
