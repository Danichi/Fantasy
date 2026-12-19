import { test, expect } from './fixtures';
test('continuous street, doors, garden, gallery and townhouse stairs', async ({ page }) => {
  await page.route('**/walking.html', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<title>walking</title>' }),
  );
  await page.goto('/walking.html');
  const result = await page.evaluate(async () => {
    const { sites, inventory } = await import('/src/world/architecture/lane.ts' as string);
    const { Walker } = await import('/src/world/architecture/walk.ts' as string);
    const { shell } = await import('/src/world/architecture/shell.ts' as string);
    const { detail } = await import('/src/world/architecture/detail.ts' as string);
    const { furnish } = await import('/src/world/architecture/rooms.ts' as string);
    const { Kit, Library, V } = await import('/src/world/architecture/kit.ts' as string);
    const ps = sites(),
      lib = new Library(),
      eye = new V(),
      walk = new Walker(ps, eye);
    const game = inventory({ skipTo() {} });
    const out: number[] = [];
    for (const p of ps.slice(0, 4)) {
      const k = new Kit(lib, p);
      shell(k);
      furnish(k, game.use, []);
      detail(k);
      const c = Math.cos(p.turn),
        s = Math.sin(p.turn);
      const move = (u: number, v: number) => walk.move(u * c + v * s, v * c - u * s);
      const local = () => p.local(eye.x, eye.z);
      eye.set(p.x + (p.d + 1.7) * s, 1.64, p.z + (p.d + 1.7) * c);
      walk.feet = 0;
      const door = p.doors[1];
      if (door) {
        p.doors.slice(1).forEach((d: any) => (d.open = false));
        for (let i = 0; i < 50; i++) p.animate(0.03, eye);
        move(0, -3);
        out.push(local()[1] > p.d ? 1 : 0);
        p.actions[1].use(eye);
        for (let i = 0; i < 50; i++) p.animate(0.03, eye);
      }
      move(0, 3.09 - local()[1]);
      out.push(local()[1]);
      if (p.kind === 'cottage') {
        p.actions[0].use(eye);
        for (let i = 0; i < 50; i++) p.animate(0.03, eye);
        move(0, -9);
        out.push(local()[1]);
        move(0, 13);
        out.push(local()[1]);
      }
      if (p.stairs.length) {
        for (const a of p.stairs) {
          move(a.x - local()[0], 0);
          move(0, -6.18);
          out.push(walk.feet);
          if (a !== p.stairs.at(-1)) {
            move(-local()[0] + 1.5, 0);
            move(0, 6.18);
          }
        }
        if (p.kind === 'inn') {
          move(-local()[0], 0);
          move(0, 7.2);
          p.actions[2].use(eye);
          for (let i = 0; i < 50; i++) p.animate(0.03, eye);
          move(0, 4);
          out.push(local()[1] > p.d + 1 && local()[1] < p.d + 1.4 ? 1 : 0, walk.feet);
          move(0, -3.09 - local()[1]);
          move(p.stairs[0].x - local()[0], 0);
        }
        for (const a of p.stairs.reverse()) {
          move(0, 6.18);
          out.push(walk.feet);
          if (a.y) {
            move(-local()[0] - 1.5, 0);
            move(0, -6.18);
            move(p.stairs[1].x - local()[0], 0);
          }
        }
        move(-local()[0], 0);
        move(0, 4);
        out.push(local()[1]);
      }
    }
    for (const action of ['board', 'trade', 'forge', 'board', 'garden', 'alchemy', 'room', 'rest'])
      game.use(action);
    return { positions: out.map((n) => +n.toFixed(2)), bag: game.bag };
  });
  expect(result.positions).toEqual([
    1, 3.09, -5.91, 7.09, 1, 3.09, 3.35, 6.7, 3.35, 0, 7.09, 3.09, 1, 3.09, 3.35, 1, 3.35, 0, 7.09,
  ]);
  expect(result.bag).toMatchObject({ gold: 13, order: false, draughts: 1, blade: 0, key: false });
});

test('roof skins cover both slopes and planted geometry shares its shadow motion', async ({ page }) => {
  await page.route('**/kit.html', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<title>Kit</title>' }),
  );
  await page.goto('/kit.html');
  const check = await page.evaluate(async () => {
    const { sites } = await import('/src/world/architecture/lane.ts' as string);
    const { shell } = await import('/src/world/architecture/shell.ts' as string);
    const { garden } = await import('/src/world/architecture/garden.ts' as string);
    const { Kit, Library } = await import('/src/world/architecture/kit.ts' as string);
    const plot = sites()[0],
      lib = new Library(),
      kit = new Kit(lib, plot);
    shell(kit);
    garden(kit);
    kit.flush();
    const roofs = plot.root.children.filter(
      (o: any) =>
        o.material === lib.get('thatch') && o.geometry.index && o.geometry.attributes.position.count > 1000,
    );
    const plants = plot.root.children.filter((o: any) =>
      ['leaf', 'bloom', 'sprig'].some((key) => o.material === lib.get(key)),
    );
    return {
      slopes: roofs.map((roof: any) => {
        const { position, normal } = roof.geometry.attributes;
        const heights = Array.from({ length: position.count }, (_, i) => normal.getY(i));
        return Math.min(...heights) > 0 && Math.max(...position.array) > plot.d;
      }),
      moving: plants.length > 0 && plants.every((o: any) => o.customDepthMaterial === lib.plantDepth),
    };
  });
  expect(check).toEqual({ slopes: [true, true], moving: true });
});
