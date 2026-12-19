import { test, expect } from './fixtures';
test('shared atmosphere responds to solar elevation, wind and weather without shader errors', async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push(m.text());
  });
  await page.route('**/sky-study.html*', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<style>body{margin:0}</style>' }),
  );
  await page.setViewportSize({ width: 480, height: 270 });
  await page.goto('/sky-study.html?quality=balanced&debug');
  const result = await page.evaluate(async () => {
    const { Renderer } = await import('/src/render/renderer.ts' as string);
    const { WorldTime } = await import('/src/world/worldTime.ts' as string);
    const { Weather } = await import('/src/world/weather.ts' as string);
    const r = new Renderer(document.body),
      clock = new WorldTime(),
      weather = new Weather();
    await r.useValleySky();
    const T = await import('/node_modules/three/build/three.module.js' as string);
    const plane = new T.Mesh(new T.PlaneGeometry(2200, 2200), new T.MeshStandardMaterial({ color: 0x668044 }));
    plane.rotation.x = -Math.PI / 2;
    r.scene.add(plane);
    r.camera.position.set(400, 17, 30);
    r.camera.rotation.x = 0.28;
    const gl = r.renderer.getContext();
    const frames = [];
    for (const [hour, kind] of [
      [6.2, 'clear'],
      [13, 'clear'],
      [13, 'storm'],
      [19.6, 'cloudy'],
      [22, 'clear'],
    ] as const) {
      clock.skipTo(hour);
      weather.forced = kind;
      weather.update(0.1, 'cresha');
      r.applyTime(0.016, clock.state, weather.p);
      r.followShadow(r.camera.position);
      r.render(0.016);
      const data = new Uint8Array(480 * 270 * 4);
      gl.readPixels(0, 0, 480, 270, gl.RGBA, gl.UNSIGNED_BYTE, data);
      let mean = 0;
      for (let n = 480 * 140 * 4; n < data.length; n += 4) mean += data[n + 1] / (480 * 130);
      frames.push({ mean, gl: gl.getError(), image: r.renderer.domElement.toDataURL('image/jpeg', 0.93) });
    }
    const air = r.sky.air;
    return {
      frames,
      shared:
        air.airDrift === r.post.finalMat.uniforms.airDrift &&
        air.cloudField.value === r.post.finalMat.uniforms.cloudField.value,
      drift: air.airDrift.value,
    };
  });
  for (const [i, f] of result.frames.entries()) {
    await info.attach('sky-' + i, { body: Buffer.from(f.image.split(',')[1], 'base64'), contentType: 'image/jpeg' });
  }
  expect(errors).toEqual([]);
  expect(result.frames.map((f) => f.gl)).toEqual([0, 0, 0, 0, 0]);
  expect(result.shared).toBe(true);
  expect(result.drift).toBeGreaterThan(0);
  const [dawn, day, storm, sunset, night] = result.frames.map((f) => f.mean);
  console.log({ dawn, day, storm, sunset, night });
  expect(day).toBeGreaterThan(night + 50);
  expect(day).toBeGreaterThan(storm + 8);
  expect(sunset).toBeGreaterThan(night);
});

test('a red wall bounces red light onto the floor without tinting the sky', async ({ page }) => {
  await page.route('**/bounce.html*', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<title>Bounce light</title>' }),
  );
  await page.goto('/bounce.html?quality=balanced');
  const result = await page.evaluate(async () => {
    const T = await import('/node_modules/three/build/three.module.js' as string);
    const { Post } = await import('/src/render/post.ts' as string);
    const renderer = new T.WebGLRenderer();
    renderer.setSize(320, 180);
    const post = new Post(renderer, 0);
    post.setSize(320, 180);
    const scene = new T.Scene(),
      camera = new T.PerspectiveCamera(55, 320 / 180, 0.05, 200);
    camera.position.set(0, 1, 3);
    camera.lookAt(0, 0.4, 0);
    const floor = new T.Mesh(new T.PlaneGeometry(6, 6), new T.MeshBasicMaterial({ color: 0x777777 }));
    floor.rotation.x = -Math.PI / 2;
    const wall = new T.Mesh(new T.PlaneGeometry(4, 1.3), new T.MeshBasicMaterial({ color: 0xff0000 }));
    wall.position.y = 0.65;
    scene.add(floor, wall);
    post.render(scene, camera, new T.Vector3(0, 1, 0), 0.016);
    const target = post.aoB;
    const data = new Uint16Array(target.width * target.height * 4);
    renderer.readRenderTargetPixels(target, 0, 0, target.width, target.height, data);
    const value = (i: number) => T.DataUtils.fromHalfFloat(data[i]);
    let red = 0,
      sky = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (i > data.length * 0.9) sky = Math.max(sky, value(i + 1));
      if (i < data.length * 0.5) red = Math.max(red, value(i + 1) - value(i + 2));
    }
    return { red, sky, error: renderer.getContext().getError() };
  });
  expect(result.error).toBe(0);
  expect(result.sky).toBeLessThan(0.0001);
  expect(result.red).toBeGreaterThan(0.002);
});
