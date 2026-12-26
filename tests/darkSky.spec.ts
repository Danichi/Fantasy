import { test, expect, SLOW } from './fixtures';

// The Dark's sky keeps the living world's hours, and the crossing between them
// (docs/design/explorable-dark.md).

test('the sun of the Dark never sets: small and low by day, higher by night, always in the north-west', async ({ page }) => {
  await page.route('**/dark-sun.html', (r) => r.fulfill({ body: '<!doctype html><html></html>', contentType: 'text/html' }));
  await page.goto('/dark-sun.html');
  const sun = await page.evaluate(async () => {
    const { darkSunDir } = await import('/src/render/darkSky.ts' as string);
    const out: { h: number; x: number; y: number; z: number }[] = [];
    for (let h = 0; h < 24; h += 0.5) {
      const night = h < 5 || h > 21 ? 1 : h > 7 && h < 18 ? 0 : 0.5,
        d = darkSunDir(h, night);
      out.push({ h, x: d.x, y: d.y, z: d.z });
    }
    return out;
  });
  for (const s of sun) {
    expect(s.y).toBeGreaterThan(0.12);
    expect(s.y).toBeLessThan(0.36);
    expect(s.x).toBeLessThan(0);
    expect(s.z).toBeLessThan(0);
  }
  expect(sun[0]!.y).toBeGreaterThan(sun[24]!.y);
});

test('crossing fades one world into the other, the clock runs on in the Dark, and leaving hands the living sky back', async ({ game }, info) => {
  test.setTimeout(420_000 * SLOW);
  const { page, errors } = game;
  const r = await page.evaluate(async () => {
    const g = (window as any).__game,
      H = await import('/src/world/terrainHeight.ts' as string),
      { DARK_U } = await import('/src/render/darkSky.ts' as string),
      { DARK } = await import('/src/render/post.ts' as string),
      { STYLE } = await import('/src/render/stylize.ts' as string);
    g.pause(true);
    g.sleep(true);
    g.dialogue.close();
    g.input.uiMode = false;
    const j = g.darkJourney,
      c = j.crossing,
      n = g.wheels.wheel.nodes().find((n: any) => n.id === 'glen'),
      p = g.player;
    p.invulnerable = true;
    const at = n.pos.clone().add(new g.THREE.Vector3(2.4, 0, 1.2));
    at.y = H.heightAt(at.x, at.z) + 0.1;
    g.terrain.warm(at);
    p.teleport(at);
    g.cam.snapTo(p.pos);
    g.time.skipTo(12);
    const frame = (dt = 0.05) => {
      j.cross(dt);
      g.cam.update(dt, p.pos, false);
      if (j.active) j.light(dt);
      else g.r.applyTime(dt, g.time.state, g.weather.p);
      g.r.followShadow(p.pos);
      g.r.render(dt);
    };
    // One pixel of the screen, up in the sky.
    const sky = () => {
      const gl = g.r.renderer.getContext(),
        px = new Uint8Array(4);
      g.r.render(0.016);
      gl.readPixels(Math.floor(gl.drawingBufferWidth * 0.12), Math.floor(gl.drawingBufferHeight * 0.93), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      return [px[0]!, px[1]!, px[2]!];
    };
    const env = g.r.scene.environment,
      realism = STYLE.realism.value;
    await j.prepare().ready;
    // The living sky from high over the wheel, to hold the one you come home to against.
    const look = () => {
      const c = g.r.camera;
      for (let i = 0; i < 6; i++) {
        c.position.set(at.x, at.y + 40, at.z);
        c.rotation.set(0.55, 0, 0);
        c.updateMatrixWorld();
        g.r.applyTime(0.25, g.time.state, g.weather.p);
        g.r.render(0.25);
      }
      return sky();
    };
    const before = look();
    g.cam.snapTo(p.pos);
    j.instant = false;
    const accepted = j.enter('glen'),
      pulling = { active: j.active, holding: c.holding, phase: c.phase },
      twice = j.enter('glen');
    frame();
    const camera = g.r.camera.position.clone();
    let turned = -1,
      steps = 0;
    while (c.active && steps++ < 400) {
      // (the sums are the same drawn or not: draw only round the turn, to keep this quick)
      if (steps < 3 || (turned < 0 && c.t > 2) || steps % 25 === 0) frame();
      else j.cross(0.05);
      if (turned < 0 && j.active) turned = steps;
    }
    const there = { active: j.active, phase: c.phase, dark: DARK.value, moved: Math.hypot(p.pos.x - at.x, p.pos.z - at.z), eye: g.r.camera.position.distanceTo(camera), pull: g.cam.pull, hud: document.body.classList.contains('crossing') };
    g.r.camera.rotation.set(0.35, 0, 0);
    for (let i = 0; i < 2; i++) frame();
    const day = { night: DARK_U.dkNight.value, sky: sky() };
    g.time.skipTo(0);
    for (let i = 0; i < 2; i++) frame();
    const night = { night: DARK_U.dkNight.value, sky: sky() };
    g.time.skipTo(12);
    const home = j.recall();
    steps = 0;
    while (c.active && steps++ < 400) {
      if (steps < 3 || (j.active && c.t > 0.9) || steps % 25 === 0) frame();
      else j.cross(0.05);
    }
    j.instant = true;
    const back = { active: j.active, dark: DARK.value, env: g.r.scene.environment === env || !!g.r.scene.environment, realism: STYLE.realism.value === realism, sky: g.r.sky?.mesh.visible ?? true, reflect: g.r.reflect, scenery: !j.scenery.group.parent };
    const after = look();
    return { accepted, pulling, twice, turned, there, day, night, home, back, before, after };
  });
  await page.screenshot({ path: info.outputPath('back.png') });
  expect(r.accepted).toBe(true);
  // Asked to cross: still in the living world, held, and it can't be asked twice.
  expect(r.pulling).toEqual({ active: false, holding: true, phase: 1 });
  expect(r.twice).toBe(false);
  expect(r.turned).toBeGreaterThan(20);
  expect(r.there.active).toBe(true);
  expect(r.there.phase).toBe(0);
  expect(r.there.dark).toBe(1);
  expect(r.there.hud).toBe(false);
  expect(r.there.pull).toBe(0);
  // You stand where you stood.
  expect(r.there.moved).toBeLessThan(0.6);
  // Day: red over everything. Night: black, no stars.
  expect(r.day.night).toBeLessThan(0.05);
  expect(r.day.sky[0]).toBeGreaterThan(35);
  expect(r.day.sky[0]).toBeGreaterThan(r.day.sky[2]! * 1.6);
  expect(r.night.night).toBeGreaterThan(0.95);
  expect(Math.max(...r.night.sky)).toBeLessThan(26);
  expect(r.home).toBe(true);
  expect(r.back).toEqual({ active: false, dark: 0, env: true, realism: true, sky: true, reflect: null, scenery: true });
  // The same sky as before you went (its clouds have moved a little).
  for (let i = 0; i < 3; i++) expect(Math.abs(r.after[i]! - r.before[i]!), `${r.before} -> ${r.after}`).toBeLessThan(30);
  expect(errors).toEqual([]);
});
