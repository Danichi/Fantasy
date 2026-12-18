import { test, expect } from './fixtures';

test('Lantern mirror clips below the surface, restores the main pass and releases its target', async ({ page }) => {
  await page.route('**/mirror.html*', (r) => r.fulfill({ body: '<title>Mirror</title>', contentType: 'text/html' }));
  await page.goto('/mirror.html?quality=balanced');
  const result = await page.evaluate(async () => {
    const T = await import('/node_modules/three/build/three.module.js' as string);
    const { RiverMirror, renderRiverMirror } = await import('/src/render/riverMirror.ts' as string);
    const renderer = new T.WebGLRenderer();
    const scene = new T.Scene();
    const water = new T.MeshBasicMaterial(),
      foam = new T.MeshBasicMaterial();
    foam.visible = false;
    const mirror = new RiverMirror(scene, water, foam);
    mirror.active = true;
    const camera = new T.PerspectiveCamera(65, 1, 0.1, 200);
    camera.position.set(820, 3, 124);
    camera.lookAt(820, 2, 113);
    for (const [x, y, color] of [
      [818, 3, 0xff0000],
      [822, -1, 0x00ff00],
    ]) {
      const cube = new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({ color }));
      cube.position.set(x, y, 113);
      scene.add(cube);
    }
    renderRiverMirror(renderer, scene, camera);
    const target = mirror.target;
    const pixels =
      target.texture.type === T.HalfFloatType
        ? new Uint16Array(target.width * target.height * 4)
        : new Uint8Array(target.width * target.height * 4);
    renderer.readRenderTargetPixels(target, 0, 0, target.width, target.height, pixels);
    let red = 0,
      green = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i]) red++;
      if (pixels[i + 1]) green++;
    }
    camera.position.set(0, 5, 0);
    renderRiverMirror(renderer, scene, camera);
    const restored = water.visible && !foam.visible && renderer.getRenderTarget() === null;
    renderer.dispose();
    return { red, green, restored, released: !mirror.target && !mirror.uniforms.riverImage.value };
  });
  expect(result.red).toBeGreaterThan(100);
  expect(result.green).toBe(0);
  expect(result.restored).toBe(true);
  expect(result.released).toBe(true);
});
