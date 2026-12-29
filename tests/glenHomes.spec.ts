import { test, expect, SLOW } from './fixtures';

// Every house of Elder Glen can be walked into (world/glen/homes/): a door that
// opens in the street, the room behind it, the stairs to its bedrooms.

test('you can get about in every house: to its stair, its counter, and all over upstairs', async ({ game }) => {
  test.setTimeout(240_000 * SLOW);
  const res = await game.page.evaluate(async () => {
    const { order } = await import('/src/world/glen/homes/home.ts' as string), B = await import('/src/world/glen/homes/bones.ts' as string), { heightAt } = await import('/src/world/terrainHeight.ts' as string);
    const sites = (window as any).__game.homes.sites, R = 0.36, G = 0.1, bad: string[] = [];
    for (const s of sites) {
      const b = await order(s), W = s.W, D = s.D, nx = Math.ceil(W / G), nz = Math.ceil(D / G), house = s.id < 200;
      // (the hill it stands on stays under the floor)
      let hill = -9;
      for (let i = 0; i <= 24; i++) for (let j = 0; j <= 24; j++) { const x = (i / 24 - 0.5) * W, z = (j / 24 - 0.5) * D, c = Math.cos(s.a), n = Math.sin(s.a); if (s.kind !== 'mill' || Math.hypot(x, z) < 3.8) hill = Math.max(hill, heightAt(s.x + x * c + z * n, s.z - x * n + z * c) - s.y); }
      if (hill > -0.03) bad.push(`${s.id} ${s.name}: the ground comes ${hill.toFixed(2)} over the floor`);
      // A plan of one floor, a square for every hand's breadth: 1 where you do not fit.
      const plan = (y0: number) => {
        const g = new Uint8Array(nx * nz);
        for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
          const x = -W / 2 + (i + 0.5) * G, z = -D / 2 + (j + 0.5) * G;
          let hit = Math.abs(x) > W / 2 - R || Math.abs(z) > D / 2 - R || (s.kind === 'mill' && Math.hypot(x, z) > 3.6);
          for (const q of b.solids) {
            if (hit) break;
            if (q.rx || q.y + q.h / 2 < y0 + 0.38 || q.y - q.h / 2 > y0 + 1.75) continue;
            const c = Math.cos(q.ry), n = Math.sin(q.ry), dx = x - q.x, dz = z - q.z;
            hit = Math.hypot(Math.max(0, Math.abs(dx * c - dz * n) - q.w / 2), Math.max(0, Math.abs(dx * n + dz * c) - q.d / 2)) < R;
          }
          g[j * nx + i] = hit ? 1 : 0;
        }
        return g;
      };
      const from = (g: Uint8Array, x: number, z: number) => {
        const seen = new Uint8Array(nx * nz), todo: number[] = [], i0 = Math.floor((x + W / 2) / G), j0 = Math.floor((z + D / 2) / G);
        for (let a = -3; a <= 3; a++) for (let c = -3; c <= 3; c++) {
          const i = i0 + a, j = j0 + c, k = j * nx + i;
          if (i >= 0 && j >= 0 && i < nx && j < nz && !g[k] && !todo.length) { todo.push(k); seen[k] = 1; }
        }
        let n = 0;
        while (todo.length) {
          const k = todo.pop()!;
          n++;
          for (const d of [1, -1, nx, -nx]) {
            const m = k + d;
            if (m < 0 || m >= nx * nz || seen[m] || g[m] || (Math.abs(d) === 1 && Math.floor(m / nx) !== Math.floor(k / nx))) continue;
            seen[m] = 1;
            todo.push(m);
          }
        }
        const near = (px: number, pz: number) => { let best = 99; for (let k = 0; k < seen.length; k++) if (seen[k]) best = Math.min(best, Math.hypot(-W / 2 + ((k % nx) + 0.5) * G - px, -D / 2 + (Math.floor(k / nx) + 0.5) * G - pz)); return best; };
        return { share: n / g.filter((v) => !v).length, near };
      };
      const ground = from(plan(0), 0, D / 2 - 0.8), say = (what: string) => bad.push(`${s.name}: ${what}`);
      if (ground.share < 0.85) say(`only ${ground.share.toFixed(2)} of the floor`);
      let above: ReturnType<typeof from> | null = null;
      if (house && s.floors > 1) {
        const ramp = b.solids.find((q: any) => q.rx), well = B.stairWell(s);
        if (ground.near(ramp.x, B.stairFoot(s) - 0.1) > 0.3) say('the foot of the stair');
        above = from(plan(B.UP), ramp.x, well.z0 - 0.45);
        if (above.near(ramp.x, well.z0 - 0.45) > 0.2) say('the head of the stair');
        if (above.share < 0.85) say(`only ${above.share.toFixed(2)} of upstairs`);
      }
      if (!b.deeds.length) say('nothing to do in it');
      if (!b.flames.length || !b.portals.length) say('no fire or no window');
      for (const d of b.deeds) {
        const floor = d.y > 2.4 ? above : ground;
        if (floor && floor.near(d.x, d.z) > d.radius - 0.1) say(`cannot reach “${d.label || d.deed[1]}”`);
      }
    }
    return { sites: sites.length, bad };
  });
  expect(res.sites).toBe(104);
  expect(res.bad).toEqual([]);
  expect(game.errors).toEqual([]);
});

test('open a door, walk in, climb the stair, come out of the rain, and leave again', async ({ game }) => {
  test.setTimeout(240_000 * SLOW);
  const res = await game.page.evaluate(async (slow) => {
    const g = (window as any).__game, H = g.homes, T = g.THREE, S = await import('/src/world/glen/homes/bones.ts' as string), { heightAt } = await import('/src/world/terrainHeight.ts' as string);
    const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
    g.pause(true);
    g.sleep(true);
    g.player.invulnerable = true;
    const visit = async (id: number) => {
      const p = H.places.find((q: any) => q.site.id === id), s = p.site, night = g.time.state.night;
      const at = (x: number, z: number) => [s.x + x * p.c + z * p.s, s.z - x * p.s + z * p.c] as const;
      const you = () => { const dx = g.player.pos.x - s.x, dz = g.player.pos.z - s.z; return { x: dx * p.c - dz * p.s, y: g.player.pos.y - s.y, z: dx * p.s + dz * p.c }; };
      const go = (x: number, z: number, most = 160) => {
        const off = () => { const l = you(); return Math.hypot(l.x - x, l.z - z); };
        g.input.press('KeyW');
        for (let i = 0; i < most && off() > 0.3; i++) { const [wx, wz] = at(x, z); g.cam.yaw = Math.atan2(wx - g.player.pos.x, wz - g.player.pos.z); g.player.stamina = g.player.maxStamina; g.stepSim(1); }
        g.input.release('KeyW');
        g.stepSim(2);
        return off() < 0.4;
      };
      const [ox, oz] = at(0, s.D / 2 + 2.4);
      g.player.teleport(new T.Vector3(ox, heightAt(ox, oz) + 0.3, oz));
      g.stepSim(10);
      const shut = !go(0, s.D / 2 - 1.2, 70);
      go(0, s.D / 2 + 1.2, 80);
      const door = g.realm.overworldInteractables.find((i: any) => { const [x, z] = at(0, s.D / 2 + 0.2); return Math.hypot(i.pos.x - x, i.pos.z - z) < 0.05 && i.label() === 'Open the door'; });
      const prompted = !!door?.enabled() && door.pos.distanceTo(g.player.pos) < door.radius + 0.6;
      door?.action();
      for (let t = performance.now(); performance.now() - t < 60_000 * slow && !(p.home?.ready && H.doors.leaves[p.leaves[0]].want); await nap(20)) H.update(0.03, night);
      for (let i = 0; i < 60; i++) H.update(0.03, night);
      const inside = go(0, s.D / 2 - 1.3), y = you().y;
      H.update(0.03, night);
      const out: Record<string, unknown> = { shut, prompted, inside, level: Math.abs(y) < 0.1, roof: H.indoors(g.player.pos), here: H.here === p.home, world: g.realm.mode };
      if (s.floors > 1 && id < 200) {
        const side = H.places.length && s.lot.reverse ? -1 : (s.lot.flue?.[0] ?? 1) > 0 ? -1 : 1, w = S.stairWell(s), x = side * (s.W / 2 - w.w / 2), foot = S.stairFoot(s);
        go(x, foot + 0.1);
        out.up = go(x, w.z0 - 0.55, 220) && you().y > 2.7;
        go(x, foot + 0.1, 220);
        out.down = Math.abs(you().y) < 0.35;
        go(0, s.D / 2 - 1.3);
      }
      out.left = go(0, s.D / 2 + 2, 200) && !H.indoors(g.player.pos);
      return out;
    };
    const res = { bakery: await visit(0), farm: await visit(3), guild: await visit(200), abbey: await visit(210), mill: await visit(220) };
    g.pause(false);
    g.sleep(false);
    return res;
  }, SLOW);
  const way = { shut: true, prompted: true, inside: true, level: true, roof: true, here: true, world: 'overworld', left: true };
  expect(res).toEqual({ bakery: { ...way, up: true, down: true }, farm: way, guild: way, abbey: way, mill: way });
  expect(game.errors).toEqual([]);
});
