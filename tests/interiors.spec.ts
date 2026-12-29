import { test, expect, SLOW } from './fixtures';

// Buildings you can walk into (world/doors.ts, world/interior.ts).

test('walk into the inn and step back out onto the doorstep', async ({ game }) => {
  const { page } = game;
  const res = await page.evaluate(async (slow) => {
    const g = window.__game, T = g.THREE;
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms * slow));
    const press = async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' }));
      await (window as any).waitSteps(3);
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE' }));
    };
    const prompt = () => (document.querySelector('.prompt.show')?.textContent ?? '').replace(/^E/, '');
    const until = async (f: () => boolean, ms = 15000) => {
      const t0 = performance.now();
      while (!f() && performance.now() - t0 < ms * slow) await wait(50);
      return f();
    };
    // (lamps and fires; the sun through a window is a light of the room's own)
    const lights = () => { let n = 0; g.r.scene.traverse((o: { isPointLight?: boolean }) => o.isPointLight && n++); return n; };
    const inn = g.doors.find((d: { kind: string; name?: string }) => d.kind === 'tavern' && d.name);
    const out: Record<string, unknown> = { doors: g.doors.length, name: inn.name };
    g.terrain.warm(inn.pos);
    // Stand on the doorstep: the prompt offers the door.
    g.player.teleport(new T.Vector3(inn.pos.x, inn.pos.y + 0.4, inn.pos.z));
    await (window as any).waitSteps(20);
    out.lights0 = lights(); // (counted here: the inn's own neighbourhood brings some along)
    out.doorPrompt = prompt();
    await press();
    out.entered = await until(() => g.realm.mode === 'interior' && !g.realm.busy);
    out.kind = g.realm.interior?.kind;
    out.lightsIn = lights(); // borrowed from the pool, never added
    out.inRoom = Math.abs(g.player.pos.x - (-40000)) < 12 && g.player.pos.y > -1 && g.player.pos.y < 2;
    // Stand still a moment: the floor holds you.
    await (window as any).waitSteps(60);
    out.stillInRoom = g.player.pos.y > -1 && Math.abs(g.player.pos.x - (-40000)) < 12;
    // Leave by the door you came in.
    const exit = g.realm.interior.interactables[0];
    g.player.teleport(exit.pos.clone().setY(exit.pos.y + 0.4));
    await (window as any).waitSteps(10);
    out.exitPrompt = prompt();
    await press();
    out.left = await until(() => g.realm.mode === 'overworld' && !g.realm.busy);
    out.backAtDoor = g.player.pos.distanceTo(inn.pos) < 2.5;
    out.lights1 = lights();
    return out;
  }, SLOW);
  expect(res.doors).toBeGreaterThan(80); // (Elder Glen's are not among them: those you walk through, see glenHomes.spec.ts)
  expect(res.doorPrompt).toBe('Enter ' + res.name);
  expect(res.entered).toBe(true);
  expect(res.kind).toBe('tavern');
  expect(res.lightsIn).toBe(res.lights0);
  expect(res.inRoom).toBe(true);
  expect(res.stillInRoom).toBe(true);
  expect(res.exitPrompt).toBe('Leave ' + res.name);
  expect(res.left).toBe(true);
  expect(res.backAtDoor).toBe(true);
  expect(res.lights1).toBe(res.lights0);
  // Closed menus stay out of sight (a grid layout once overrode .hidden).
  expect(await page.locator('.inventory').isVisible()).toBe(false);
  expect(game.errors).toEqual([]);
});
