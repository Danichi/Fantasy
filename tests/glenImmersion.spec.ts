import { test, expect, SLOW } from './fixtures';

test('local audio follows physical distance, camera direction, the spring and shelter; hard footsteps use distinct contacts', async ({
  page,
}) => {
  await page.route('**/sound-audit.html', (r) =>
    r.fulfill({ contentType: 'text/html; charset=utf-8', body: '<!doctype html><button>Listen</button>' }),
  );
  await page.goto('/sound-audit.html');
  await page.evaluate(async () => {
    const A = await import('/src/audio/ambience.ts' as string);
    (window as any).amb = new A.Ambience();
    document.querySelector('button')!.onclick = () => (window as any).amb.start();
  });
  await page.getByRole('button').click();
  await page.waitForFunction(() => (window as any).amb.foley.context?.state === 'running');
  const result = await page.evaluate(async () => {
    const a = (window as any).amb,
      local = a.local;
    const sound = local.beds.get('river');
    local.update(5, 56, 12, 1, 0, 0, 1, true);
    const near = sound.gain.gain.value,
      right = sound.pan.pan.value;
    local.update(5, 56, 12, -1, 0, 0, 1, true);
    const left = sound.pan.pan.value;
    local.update(5, 900, 6, 1, 0, 0, 1, true);
    const far = sound.gain.gain.value;
    local.update(5, 96, 4, 1, 0, 1, 1, true);
    const spring = sound.gain.gain.value;
    const crowd = local.beds.has('crowd');
    local.update(5, 56, 12, 1, 0, 0, 1, false);
    const sheltered = sound.gain.gain.value;
    const steps: string[] = [],
      original = a.foley.step.bind(a.foley);
    a.foley.step = (kind: string, volume: number, wet: boolean) => {
      steps.push(kind);
      original(kind, volume, wet);
    };
    for (const s of ['stone', 'dirt', 'wood', 'sand', 'water']) a.footstep(s, false);
    a.footstep('grass', true);
    a.setMuted(true);
    a.footstep('stone', false);
    const muted = [...local.beds.values()].every((b: any) => b.gain.gain.value === 0 && b.audio.paused);
    await new Promise((r) => setTimeout(r, 300));
    await a.foley.context.close();
    return { near, right, left, far, spring, crowd, sheltered, steps, snow: a.steps.snow.length, muted };
  });
  expect(result.near).toBeGreaterThan(0.15);
  expect(result.right).toBeGreaterThan(0.5);
  expect(result.left).toBeLessThan(-0.5);
  expect(result.far).toBeLessThan(0.001);
  expect(result.spring).toBeGreaterThan(0.2);
  expect(result.crowd).toBe(false);
  expect(result.sheltered).toBeLessThan(0.001);
  expect(result.steps).toEqual(['stone', 'dirt', 'wood', 'sand', 'water']);
  expect(result.snow).toBe(4);
  expect(result.muted).toBe(true);
});

test('batched stylized assets retain normalized vertex palettes alongside uncoloured geometry', async ({ page }) => {
  await page.route('**/palette-audit.html', (r) => r.fulfill({ body: '<!doctype html><html></html>', contentType: 'text/html' }));
  await page.goto('/palette-audit.html');
  const r = await page.evaluate(async () => {
    const T = await import('/node_modules/three/build/three.module.js' as string),
      B = await import('/src/world/cityKit.ts' as string);
    const scene = new T.Scene(),
      batch = new B.StaticBatch(),
      mat = new T.MeshStandardMaterial({ vertexColors: true });
    const a = new T.BoxGeometry(1, 1, 1),
      colors = new Uint8Array(a.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) colors.set([45, 130, 71], i);
    a.setAttribute('color', new T.BufferAttribute(colors, 3, true));
    batch.add(a, mat, new T.Matrix4());
    batch.add(new T.BoxGeometry(1, 1, 1), mat, new T.Matrix4().makeTranslation(2, 0, 0));
    const meshes = batch.build(scene),
      c = meshes[0].geometry.attributes.color;
    return {
      meshes: meshes.length,
      first: [c.getX(0), c.getY(0), c.getZ(0)],
      fallback: [c.getX(c.count - 1), c.getY(c.count - 1), c.getZ(c.count - 1)],
    };
  });
  expect(r.meshes).toBe(1);
  expect(r.first[0]).toBeCloseTo(45 / 255, 5);
  expect(r.first[1]).toBeCloseTo(130 / 255, 5);
  expect(r.first[2]).toBeCloseTo(71 / 255, 5);
  expect(r.fallback).toEqual([1, 1, 1]);
});

test('Elder Glen connects the market, bridge and spring to the playable overworld', async ({ page }) => {
  test.setTimeout(400_000 * SLOW);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push(response.url());
  });
  await page.setViewportSize({ width: 810, height: 480 });
  await page.goto('/?test&quality=low', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => (window as any).__ready, null, { timeout: 300_000 * SLOW });
  const result = await page.evaluate(async () => {
    const g = (window as any).__game;
    const { valley, physics, player, realm, world, THREE, doors, stepSim } = g;
    const { safeResume } = await import('/src/world/glen/district.ts' as string);
    const { surfaceAt } = await import('/src/world/terrainHeight.ts' as string);
    const down = new THREE.Vector3(0, -1, 0);
    const ground = (x: number, z: number) => 30 - (physics.castRay(new THREE.Vector3(x, 30, z), down, 80) ?? 100);
    const local = doors.filter((d: any) => Math.hypot(d.pos.x, d.pos.z) < 170);
    const inaccessible = local
      .filter(
        (d: any) =>
          !realm.overworldInteractables.some((i: any) => i.pos === d.pos && i.enabled()) ||
          ground(d.pos.x, d.pos.z) > d.pos.y + 0.45,
      )
      .map((d: any) => d.name);
    const start = player.pos.toArray();
    const resumed = safeResume(valley, new THREE.Vector3(5, 0, 1)).toArray();
    const visits = [];
    for (const door of [local.find((d: any) => d.name === 'The Wheatsheaf'), local.find((d: any) => d.kind === 'guild')]) {
      player.teleport(door.pos.clone().add(new THREE.Vector3(0, 0.18, 0)));
      stepSim(12);
      await realm.enterInterior(door, door.kind, world.mats, g.spells, () => {});
      const inside =
        realm.mode === 'interior' && realm.interior.kind === door.kind && !valley.group.visible && !g.inside.built.length;
      await realm.leaveInterior();
      visits.push(inside && realm.mode === 'overworld' && valley.group.visible && player.pos.distanceTo(door.pos) < 2);
    }
    return {
      visits,
      start,
      resumed,
      inaccessible,
      doors: local.length,
      lots: valley.lots.length,
      npcs: g.npcs.npcs.length + g.town.npcs.length,
      shops: valley.hot.filter((p: any) => p.name === 'market').length,
      heights: [ground(5, 1), ground(96, 4), ground(64, 12), ground(15, 0)],
      upkeep: [valley.upkeep(12, 34), valley.upkeep(-145, 150)],
      surfaces: [surfaceAt(5, 13), surfaceAt(64, 12), surfaceAt(96, 4)],
    };
  });
  expect(errors).toEqual([]);
  expect(result.visits).toEqual([true, true]);
  expect(result.start[0]).toBeCloseTo(5, 1);
  expect(result.start[2]).toBeCloseTo(13, 1);
  expect(result.resumed[2]).toBeCloseTo(13, 1);
  expect(result.lots).toBe(101);
  expect(result.doors).toBe(102);
  expect(result.npcs).toBe(0);
  expect(result.shops).toBe(12);
  expect(result.upkeep).toEqual([1, 0]);
  expect(result.surfaces).toEqual(['stone', 'stone', 'stone']);
  expect(result.heights[0]).toBeGreaterThan(10);
  expect(result.heights[1]).toBeGreaterThan(5);
  expect(result.heights[2]).toBeCloseTo(5, 1);
  expect(result.heights[3]).toBeCloseTo(4, 1);
  expect(result.inaccessible).toEqual([]);
});
