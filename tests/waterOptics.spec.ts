import { test, expect } from './fixtures';

test('water retains submerged detail, changes with depth and clears on surfacing', async ({ page }) => {
  await page.route('**/water-test.html*', (r) =>
    r.fulfill({ body: '<title>Optics</title>', contentType: 'text/html' }),
  );
  await page.goto('/water-test.html?quality=balanced');
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 500));
  });
  const result = await page.evaluate(async () => {
    const T = await import('/node_modules/three/build/three.module.js' as string);
    const { Post, GRADE } = await import('/src/render/post.ts' as string);
    const { waterMaterial } = await import('/src/render/waterOptics.ts' as string);
    const r = new T.WebGLRenderer();
    r.setSize(128, 96);
    const post = new Post(r, 0);
    post.setSize(128, 96);
    GRADE.adapt.value = 0;
    const scene = new T.Scene(),
      camera = new T.PerspectiveCamera(55, 4 / 3, 0.05, 120);
    const surface = new T.Mesh(
      new T.PlaneGeometry(64, 64).rotateX(-Math.PI / 2),
      waterMaterial(new T.MeshBasicMaterial({ color: 0x075671, transparent: true, depthWrite: false })),
    );
    const bed = new T.Mesh(
      new T.PlaneGeometry(64, 64).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({ color: 0xf0b060 }),
    );
    scene.add(surface, bed);
    const gl = r.getContext();
    const draw = (height: number, depth: number) => {
      camera.position.set(0, height, 0);
      camera.lookAt(0, -10, -2);
      bed.position.y = -depth;
      post.water.uniforms.waterLevel.value = 0;
      post.render(scene, camera, new T.Vector3(0.3, 0.9, 0.3).normalize(), 0);
      const pixels = new Uint8Array(16 * 16 * 4);
      gl.readPixels(56, 40, 16, 16, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      return [0, 1, 2].map((k) => pixels.filter((_, i) => i % 4 === k).reduce((a, b) => a + b, 0) / 256);
    };
    const shallow = draw(2, 0.45),
      deep = draw(2, 9),
      submerged = draw(-1, 15),
      again = draw(2, 0.45);
    const restored = surface.layers.mask === 1 && !surface.material.depthWrite && camera.layers.mask === 1;
    const error = gl.getError();
    r.dispose();
    return { shallow, deep, submerged, again, restored, error };
  });
  console.log(result);
  expect(errors).toEqual([]);
  expect(result.error).toBe(0);
  expect(result.restored).toBe(true);
  expect(result.shallow[0]).toBeGreaterThan(result.deep[0] + 35);
  expect(result.submerged[2]).toBeGreaterThan(result.submerged[0]);
  expect(Math.abs(result.shallow[0] - result.again[0])).toBeLessThan(2);
});
