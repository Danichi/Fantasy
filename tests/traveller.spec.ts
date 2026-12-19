import { test, expect } from './fixtures';
test('traveller rig, movement, interaction, camera and isolated equipment persistence', async ({ page }) => {
  const oldRig: string[] = [];
  page.on('request', (r) => {
    if (/\/assets\/(characters?|anims)\//.test(r.url())) oldRig.push(r.url());
  });
  await page.route('**/player-test.html', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<title>Player</title>' }),
  );
  await page.goto('/player-test.html');
  const result = await page.evaluate(async () => {
    const { Traveller } = await import('/src/world/architecture/traveller.ts' as string);
    const { Walker, Plot } = await import('/src/world/architecture/walk.ts' as string);
    const { V } = await import('/src/world/architecture/kit.ts' as string);
    const { inventory } = await import('/src/world/architecture/lane.ts' as string);
    const plot = new Plot('street', 0, 0, 0, 32, 38),
      eye = new V(0, 1.64, 0);
    const walker = new Walker([plot], eye);
    const { bag, use } = inventory({ skipTo() {} });
    const hero = new Traveller(walker, bag);
    await hero.load(plot.root);
    const keys = new Set<string>();
    const step = (f = 0) => hero.move(1 / 60, 0, f, 0, keys, 0.4, 0);
    for (let i = 0; i < 60; i++) step(1);
    const walked = -eye.z;
    keys.add('ShiftLeft');
    for (let i = 0; i < 60; i++) step(1);
    const sprinted = -eye.z - walked;
    for (let i = 0; i < 30; i++) step();
    hero.jump();
    for (let i = 0; i < 19; i++) step();
    const apex = hero.actor.root.position.y;
    hero.interact(new V(0.34, 1.16, eye.z - 0.44));
    for (let i = 0; i < 52; i++) step();
    const camera = hero.actor.root.clone(false);
    plot.block(0, eye.z + 1.1, 4, 0.2);
    hero.camera(camera, new V(0, 0, -1), 0.016);
    const distance = camera.position.z - eye.z;
    const finite = hero.actor.meshes.every((m: any) =>
      m.skeleton.bones.every((b: any) => b.matrixWorld.elements.every(Number.isFinite)),
    );
    const before = hero.cloak.mesh.visible;
    const worn = (name: string) => hero.actor.meshes.find((m: any) => m.name === name).visible;
    hero.toggle(1);
    hero.toggle(2);
    const detached = !worn('Pauldron') && !worn('Bracer') && worn('Hands');
    hero.toggle(1);
    hero.toggle(2);
    const restored = worn('Pauldron') && worn('Bracer');
    hero.first = true;
    hero.camera(camera, new V(0, 0, -1), 0.016);
    const firstPerson = !worn('Face') && !worn('Hair') && worn('Hands');
    hero.first = false;
    hero.camera(camera, new V(0, 0, -1), 0.016);
    const orbit = worn('Face') && worn('Hair');
    use('garden');
    hero.toggle(0);
    const fresh = inventory({ skipTo() {} });
    const other = new Traveller(walker, fresh.bag);
    await other.load(plot.root);
    return {
      detached,
      restored,
      firstPerson,
      orbit,
      walked,
      sprinted,
      apex,
      feet: hero.actor.root.position.y,
      distance,
      finite,
      before,
      after: other.cloak.mesh.visible,
      lavender: fresh.bag.lavender,
      joints: [...hero.actor.bones.keys()],
      weights: hero.actor.meshes.every((m: any) => {
        const w = m.geometry.attributes.skinWeight;
        for (let i = 0; i < w.count; i++) {
          if (Math.abs(w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i) - 1) > 0.0001) return false;
        }
        return true;
      }),
      names: hero.actor.meshes.map((m: any) => m.name),
    };
  });
  expect(result).toMatchObject({ detached: true, restored: true, firstPerson: true, orbit: true });
  expect(result.walked).toBeGreaterThan(2);
  expect(result.sprinted).toBeGreaterThan(4);
  expect(result.apex).toBeGreaterThan(0.4);
  expect(result.distance).toBeLessThan(1);
  expect(result).toMatchObject({ feet: 0, finite: true, before: true, after: false, lavender: 1 });
  expect(oldRig).toEqual([]);
  expect(result.joints).toEqual(expect.arrayContaining(['larm', 'rtwist', 'l23', 'r53', 'skull', 'rlid', 'ltoe']));
  expect(result.weights).toBe(true);
  expect(result.names).toEqual(expect.arrayContaining(['Face', 'Hands', 'Wool', 'Bracer', 'Pauldron', 'Boot']));
});
