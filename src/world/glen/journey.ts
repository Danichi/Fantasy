import { Gravewood } from '../gravewood';
import { buildGlenLandmarks } from '../glenLandmarks';
import { OrcCamps, QUIET } from './orcCamps';
import { OrcRaids } from './orcRaids';
import { Precipitation } from '../precipitation';
import { STYLE } from '../../render/stylize';
import { roadZ } from './country';
import { forest,expanded,woodPath } from './woodlot';
import { cameraWaterLevel } from '../waterLevel';
import { lanternLight } from './lanternLight';
// A free camera over the live overworld. No save reads, writes, combat or quest triggers.
import * as T from 'three';
import { Renderer, SUN_DIR } from '../../render/renderer';
import { initCompressedGltf } from '../../core/gltf';
import { physics } from '../../physics/physics';
import { FX } from '../../fx/particles';
import { loadWorldMap } from '../worldMap';
import { Terrain, initTerrainData, heightAt } from '../terrain';
import { buildWorld } from '../props';
import { WorldTime } from '../worldTime';
import { Weather } from '../weather';
import { buildKingsRoad } from '../kingsRoad';
import { buildPortAurelle } from '../portAurelle';
import { DrownedCoast } from '../coast/build';
import { PORT_ORIGIN } from '../portCity';
import { River } from '../water';
import { Ocean } from '../sea/ocean';
import { Landscape } from '../landscape/landscape';
import { walkHeightAt } from '../landscape/surfaces';
import { prefetchTiles, buildTiles } from '../tilePool';

const stops: [string, number, number, number, number, number, number][] = [
  ['The King’s Road', 292, 76, 1.57, 314, 14.48, 66],
  ['Elder Glen', 57, 287, 115, 62, 13, -40],
  ['Northspring Falls', 234, -397, 17, 265, 32, -454],
  ['The wind meadow', 459, 129, 2.4, 524, 9, 104],
  ['Millbrook', 588, 102, 1.88, 608, 13.3, 82],
  ['Lantern Narrows', 760, 147, 4.8, 792, 11.7, 107],
  ['The customs house', 733, 116, 2.05, 761, 16.2, 107],
  ['Wayfarer’s Rest', 1369, 109, 1.89, 1387, 11.6, 93],
  ['Millbrook crossing', 1530, 123, 2.5, 1580, 13, 125],
  ['Hollow Ridge', 1754, 5, 4, 1835, 42, 14],
  ['Gull Ridge', 2183, 163, 3.5, 2240, 49, 111],
  ['The coast road', 2415, 148, 15, 2470, 14, 20],
  [forest==='birch'?'Silver Wood':expanded?'Deepwood':'Hazelwood', expanded?woodPath(-32):247, expanded?-32:29, 1.71, expanded?247:249, expanded?10.8:8.6, expanded?-48:12],
  // The Glen's own country. Heights here are metres above the ground looked at.
  ['Under the Scar', -150, -206, 12, -290, 12, -378],
  ['Hanger Camp', -372, -246, 3, -362, 1.5, -276],
  ['The Toll Stakes', -526, -260, 2.6, -566, 1, -275],
  ['Warden Wood Den', -121, -345, 2.2, -135, 1, -354],
  ['Crow Perch', -514, -286, 8, -538, 2, -302],
  ['Behind the Scar', -588, -298, 9, -640, 10, -430],
  ['The Kings’ Hollow', -640, -376, 2.4, -640, 12, -430],
  ['The Old Crypt', -636, -397, 2.1, -640, 9, -432],
  ['Blackpine Warcamp', -318, -536, 9, -346, 1, -560],
  ['Downs Camp', -474, -118, 8, -500, 1, -138],
  ['The North Field', 1, -140, 2.6, -26, 1, -180],
  ['Coombe Warcamp', -186, -345, 9, -212, 1, -372],
  ['Gap Watch', -40, -492, 7, -66, 3, -512],
  ['The Old Quarry', -166, -247, 9, -226, 1, -306],
  ['The Sunwheel Stones', -284, -330, 2.8, -300, 3, -350],
  ['Scar Hanger', -372, -248, 1.8, -398, 6, -268],
  ['Grey Beck', -421, 34, 3, -396, 1, 70],
  ['The Crown Road', -430, 90, 7, -590, 12, 92],
  ['The Beck Meadow', -276, 226, 3, -372, 1, 312],
  ['The Gravewood Trail', 522, -304, 3, 560, 4, -430],
  ['The Deadwood', 636, -560, 1.8, 668, 5, -584],
  ['The Walled Graveyard', 702, -594, 7, 700, 1, -558],
  ['Black Lyn', 576, -578, 2.2, 600, 1, -596],
  ['Barrow Hill and the Meadow Lane', -4, 214, 9, -30, 4, 330],
  // On from Gull Ridge: the coast road north, and the city at the end of it.
  ['The coast road north', 2452, -150, 9, 2470, 2, -330],
  // The Drowned Coast (docs/design/drowned-coast.md). The far point is again metres above the ground there.
  ['Old Aurelle', 2612, 176, 9, 2668, 1, 228],
  ['The Ledge', 2447, -180, 3, 2447, 4, -235],
  ['Wreckers’ Head', 2262, -262, 5, 2238, 7, -266],
  ['Saltreach', 2768, -704, 5, 2790, 0, -640],
  ['The Wrong Wood', 2284, -940, 2.4, 2284, 3, -1000],
  ['The Hulks', 3170, -800, 8, 3110, 2, -845],
  ['The bay below the hills', 3110, -1024, 12, 3240, 3, -1104],
  ['The White Stag', 3330, -1040, 30, 3345, 10, -1330],
  ['The Lavender Mile', 3480, -1066, 6, 3420, 1, -1110],
  ['The brow above Port Aurelle', PORT_ORIGIN[0] + 4, PORT_ORIGIN[1] + 246, 5, PORT_ORIGIN[0] + 10, 6, PORT_ORIGIN[1] - 10],
  ['The Grand Exchange', PORT_ORIGIN[0] - 48, PORT_ORIGIN[1] + 8, 1.7, PORT_ORIGIN[0] + 40, 4, PORT_ORIGIN[1] - 4],
];
const HOME = stops.findIndex((s) => s[0] === 'Under the Scar');
const COAST = stops.findIndex((s) => s[0] === 'The coast road north');
export async function journey() {
  const params = new URLSearchParams(location.search),
    clean = params.has('clean');
  const ui = document.createElement('div');
  ui.innerHTML = `<style>
 #route {position:fixed;inset:0;pointer-events:none;display:flex;align-items:center;justify-content:center;z-index:9999;color:#fff8da;font-family:Georgia,serif;text-align:center}
 #route header{padding:28px 40px;background:#15261fea;border:1px solid #baa367;border-radius:4px;box-shadow:0 18px 55px #0005}
 #route small{font:11px Georgia;letter-spacing:2px;color:#edcc83}
 #route nav{pointer-events:auto;background:linear-gradient(95deg,#171e18eb,#272a1aea,#141d1aeb);border:1px solid #e9c3749c;display:flex;align-items:center;justify-content:center;position:absolute;bottom:24px;padding:10px 6px;border-radius:6px;box-shadow:0 6px 32px #0005;max-width:96vw}
 #route nav div{min-width:min(290px,62vw);font:21px Georgia;line-height:1.3}
 #route button{background:none;font:26px Georgia;color:#ffe5ac;border:none;padding:4px 16px;cursor:pointer}
 #route button:hover{color:white}
 #route aside{position:absolute;top:16px;background:#142116ce;color:#fff3cf;font:13px Georgia;padding:9px 16px;border-radius:4px}
 </style><div id="route"><header><small>THE KING’S ROAD</small><p>Opening Elder Glen…</p></header></div>`;
  document.body.append(ui);
  const r = new Renderer(document.getElementById('game')!);
  const { camera, scene, renderer } = r,
    canvas = renderer.domElement;
  camera.fov = 52;
  camera.updateProjectionMatrix();
  initCompressedGltf(renderer);
  await Promise.all([physics.init(), loadWorldMap(), r.useValleySky()]);
  initTerrainData();
  const tiles = prefetchTiles(buildTiles());
  const terrain = new Terrain(scene, renderer),
    fx = new FX(scene, heightAt);
  const world = await buildWorld(scene, renderer, fx);
  await tiles;
  const landmarks = buildGlenLandmarks(scene, world.mats, () => {}, () => 0);
  const camps = new OrcCamps(scene, world.mats, fx);
  new OrcRaids(scene, world.mats, fx, { ...QUIET, hour: () => 12, gold() {}, strength: () => 0 });
  const gravewood = new Gravewood(scene, world.mats, fx, { flags: {}, save() {}, card() {}, toast() {}, bossBar() {} });
  await gravewood.ready;
  ui.querySelector('p')!.textContent = 'Following the road to Port Aurelle…';
  const kings = buildKingsRoad(scene, world.mats, fx);

  const port = buildPortAurelle(scene, world.mats, fx);
  const coast = new DrownedCoast(scene, port, world.mats, fx);
  new River(scene, world.valley.waterMaterial);
  const ocean = new Ocean(scene, SUN_DIR);
  world.valley.connect(kings.clearings);
  const landscape = new Landscape({ scene, flags: {}, toast: () => {}, save: () => {} });
  const time = new WorldTime(),
    weather = new Weather();
  const hour=Number(params.get('hour')??16.1);
  time.skipTo(hour>=0 && hour<24?hour:16.1);
  const precip=new Precipitation(scene,r.post?.indirect);
  const skies=['clear','cloudy','fog','rain','storm','snow'] as const;
  weather.forced=weather.forced??'clear';
  weather.onLightning=strength=>r.lightning(strength);
  function forecast(){
    const hour=Math.round(time.hour*60);
    const clock=String(Math.floor(hour/60)).padStart(2,'0')+':'+String(hour%60).padStart(2,'0');
    const label = route.querySelector('small')!;
    label.textContent = (index >= COAST ? 'COAST ROAD　' : index >= HOME ? 'ELDER GLEN　' : 'KING’S ROAD　') + String(index + 1).padStart(2, '0') + ' / ' + stops.length + '  •  ' + clock + '  •  ' + weather.forced;
  }
  // Optional settled conditions for visual review, without touching saves.
  if(params.has('settled'))for(let i=0;i<125;i++)weather.update(1,'cresha',time.hour);
  if (params.has('wet')) weather.p.wet = 1;
  if (params.has('thaw')) weather.p.pack = .94;
  if (params.has('puddles')) weather.p.wet = weather.p.pools = 1;
  let index = 0,
    ground = false,
    yaw = 0,
    pitch = 0,
    drag = false,
    ready = false;
  let previous = performance.now();
  const keys = new Set<string>(),
    eye = camera.position;
  const route = ui.querySelector('#route')!;
  route.innerHTML = `<nav><button aria-label="Previous stop">‹</button><div><small></small><br><span></span></div><button aria-label="Next stop">›</button></nav>
 <aside>Drag to look　·　WASD to move　·　Q / E altitude　·　Shift to sprint　·　F to walk　·　H hide</aside>`;
  ui.hidden = clean;
  const help = route.querySelector('aside')!;
  const slide = scene.getObjectByName('Elder Glen to Port Aurelle')?.userData.woodWalk;
  const defaultHelp = '5 ruts　·　6 bank　·　7 verge　·　R wet　·　T time　·　C weather　·　Y sky　·　F walk / fly　·　WASD move　·　Drag to look';
  function updateHelp() {
    help.textContent = index === 12 ? '1 path　·　2 glade　·　3 overlook　·　4 floor　·　Drag to look　·　WASD move　·　F walk / fly　·　T time　·　C weather　·　Y sky　·　R wet　·　H hide' : index === 5
      ? 'J rocks　·　M lake　·　K cliffs　·　L gorge　·　R wet stone　·　B bridge　·　V shallows　·　U dive　·　G light ' + (lanternLight.value ? 'on' : 'off') + '　·　T time　·　C weather　·　Y sky　·　WASD move　·　H hide'
      : defaultHelp;
  }
  function visit(k: number) {
    index = (k + stops.length) % stops.length;
    const [name, x, z, dy, tx, ty, tz] = stops[index];
    forecast();
    route.querySelector('span')!.textContent = name;
    updateHelp();
    ground = index === 12;
    eye.set(x, walkHeightAt(x, z) + dy, z);
    yaw = Math.atan2(x - tx, z - tz);
    pitch = Math.atan2((index >= HOME ? walkHeightAt(tx, tz) : 0) + ty - eye.y, Math.hypot(x - tx, z - tz));
    terrain.warm(eye);
    // Show all local stream sections on the first frame after jumping to a stop.
    let previousCount;
    do {
      previousCount = landscape.stats.chunks;
      landscape.warm(eye);
    } while (landscape.stats.chunks !== previousCount);
    ready = true;
  }
  function skyView() {
    visit(3);
    eye.y = walkHeightAt(eye.x, eye.z) + 32;
    yaw = 1.66;
    pitch = 0.115;
    route.querySelector('span')!.textContent = 'Above the wind meadow';
  }
  function terrainView(n: number) {
    visit(n === 6 ? 5 : 0);
    const x = n === 6 ? 989 : n === 7 ? 473 : 327;
    const z = n === 6 ? 365 : roadZ(x) + (n === 7 ? 5.55 : 1.4);
    eye.set(x, walkHeightAt(x, z) + 1.59, z);
    ground = true;
    pitch = n === 5 ? -0.57 : n === 6 ? -0.24 : -0.37;
    yaw = n === 6 ? 1.29 : Math.atan2(-1, roadZ(x) - roadZ(x + 1)) + (n === 7 ? 0.28 : 0);
    route.querySelector('span')!.textContent =
      n === 6 ? 'Lantern Mere' : n === 7 ? 'The meadow verge' : 'The carriageway';
    help.textContent = defaultHelp;
    terrain.warm(eye);
    landscape.warm(eye);
  }
  route.querySelectorAll('button').forEach((el, i) => (el.onclick = () => visit(index + 2 * i - 1)));
  canvas.onpointerdown = (e) => {
    drag = true;
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointerup = canvas.onpointercancel = () => (drag = false);
  canvas.onpointermove = (e) => {
    if (drag) {
      yaw -= T.MathUtils.clamp(e.movementX, -100, 100) * 0.003;
      pitch = T.MathUtils.clamp(pitch - e.movementY * 0.003, -1.5, 1.5);
    }
  };
  window.addEventListener('keydown', (e) => {
    keys.add(e.code);
    if (e.repeat) return;
    if (['Digit1', 'Digit2', 'Digit3', 'Digit4'].includes(e.code)) {
      visit(12);
      if (e.code === 'Digit2') {
        eye.set(242, 10, -4);
        yaw = 1.05;
        pitch = .24;
      }
      if (e.code === 'Digit3') {
        ground = false;
        eye.set(288, expanded?84:46, 72);
        yaw = .51;
        pitch = expanded?-.58:-.36;
      }
      if (e.code === 'Digit4') {
        eye.set(woodPath(-32),12,-32);
        yaw = 1.24;
        pitch = -.49;
      }
      terrain.warm(eye);
    }
    if (['Digit5','Digit6','Digit7'].includes(e.code)) terrainView(Number(e.code.slice(-1)));
    if (e.code === 'KeyK' || e.code === 'KeyL') {
      visit(5);
      const high = e.code === 'KeyL';
      eye.set(820, high ? 55 : 3.1, high ? 72 : 66);
      yaw = high ? -0.24 : -0.91;
      pitch = high ? -0.39 : 0.26;
      terrain.warm(eye);
    }
    if (e.code === 'KeyJ') {
      visit(5);
      eye.set(823, 2.7, 153);
      yaw = -.47;
      pitch = -.27;
      terrain.warm(eye);
    }
    if (e.code === 'KeyM') {
      visit(5);
      eye.set(905, 6, 295);
      yaw = -2.58;
      pitch = -.38;
      terrain.warm(eye);
      landscape.warm(eye);
    }
    if (e.code === 'KeyR') {
      weather.p.wet = weather.p.wet > 0.5 ? 0 : 1;
    }
    if (e.code === 'KeyB') {
      visit(5);
      eye.set(815, 2.65, 124);
      yaw = Math.atan2(-5, 12);
      pitch = .25;
    }
    if (e.code === 'KeyU' || e.code === 'KeyV') {
      visit(5);
      const dive=e.code==='KeyU';
      eye.set(821,dive ? -.26 : 3.85,135);
      yaw = -.45;
      pitch = dive ? .09 : -.61;
    }
    if (e.code === 'KeyG') {
      lanternLight.value = 1 - lanternLight.value;
      updateHelp();
    }
    if (e.code === 'KeyH') ui.hidden = !ui.hidden;
    if (e.code === 'ArrowRight') visit(index + 1);
    if (e.code === 'ArrowLeft') visit(index - 1);
    if (e.code === 'KeyY') skyView();
    if (e.code === 'KeyF') ground = !ground;
    if(e.code==='KeyT'){
      time.skipTo([6.2,9,13,16.1,19.6,22].find(h=>h>time.hour+.01)??6.2);
      forecast();
    }
    if(e.code==='KeyC'){
      const i=skies.findIndex(kind=>kind===weather.forced);
      weather.forced=skies[(i+1)%skies.length];
      forecast();
    }
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());
  const held = (k: string) => Number(keys.has('Key' + k));
  function frame(dt: number) {
    const speed = (keys.has('ShiftLeft') ? (ground ? 10 : 96) : ground ? 4.5 : 18) * dt;
    const f = held('W') - held('S'),
      s = held('D') - held('A');
    eye.x += speed * (-sin(yaw) * f + cos(yaw) * s);
    eye.z -= speed * (cos(yaw) * f + sin(yaw) * s);
    if (ground) slide?.(eye);
    eye.y += speed * (held('E') - held('Q'));
    eye.x = T.MathUtils.clamp(eye.x, -850, 4900);
    eye.z = T.MathUtils.clamp(eye.z, -2100, 600);
    // Free flight can pass below bridges. Only walking snaps to the deck.
    const level=cameraWaterLevel(eye.x,eye.z);
    const floor = ground ? walkHeightAt(eye.x,eye.z)+1.71 : heightAt(eye.x,eye.z)+(level===null ? 1.71 : .25);
    eye.y = ground ? floor : T.MathUtils.clamp(eye.y, floor, 490);
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
    weather.update(dt,'cresha',time.hour);
    precip.update(dt,eye,weather.p);
    ocean.setConditions(weather.p.wind,time.state.zenith,time.state.horizon,weather.p.cloud,time.state.night);
    STYLE.wet.value=weather.p.wet;
    terrain.setWet(weather.p.wet);
    terrain.update(eye, eye);
    landscape.update(dt, eye, true);
    r.applyTime(dt, time.state, weather.p);
    world.valley.update(dt, eye, time.state.night, weather.p.rain, SUN_DIR, weather.p.wind, weather.p.wet);
    world.update(dt);
    world.crypt.update(dt);
    landmarks.update(dt, time.state.night, time.hour);
    camps.survey(dt, eye, time.state.night);
    gravewood.survey(dt, camera);
    gravewood.atmosphere(r, eye);
    r.followShadow(eye);
    ocean.update(dt, eye);
    kings.update(dt, time.state.night);
    port.update(dt, time.state.night);
    coast.update(dt, time.state.night, eye, eye);
    coast.atmosphere(r, eye);
    r.render(dt,level);
  }
  const { sin, cos } = Math;
  const detail = Number(params.get('detail'));
  if (params.has('skyview')) skyView();
  else if ([5,6,7].includes(detail)) terrainView(detail);
  else visit(Math.max(0, Math.floor(Number(params.get('stop')) || 1) - 1));
  const planter = world.valley.group.userData.planters?.[0];
  if (params.has('planter') && planter) {
    eye.copy(planter).multiplyScalar(.62);
    eye.y = walkHeightAt(eye.x,eye.z)+1.71;
    yaw = Math.atan2(eye.x-planter.x,eye.z-planter.z);
    pitch = Math.atan2(planter.y-eye.y,Math.hypot(eye.x-planter.x,eye.z-planter.z));
    terrain.warm(eye);
  }
  function tick(t: number) {
    const dt = Math.min(0.08, (t - previous) * 0.001);
    previous = t;
    if (ready) frame(dt);
    requestAnimationFrame(tick);
  }
  if (params.has('debug')) {
    Object.assign(window, {
      survey: {
        visit,
        frame,
        world,
        scene,
        renderer,
        camera,
        terrain,
        physics,
        heightAt,
        walkHeightAt,
        // Any viewpoint, for terrain reviews: metres, height above ground, target.
        shoot: (x: number, z: number, dy: number, tx: number, tz: number, ty: number, frames = 3) => {
          eye.set(x, walkHeightAt(x, z) + dy, z);
          ground = false;
          yaw = Math.atan2(x - tx, z - tz);
          pitch = Math.atan2(walkHeightAt(tx, tz) + ty - eye.y, Math.hypot(x - tx, z - tz));
          terrain.warm(eye);
          landscape.warm(eye);
          for (let i = 0; i < frames; i++) frame(0.016);
          return canvas.toDataURL('image/jpeg', 0.9);
        },
        render: (i: number) => {
          visit(i);
          frame(0.016);
          return canvas.toDataURL('image/jpeg', 0.94);
        },
      },
    });
  }
  if (!params.has('still') || !params.has('debug')) requestAnimationFrame(tick);
}
