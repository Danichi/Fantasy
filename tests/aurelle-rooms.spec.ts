import { test, expect } from './fixtures';

// Every room of Port Aurelle (world/rooms/aurelle.ts): built by the new kit, and
// everything in it can be walked to from the door.

test('every room of Port Aurelle is planned, and all of it can be reached on foot', async ({ game }) => {
  const { page } = game;
  const rooms = await page.evaluate(async () => {
    const g = window.__game, wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const door = g.doors.find((d: { name?: string }) => d.name?.includes('Salty Anchor'));
    g.realm.overworldInteractables.find((x: { pos: { x: number; z: number }; label: () => string }) => Math.hypot(x.pos.x - door.pos.x, x.pos.z - door.pos.z) < 0.4 && /^Enter/.test(x.label())).action();
    await wait(50);
    while (g.realm.busy) await wait(50);
    const Interior = g.realm.interior.constructor, mats = g.realm.interior.m, own = g.realm.interior, out = [];
    const near = g.doors.filter((d: { pos: { x: number; z: number } }) => Math.hypot(d.pos.x - door.pos.x, d.pos.z - door.pos.z) < 700);
    const seen = new Set();
    for (const d of near) {
      const key = `${d.name} ${d.kind} ${d.spec.w} ${d.spec.d}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const it = new Interior({ ...d, kind: d.kind ?? 'home' }, d.kind ?? 'home', new g.THREE.Scene(), mats, () => {});
      // Where a person of ordinary width can stand, a quarter of a metre at a time.
      const S = 0.25, nx = Math.ceil(it.W / S), nz = Math.ceil(it.D / S), free = new Uint8Array(nx * nz).fill(1), T = g.THREE;
      const boxes = it.colliders.filter((c: { shape: { type: number } }) => c.shape.type === 1).map((c: { translation(): never; rotation(): never; halfExtents(): never }) => ({ t: new T.Vector3().copy(c.translation()), q: new T.Quaternion().copy(c.rotation()).invert(), h: new T.Vector3().copy(c.halfExtents()) }));
      const p = new T.Vector3();
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) for (const y of [0.55, 1.1, 1.5]) for (const b of boxes) {
        p.set(-40000 + (i + 0.5) * S - it.W / 2, y, (j + 0.5) * S - it.D / 2).sub(b.t).applyQuaternion(b.q);
        const dx = Math.max(0, Math.abs(p.x) - b.h.x), dy = Math.max(0, Math.abs(p.y) - b.h.y), dz = Math.max(0, Math.abs(p.z) - b.h.z);
        if (dx * dx + dz * dz < 0.27 * 0.27 && dy < 0.05) { free[i + nx * j] = 0; break; }
      }
      const at = (v: { x: number; z: number }) => [Math.floor((v.x + 40000 + it.W / 2) / S), Math.floor((v.z + it.D / 2) / S)];
      const [si, sj] = at(it.spawn), been = new Uint8Array(nx * nz), todo = [[si, sj]];
      been[si + nx * sj] = free[si + nx * sj];
      if (been[si + nx * sj]) while (todo.length) {
        const [i, j] = todo.pop()!;
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = i + a, v = j + b; if (u >= 0 && v >= 0 && u < nx && v < nz && free[u + nx * v] && !been[u + nx * v]) { been[u + nx * v] = 1; todo.push([u, v]); } }
      }
      const reach = (v: { x: number; z: number }, r: number) => { for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) if (been[i + nx * j] && Math.hypot(-40000 + (i + 0.5) * S - it.W / 2 - v.x, (j + 0.5) * S - it.D / 2 - v.z) < r) return true; return false; };
      const far: string[] = [];
      for (const q of it.interactables) if (q.pos.y < 1.5 && !reach(q.pos, q.radius)) far.push(q.label());
      if (it.keeperSpot && it.keeperSpot.pos.y < 1 && !reach(it.keeperSpot.pos, 2.4)) far.push('the keeper');
      for (const [name, q] of Object.entries(it.spots) as [string, { pos: { x: number; y: number; z: number } }][]) if (q.pos.y < 1 && !reach(q.pos, 1.6)) far.push(`spot ${name}`);
      out.push({ key, planned: !!it.light, exit: /Leave|Climb/.test(it.interactables[0].label()), stands: !!free[si + nx * sj], room: been.reduce((a: number, b: number) => a + b, 0) * S * S, far });
      it.dispose();
    }
    void own;
    return out;
  });
  console.log(rooms.map((r) => `${r.key}: ${r.planned ? '' : 'OLD '}${r.stands ? '' : 'STUCK '}${r.room.toFixed(0)} m2 ${r.far.join(', ')}`).join('\n'));
  expect(rooms.length).toBeGreaterThan(25);
  expect(rooms.filter((r) => !r.planned || !r.exit || !r.stands || r.far.length)).toEqual([]);
});
