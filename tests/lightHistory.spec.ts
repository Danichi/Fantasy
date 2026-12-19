import { test, expect } from './fixtures';

test('snow, thaw, puddles and dew persist by region and old saves load dry', async ({ page }) => {
  await page.route('**/surface.html', (r) => r.fulfill({ contentType: 'text/html', body: '<title>Weather</title>' }));
  await page.goto('/surface.html');
  const state = await page.evaluate(async () => {
    const { Weather } = await import('/src/world/weather.ts' as string);
    const w = new Weather();
    function run(weather: any, region: string, sky: string, hour: number, seconds: number) {
      weather.forced = sky;
      for (let i = 0; i < seconds; i++) weather.update(1, region, hour);
      return { ...weather.p };
    }
    const cold = run(w, 'whiteMountains', 'blizzard', 4, 150);
    const dry = run(w, 'cresha', 'clear', 12, 1);
    const rain = run(w, 'cresha', 'heavyRain', 15, 90);
    const next = new Weather();
    next.fromJSON(JSON.parse(JSON.stringify(w.toJSON())));
    const resumed = { ...next.p };
    const coldAgain = run(next, 'whiteMountains', 'clear', 3, 1);
    const thaw = run(next, 'whiteMountains', 'clear', 13, 30);
    const morning = run(next, 'cresha', 'clear', 6, 160);
    const noon = run(next, 'cresha', 'clear', 13, 400);
    next.fromJSON({ kind: 'clear', timer: 3 });
    return { cold, dry, rain, resumed, coldAgain, thaw, morning, noon, legacy: next.p };
  });
  expect(state.cold.pack).toBe(1);
  expect(state.cold.ice).toBe(1);
  expect(state.dry.pack).toBe(0);
  expect(state.rain.pools).toBeGreaterThan(0.6);
  expect(state.resumed.wet).toBe(state.rain.wet);
  expect(state.resumed.pools).toBe(state.rain.pools);
  expect(state.coldAgain.pack).toBe(1);
  expect(state.thaw.pack).toBeLessThan(1);
  expect(state.thaw.wet).toBeGreaterThan(0);
  expect(state.morning.dew).toBeGreaterThan(0.5);
  expect(state.noon.dew + state.noon.pools + state.noon.wet).toBe(0);
  expect(state.legacy.pack + state.legacy.wet).toBe(0);
});

test('off-camera radiance spreads between cells and camera cuts invalidate history', async ({ page }) => {
  await page.route('**/volume.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<title>Indirect</title>' }));
  await page.goto('/volume.html?quality=balanced');
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push(m.text());
  });
  const state = await page.evaluate(async () => {
    const T = await import('/node_modules/three/build/three.module.js' as string);
    const { Post } = await import('/src/render/post.ts' as string);
    const r = new T.WebGLRenderer(),
      scene = new T.Scene(),
      cam = new T.PerspectiveCamera(60, 1, 0.08, 200);
    r.setSize(80, 80);
    const post = new Post(r, 0);
    post.setSize(80, 80);
    const box = new T.Mesh(new T.BoxGeometry(3, 1, 3), new T.MeshBasicMaterial({ color: 0xff0901 }));
    box.position.set(0.5, -0.1, 3.5);
    scene.add(box);
    const matrix = cam.projectionMatrix.clone();
    const sun = new T.Vector3(0, 1, 0);
    const draw = () => {
      post.render(scene, cam, sun, 0.016);
      return post.temporal.uniforms.valid.value;
    };
    const first = draw(),
      second = draw();
    for (let i = 0; i < 4; i++) draw();
    const read = (x: number, y: number, z: number) => {
      const data = new Uint16Array(4);
      r.readRenderTargetPixels(post.indirect.old, (y % 8) * 32 + x, Math.floor(y / 8) * 32 + z, 1, 1, data);
      return Array.from(data, (v: number) => T.DataUtils.fromHalfFloat(v));
    };
    const hit = read(16, 16, 19),
      spill = read(16, 17, 19);
    cam.rotation.y = 1.3;
    const cut = draw();
    post.setSize(48, 48);
    const resize = draw();
    return {
      hit,
      spill,
      first,
      second,
      cut,
      resize,
      stable: matrix.equals(cam.projectionMatrix),
      gl: r.getContext().getError(),
    };
  });
  expect(errors).toEqual([]);
  expect(state.gl).toBe(0);
  expect([state.first, state.second, state.cut, state.resize]).toEqual([0, 1, 0, 0]);
  expect(state.stable).toBe(true);
  expect(state.hit[0]).toBeGreaterThan(0.75);
  expect(state.spill[0]).toBeGreaterThan(state.spill[1] + 0.04);
});

test('a roof shelters the floor while exposed ground collects snow', async ({ page }) => {
  await page.route('**/roof.html*', r => r.fulfill({ contentType: 'text/html', body: '<title>Shelter</title>' }));
  await page.goto('/roof.html?quality=balanced');
  const errors: string[] = [];
  page.on('console', m => {
    if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push(m.text());
  });
  const result = await page.evaluate(async () => {
    const T = await import('/node_modules/three/build/three.module.js' as string);
    const { Post } = await import('/src/render/post.ts' as string);
    const { Precipitation } = await import('/src/world/precipitation.ts' as string);
    const r = new T.WebGLRenderer(), scene = new T.Scene();
    const cam = new T.PerspectiveCamera(60, 160/96, .08, 200);
    cam.position.set(0,1.8,3);
    cam.lookAt(0,0,0);
    r.setSize(160,96);
    const post = new Post(r,0);
    post.setSize(160,96);
    const stone = new T.MeshBasicMaterial({color:0x37352c});
    const roof = new T.Mesh(new T.BoxGeometry(6,.2,10),stone);
    roof.position.set(-3,3,0);
    const ground = new T.Mesh(new T.PlaneGeometry(40,40),stone);
    ground.rotation.x = -Math.PI/2;
    scene.add(roof,ground);
    const weather = new Precipitation(scene,post.indirect);
    weather.update(.016,cam.position,{wind:.3,rain:.04,snow:.04});
    post.finalMat.uniforms.reservoirs.value.set(0,1,0,.7);
    for(let i=0;i<3;i++) post.render(scene,cam,new T.Vector3(0,1,0),.016);
    const gl = r.getContext();
    const sample = (x:number) => {
      const rgba = new Uint8Array(40*4);
      gl.readPixels(x,48,40,1,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
      return rgba.filter((_,i)=>i%4===2).reduce((a,b)=>a+b,0)/40;
    };
    return {covered:sample(20),outside:sample(100),error:gl.getError()};
  });
  expect(errors).toEqual([]);
  expect(result.error).toBe(0);
  expect(result.outside).toBeGreaterThan(result.covered+25);
});
