import { test, expect } from './fixtures';
test('streamed and distant ground draw across the route within a WebGL2 sampler budget', async ({ page }) => {
  test.setTimeout(240000);
  await page.route('**/ground-check.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!DOCTYPE html>' }));
  await page.goto('/ground-check.html');
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().includes('Failed to load resource')) errors.push(m.text().slice(0, 480));
  });
  const result = await page.evaluate(async () => {
    const T = await import('/node_modules/three/build/three.module.js' as string);
    const W = await import('/src/world/worldMap.ts' as string);
    await W.loadWorldMap();
    const { physics } = await import('/src/physics/physics.ts' as string);
    await physics.init();
    const { Terrain, initTerrainData } = await import('/src/world/terrain.ts' as string);
    const { prepareFields } = await import('/src/world/glen/fields.ts' as string);
    initTerrainData();
    prepareFields().finish();
    const r = new T.WebGLRenderer(),
      gl = r.getContext(),
      scene = new T.Scene();
    r.setSize(112, 72);
    r.shadowMap.enabled = true;
    scene.background = new T.Color(0xff00ff);
    const sun = new T.DirectionalLight(0xfff1d6, 2.3);
    sun.castShadow = true;
    sun.shadow.mapSize.set(64, 64);
    scene.add(sun, new T.HemisphereLight(0xffffff, 0x849445, 1));
    const sky = new T.Scene();
    sky.background = new T.Color(0xabddff);
    const pmrem = new T.PMREMGenerator(r);
    scene.environment = pmrem.fromScene(sky).texture;
    let terrain = new Terrain(scene, r);
    const camera = new T.OrthographicCamera(-49, 49, 32, -32, 0.1, 1200);
    camera.up.set(0, 0, -1);
    const data = new Uint8Array(112 * 72 * 4);
    const sample = (x: number, z: number, far = false) => {
      camera.position.set(x, 520, z);
      camera.lookAt(x, 0, z);
      if (!far) terrain.warm(camera.position);
      r.render(scene, camera);
      gl.readPixels(0, 0, 112, 72, gl.RGBA, gl.UNSIGNED_BYTE, data);
      let empty = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i] > 248 && data[i + 1] < 8 && data[i + 2] > 248) empty++;
      if (gl.isContextLost() || gl.getError() !== gl.NO_ERROR) throw Error('Ground render failed');
      let visible = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i] + data[i + 1] + data[i + 2] > 32) visible++;
      if (visible < data.length / 8) throw Error('Blank ground render at ' + x + ', ' + z);
      return empty;
    };
    await terrain.texturesReady;
    const missing = [sample(820, 113, true)];
    for (const [x, z] of [
      [292, 76],
      [234, -397],
      [459, 129],
      [588, 102],
      [760, 147],
      [733, 116],
      [1369, 109],
      [1530, 123],
      [1754, 5],
      [2183, 163],
      [2400, 118], // where the King's Road meets the coast road
      [3204, -690],
      [4076, -1210], // Port Aurelle's Exchange
      [292, 76],
    ])
      missing.push(sample(x, z));
    let samplers = 0;
    for (const { program } of r.info.programs) {
      let count = 0;
      for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
        const u = gl.getActiveUniform(program, i);
        if ([gl.SAMPLER_2D, gl.SAMPLER_CUBE, gl.SAMPLER_2D_ARRAY, gl.SAMPLER_2D_SHADOW].includes(u.type)) count += u.size;
      }
      samplers = Math.max(count, samplers);
    }
    const normal = !terrain.usingSimpleGround;
    terrain.dispose();
    scene.remove(terrain.group);
    history.replaceState(null, '', '?ground=safe');
    terrain = new Terrain(scene, r);
    const safe = terrain.usingSimpleGround;
    missing.push(sample(820, 113, true), sample(292, 76), sample(2183, 163));
    terrain.dispose();
    r.dispose();
    return { samplers, missing, normal, safe };
  });
  console.log(result);
  expect(result.normal && result.safe).toBe(true);
  expect(errors).toEqual([]);
  expect(Math.max(...result.missing)).toBe(0);
  expect(result.samplers).toBeLessThanOrEqual(14);
});
