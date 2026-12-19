import { borders, plants, hedges } from './garden';
import * as T from 'three';
import { Renderer, SUN_DIR } from '../../render/renderer';
import { Weather } from '../weather';
import { WorldTime } from '../worldTime';
import { Precipitation } from '../precipitation';
import { treeModel, wildMaterial } from '../glen/specimen';
import { Kit, Library, V, pi, oak, dark } from './kit';
import { detail, district, eaves, flowers } from './detail';
import { shell } from './shell';
import { barrel, furnish, type Service } from './rooms';
import { Plot, Walker, type Action } from './walk';

export function sites() {
  return [
    new Plot('cottage', -11, 7, pi / 2, 4.3, 4.4),
    new Plot('merchant', -10.25, -6, pi / 2, 4.53, 4.72),
    new Plot('forge', 10.32, 6.5, -pi / 2, 4.35, 4.26),
    new Plot('inn', 10.64, -6.89, -pi / 2, 5.52, 4.91),
    new Plot('street', 0, 0, 0, 32, 38),
  ];
}
function outdoors(k: Kit) {
  plants(k);
  const p = k.plot;
  k.box('grass', 0xd4cb93, 0, -0.145, 0, 122, 0.2, 122);
  k.box('road', 0xead2aa, 0, -0.079, 0, 11.66, 0.146, 85);
  for (const s of [-1, 1]) {
    k.box('road', 0xd3bb95, 10.8 * s, -0.084, -1, 10.7, 0.144, 27);
    for (let i = -35; i < 33; i++) {
      const z = i * 0.84;
      k.put('round', 'granite', 0xffe5be, s * 4.28, -0.036 + k.rng() * 0.01, z, 0.38, 0.137, 0.825);
      if (i % 7 === 0 && Math.abs(z) < 18 && Math.abs(z) > 9) flowers(k, 5.18 * s, -0.03, z, 0xc85847);
    }
    for (let j = 0; j < 4; j++) {
      const z = j % 2 ? 15 : -16,
        x = s * (6 + Math.floor(j / 2) * 8);
      k.box('wood', oak, x, 0.51, z, 0.17, 1.06, 0.17);
      for (const y of [0.34, 0.79]) k.box('wood', oak, x + 4 * s, y, z, 8, 0.114, 0.08);
      p.block(x + 4 * s, z, 8, 0.17);
    }
  }
  for (let j = 0; j < 52; j++) {
    const a = j * 2.4,
      r = 53 + k.rng() * 25;
    k.put('ball', 'grass', 0xc8cfab, r * Math.cos(a), -4, r * Math.sin(a), 37, 16 + 25 * k.rng(), 42);
  }
  for (let i = 0; i < 2300; i++) {
    const x = k.rng() * 58 - 29,
      z = k.rng() * 61 - 34;
    if (Math.abs(x) < 6 || (Math.abs(z) < 14 && Math.abs(x) < 20)) continue;
    for (let j = 0; j < 9; j++)
      k.put(
        'lance',
        'leaf',
        i % 2 ? 0x658332 : 0x74963d,
        x,
        -0.046,
        z,
        0.029,
        0.15 + k.rng() * 0.29,
        0.19,
        k.rng(),
        i + j * 2.4,
      );
  }
  for (let i = 0; i < 32; i++) {
    const a = (i * pi) / 16;
    k.put('round', 'stone', 0xc1ad87, 2.87 * Math.sin(a), 0.25, -21 + 2.87 * Math.cos(a), 0.555, 0.59, 0.49, 0, a);
  }
  p.block(0, -21, 5.83, 5.83);
  // Cart beside the workshop
  const X = 3.12,
    Z = 0.41;
  k.box('floor', oak, X, 0.74, Z, 1.41, 0.16, 2.26);
  for (const s of [-1, 1]) {
    for (let j = 0; j < 3; j++) k.box('wood', oak, X + s * 0.67, 0.91 + j * 0.171, Z, 0.09, 0.145, 2.25);
    k.box('wood', dark, X + s * 0.56, 0.58, Z + 1.4, 0.108, 0.14, 3.92, 0.19);
    const x = X + s * 0.84;
    k.put('ring', 'metal', 0x584f45, x, 0.59, Z, 1.26, 1.26, 1.6, 0, pi / 2);
    for (let i = 0; i < 7; i++) k.box('wood', oak, x, 0.59, Z, 0.071, 1.12, 0.048, (i * pi) / 7);
    k.put('rod', 'wood', dark, x, 0.59, Z, 0.21, 0.28, 0.21, 0, 0, pi / 2);
  }
  p.block(X, Z, 1.8, 2.26);
  for (const s of [-1, 1]) p.block(X + s * 0.56, Z + 2.03, 0.108, 2.09);
  barrel(k, X, Z - 0.5, 0.82);
  barrel(k, 4.54, -2);
  for (let i = 0; i < 3; i++)
    k.put('ball', 'wall', 0xc69d6c, X - 0.32 + 0.3 * i, 1.09, Z + 0.51, 0.54, 0.64, 0.86, 0, 0.2, i * 0.18);
}
function foliage(scene: T.Scene, street: Plot) {
  const material = wildMaterial(SUN_DIR, { value: 0 }, { value: 0 });
  for (const kind of [0, 7, 17] as const) {
    const count = kind === 0 ? 17 : kind === 7 ? 45 : 14;
    const trees = new T.InstancedMesh(treeModel(kind, kind === 0 ? 1 : 0), material, count);
    for (let i = 0; i < count; i++) {
      const a = i * 2.4,
        r = kind === 7 ? 45 + 6 * Math.sin(i * 8) : kind === 0 ? 32 : 24;
      let x = Math.sin(a) * r,
        z = Math.cos(a) * r;
      if (!kind && !i) {
        x = 0;
        z = -21;
      }
      const h = (kind === 17 ? 6 : kind === 7 ? 19 : 14) * (1 + 0.23 * Math.sin(i * 6.7));
      trees.setMatrixAt(
        i,
        new T.Matrix4()
          .makeRotationY(i)
          .scale(new V(h, h, h))
          .setPosition(x, -0.07, z),
      );
      trees.setColorAt(i, new T.Color([0x799436, 0x627f32, 0x435f2c][i % 3]));
      street.block(x, z, h * 0.072, h * 0.072);
    }
    trees.castShadow = trees.receiveShadow = true;
    scene.add(trees);
  }
  return material.uniforms;
}
export function inventory(time: WorldTime) {
  const bag = { gold: 10, lavender: 0, draughts: 0, blank: 0, blade: 0, order: false, key: false };
  function use(id: Service) {
    switch (id) {
      case 'garden':
        bag.lavender++;
        return 'Lavender gathered · Take it to the still';
      case 'alchemy':
        if (!bag.lavender) return 'Gather lavender in the rear garden';
        bag.lavender--;
        bag.draughts++;
        return 'Healing draught bottled';
      case 'trade':
        if (bag.gold < 3) return 'You need 3 crowns';
        bag.gold -= 3;
        bag.blank++;
        return 'Blade blank acquired · Visit the forge';
      case 'forge':
        if (!bag.blank) return 'Buy a blade blank from the merchant';
        bag.blank--;
        bag.blade++;
        return 'Blade tempered · Take it to the inn';
      case 'board':
        if (bag.order && bag.blade) {
          bag.blade--;
          bag.gold += 8;
          bag.order = false;
          return 'Commission fulfilled · 8 crowns earned';
        }
        bag.order = true;
        return 'The watch needs a tempered blade · Reward 8 crowns';
      case 'room':
        if (bag.key) return 'You already have a room';
        if (bag.gold < 2) return 'You need 2 crowns';
        bag.gold -= 2;
        bag.key = true;
        return 'Room key received · Beds upstairs';
      case 'rest':
        if (!bag.key) return 'Rent a room at the counter below';
        bag.key = false;
        time.skipTo(7);
        return 'Rested until morning';
      case 'chest':
        return 'Locked · The merchant keeps the key';
    }
  }
  return { bag, use };
}
export async function lane() {
  const params = new URLSearchParams(location.search),
    r = new Renderer(document.getElementById('game')!);
  const { camera, scene } = r,
    play = params.has('player'),
    eye = play ? new V() : camera.position,
    canvas = r.renderer.domElement;
  const hud = document.createElement('section');
  hud.innerHTML = `<style>
 #lane{position:fixed;inset:0;pointer-events:none;z-index:10002;color:#fff3d6;font:16px Georgia;text-align:center;text-shadow:0 1px 4px #130c06}
 #lane header,#lane footer,#lane aside,#lane article{position:absolute;left:50%;transform:translateX(-50%);background:#161a15df;border:1px solid #caa96298;border-radius:4px;padding:9px 20px;max-width:95vw;width:max-content;box-sizing:border-box}
 #lane header{top:19px;font-size:20px}#lane small{display:block;letter-spacing:3px;color:#ebc17d;font-size:10px;margin-bottom:5px}
 #lane footer{bottom:16px;font-size:13px}#lane aside{bottom:18%;color:#ffdf9c}#lane article{top:18%;line-height:1.8}
 #lane b{position:absolute;top:50%;left:50%;width:4px;height:4px;border-radius:50%;background:#fff9;box-shadow:0 0 3px #000}
 </style><div id="lane"><header>Opening Sunwheel Lane…</header><aside hidden></aside><article hidden></article><b></b><footer>Drag to look　·　WASD move　·　Shift run　·　E interact　·　I pack　·　T time　·　C weather　·　H hide</footer></div>`;
  document.body.append(hud);
  const title = hud.querySelector('header')!,
    prompt = hud.querySelector('aside')!,
    pack = hud.querySelector('article')!;
  const time = new WorldTime(),
    weather = new Weather(),
    { bag, use } = inventory(time);
  if (!params.has('hour')) time.skipTo(15.7);
  weather.forced = weather.forced ?? 'clear';
  if (params.has('showers')) {
    weather.p.wet = 0.89;
    weather.p.pools = 0.52;
  }
  const sky = r.useValleySky(),
    greenery = borders(scene).catch((e) => console.warn('Border planting unavailable', e));
  const lib = new Library(),
    plots = sites(),
    street = plots[4],
    walker = new Walker(plots, eye);
  const hero = play ? new (await import('./traveller')).Traveller(walker, bag) : undefined;
  const ready = hero?.load(scene);
  if (hero)
    hud.querySelector('footer')!.textContent =
      'Drag to orbit　·　Wheel zoom　·　WASD move　·　X walk　·　Shift sprint　·　Space jump　·　V view　·　E use　·　I pack　·　H hide';
  if (hero) {
    Object.assign(pack.style, {
      left: 'auto',
      right: '2vw',
      transform: 'none',
      background: '#171b17f5',
      padding: '22px',
      textAlign: 'left',
      fontSize: '15px',
    });
  }
  const updates: ((t: number, wind: number) => void)[] = [];
  for (const p of plots) {
    const k = new Kit(lib, p);
    if (p === street) {
      outdoors(k);
      hedges(k);
      district(k);
    } else {
      shell(k);
      furnish(k, use, updates);
      detail(k);
      eaves(k, updates, () => weather.p.rain);
    }
    k.flush();
    scene.add(p.root);
  }
  const leaves = foliage(scene, street),
    precip = new Precipitation(scene, r.post?.indirect);
  await Promise.all([sky, greenery, ready]);
  camera.fov = 67;
  camera.updateProjectionMatrix();
  eye.set(-0.5, 1.64, 15.7);
  let yaw = 0,
    pitch = 0.108,
    t = 0,
    notice = '',
    until = 0,
    active: Action | undefined;
  if (params.has('garden')) {
    eye.set(-1.9, 1.64, 4.9);
    yaw = 2.28;
    pitch = -0.14;
  }
  if (hero) {
    eye.set(-0.7, 1.64, 11.6);
    yaw = 0.41;
    pitch = -0.147;
    if (params.has('portrait')) {
      yaw = 3.48;
      pitch = -0.035;
      hero.zoom(-10000);
    }
    canvas.onwheel = (e) => {
      e.preventDefault();
      hero.zoom(e.deltaY);
    };
  }
  const keys = new Set<string>();
  let drag = false;
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    drag = true;
  };
  canvas.onlostpointercapture = () => (drag = false);
  canvas.onpointermove = (e) => {
    if (drag) {
      yaw -= e.movementX * 0.003;
      pitch = T.MathUtils.clamp(pitch - e.movementY * 0.003, -1.47, 1.47);
    }
  };
  window.addEventListener('blur', () => {
    keys.clear();
    drag = false;
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('keydown', (e) => {
    keys.add(e.code);
    if (e.repeat) return;
    if (hero) {
      if (e.code === 'KeyV') hero.first = !hero.first;
      if (e.code === 'Space') hero.jump();
      if (!pack.hidden && /^Digit[123]$/.test(e.code)) hero.toggle(Number(e.code.slice(-1)) - 1);
    }
    if (e.code === 'KeyH') hud.hidden = !hud.hidden;
    if (e.code === 'KeyI') pack.hidden = !pack.hidden;
    if (e.code === 'KeyT') time.skipTo([7, 12, 15.7, 18.8, 21].find((h) => h > time.hour + 0.1) ?? 7);
    if (e.code === 'KeyC')
      weather.forced = weather.forced === 'clear' ? 'rain' : weather.forced === 'rain' ? 'fog' : 'clear';
    if (e.code === 'KeyE' && active) {
      hero?.interact(active.at);
      notice = active.use(eye);
      hero?.save();
      until = t + 3;
    }
  });
  const names = ['Herbalist’s Cottage', 'Merchant’s Townhouse', 'Blacksmith', 'The Golden Stag', 'Sunwheel Lane'];
  const forward = new V(),
    toward = new V();
  function frame(dt: number) {
    t += dt;
    const f = Number(keys.has('KeyW')) - Number(keys.has('KeyS')),
      s = Number(keys.has('KeyD')) - Number(keys.has('KeyA'));
    const step = (dt * (keys.has('ShiftLeft') ? 6 : 3.5)) / Math.max(1, Math.hypot(f, s));
    if (hero) hero.move(dt, yaw, f, s, keys, weather.p.wind, weather.p.wet);
    else
      walker.move((s * Math.cos(yaw) - f * Math.sin(yaw)) * step, (-f * Math.cos(yaw) - s * Math.sin(yaw)) * step);
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
    camera.getWorldDirection(forward);
    active = undefined;
    let best = Infinity,
      place = 4;
    plots.forEach((p, i) => {
      const [x, z] = p.local(eye.x, eye.z);
      if (i !== 4 && Math.abs(x) < p.w && Math.abs(z) < p.d) place = i;
      p.animate(dt, eye);
      for (const a of p.actions) {
        toward.subVectors(a.at, eye);
        const d = toward.length(),
          dot = toward.normalize().dot(forward),
          score = d - 1.2 * dot;
        if (d < 2.46 && dot > 0.21 && score < best && p.reachable(eye, a)) {
          active = a;
          best = score;
        }
      }
    });
    hero?.camera(camera, forward, dt);
    const label = names[place];
    if (title.dataset.label !== label) {
      title.dataset.label = label;
      title.innerHTML = '<small>ELDER GLEN</small>' + label;
    }
    prompt.textContent = t < until && notice ? notice : active ? 'E　' + (active as Action).title() : '';
    prompt.hidden = !prompt.textContent;
    if (!pack.hidden)
      pack.innerHTML =
        '<small>TRAVELLER’S PACK</small>' +
        (hero?.panel() ?? '') +
        bag.gold +
        ' crowns · ' +
        bag.lavender +
        ' lavender · ' +
        bag.draughts +
        ' draughts<br>' +
        bag.blank +
        ' blanks · ' +
        bag.blade +
        ' blades' +
        (bag.key ? ' · Room key' : '') +
        (bag.order ? '<br>Commission · Deliver a blade to the inn' : '');
    weather.update(dt, 'cresha', time.hour);
    precip.update(dt, eye, weather.p);
    r.applyTime(dt, time.state, weather.p);
    lib.get('road').roughness = 0.91 - 0.47 * weather.p.wet;
    lib.wind.set(t, weather.p.wind);
    leaves.clock.value = t;
    leaves.night.value = time.state.night;
    leaves.rain.value = weather.p.rain;
    updates.forEach((update) => update(t, weather.p.wind));
    r.followShadow(eye);
    r.render(dt);
  }
  if (params.has('debug'))
    Object.assign(window, {
      lane: {
        plots,
        walker,
        hero,
        eye,
        frame,
        bag,
        camera,
        r,
        view(x: number, z: number, angle: number, tilt = 0, y = 0) {
          eye.set(x, y + 1.64, z);
          walker.feet = y;
          yaw = angle;
          pitch = tilt;
          frame(0.016);
        },
      },
    });
  if (params.has('still') && params.has('debug')) return;
  let last = performance.now();
  function tick(now: number) {
    frame(Math.min(0.08, (now - last) / 1000));
    last = now;
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}
