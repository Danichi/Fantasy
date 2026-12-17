import { test, expect } from './fixtures';

test('Lantern Beck sends animated foam downstream past submerged obstacles', async ({ page }) => {
  await page.route('**/river-preview.html', (r) => r.fulfill({ body: '<!doctype html>', contentType: 'text/html' }));
  await page.goto('/river-preview.html');
  const report = await page.evaluate(async () => {
    const W = await import('/src/world/worldMap.ts' as string);
    await W.loadWorldMap();
    const T = await import('/node_modules/three/build/three.module.js' as string);
    const { physics } = await import('/src/physics/physics.ts' as string);
    const { Landscape } = await import('/src/world/landscape/landscape.ts' as string);
    const { fieldTime } = await import('/src/world/glen/fields.ts' as string);
    const { currentField, shoals } = await import('/src/world/glen/narrows.ts' as string);
    await physics.init();
    const scene = new T.Scene(),
      eye = new T.Vector3(826, 12, 148);
    const landscape = new Landscape({ scene, flags: {}, toast: () => {}, save: () => {} });
    for (let i = 0; i < 8; i++) landscape.warm(eye);
    const image = currentField().image;
    let misses = 0;
    for (const [x, z] of shoals) {
      const i = Math.round(8 * (x - 784)),
        j = Math.round(8 * (z - 52));
      if (i < 0 || j < 0 || i >= image.width || j >= image.height || image.data[4 * (j * image.width + i)] < 180) misses++;
    }
    const camera = new T.OrthographicCamera(-9, 9, 6, -6, 0.1, 26);
    camera.position.copy(eye);
    camera.up.set(0, 0, -1);
    camera.lookAt(826, 1, 148);
    scene.add(new T.HemisphereLight(0xffffff, 0x859592, 2.35));
    const r = new T.WebGLRenderer();
    r.setSize(240, 160);
    function sample(time: number) {
      fieldTime.value = time;
      r.render(scene, camera);
      const gl = r.getContext(),
        p = new Uint8Array(240 * 160 * 4);
      gl.readPixels(0, 0, 240, 160, gl.RGBA, gl.UNSIGNED_BYTE, p);
      return p;
    }
    const a = sample(0),
      b = sample(0.85);
    let moving = 0,
      white = 0;
    for (let i = 0; i < a.length; i += 4) {
      if (Math.abs(a[i] - b[i]) > 15) moving++;
      if (a[i] > 130 && a[i + 1] > 150 && a[i + 2] > 142) white++;
    }
    r.dispose();
    return { misses, moving, white };
  });
  expect(report.misses).toBe(0);
  expect(report.white).toBeGreaterThan(60);
  expect(report.moving).toBeGreaterThan(500);
});
