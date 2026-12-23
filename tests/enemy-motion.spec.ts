import { test, expect } from '@playwright/test';

test('attack commitment fixes a lane at every update rate and clip phases advance continuously', async ({ page }) => {
  await page.goto('/tools/enemy-motion.html?unit');
  const result = await page.evaluate(async () => {
    const T = (await import('/src/dev/enemyMotionReview.ts')).THREE;
    const M = await import('/src/combat/enemyMotion.ts');
    return [30, 60, 120].map((fps) => {
      const timing = M.WOLF_BITE, dt = 1 / fps;
      let yaw = 0, committed: number | null = null, maxAfter = 0, maxStep = 0;
      const phases = new Set<string>();
      for (let i = 0; i < fps * 2; i++) {
        const t = i / fps, f = M.enemyAttackFrame(t, timing); phases.add(f.phase);
        const next = M.turnBeforeStrike(yaw, t < timing.windup ? 0.7 : -2, t, timing.windup, dt);
        maxStep = Math.max(maxStep, Math.abs(next - yaw)); yaw = next;
        if (f.phase !== 'windup' && committed === null) committed = yaw;
        if (committed !== null) maxAfter = Math.max(maxAfter, Math.abs(yaw - committed));
      }
      const mixer = new T.AnimationMixer(new T.Group()), action = mixer.clipAction(new T.AnimationClip('test', 2, []));
      let previous = 0, minDelta = 0;
      for (let i = 0; i < 150; i++) {
        M.stageEnemyClip(action, M.enemyAttackFrame(i / 100, timing));
        minDelta = Math.min(minDelta, action.time - previous); previous = action.time;
      }
      return { fps, maxAfter, maxStep, phases: [...phases], minDelta, zero: M.turnBeforeStrike(yaw, 2, 0, 1, 0), yaw };
    });
  });
  for (const r of result) {
    expect(r.phases).toEqual(['windup', 'commit', 'active', 'recovery']);
    expect(r.maxAfter).toBeLessThan(1e-9); expect(r.maxStep).toBeLessThanOrEqual(3.2 / r.fps + 1e-9);
    expect(r.minDelta).toBeGreaterThanOrEqual(0); expect(r.zero).toBe(r.yaw);
  }
});

test('quadruped paws reach the ground at small, normal and alpha sizes without stretching or paused-pose drift', async ({ page }) => {
  await page.goto('/tools/enemy-motion.html?unit');
  const result = await page.evaluate(async () => {
    const T = (await import('/src/dev/enemyMotionReview.ts')).THREE;
    const { WOLF_RIG } = await import('/src/creatures/wolf/model.ts');
    const { Gait } = await import('/src/creatures/kit/gait.ts');
    return [0.65, 1, 2.6].map((scale) => {
      const rig = WOLF_RIG.make(), root = new T.Group(); root.add(rig.root); root.scale.setScalar(scale);
      const legs = [
        { bones: ['fLs', 'fLe', 'fLw', 'fLt'], bend: [0, 0, -1], walk: 0.25, trot: 0, run: 0.55 },
        { bones: ['fRs', 'fRe', 'fRw', 'fRt'], bend: [0, 0, -1], walk: 0.75, trot: 0.5, run: 0.65 },
        { bones: ['hLh', 'hLk', 'hLa', 'hLt'], bend: [0, 0, 1], walk: 0, trot: 0.5, run: 0 },
        { bones: ['hRh', 'hRk', 'hRa', 'hRt'], bend: [0, 0, 1], walk: 0.5, trot: 0, run: 0.1 },
      ];
      const gait = new Gait(rig.bones, legs as any, { stride: 0.55 * scale, lift: 0.08 * scale, trotAt: 1.8 * scale, runAt: 4.8 * scale });
      gait.reset(root, () => 0); gait.update(1 / 60, root, new T.Vector3(), () => 0);
      const restError = Math.max(...gait.feet.map((f: any) => f.toe.getWorldPosition(new T.Vector3()).distanceTo(f.toeAt) / scale));
      for (let i = 0; i < 240; i++) {
        const speed = (i < 80 ? 1.7 : i < 160 ? 5.2 : 0) * scale;
        root.position.z += speed / 60;
        gait.update(1 / 60, root, new T.Vector3(0, 0, speed), () => 0);
      }
      const values = () => Object.values(rig.bones).flatMap((b: any) => [...b.position, ...b.quaternion]);
      const before = values(); for (let i = 0; i < 30; i++) gait.update(0, root, new T.Vector3(), () => 0);
      const held = values(), drift = Math.max(...held.map((v, i) => Math.abs(v - before[i])));
      root.position.x += 15; gait.update(1 / 60, root, new T.Vector3(), () => 0);
      const teleportError = Math.max(...gait.feet.map((f: any) => Math.abs(f.toeAt.x - root.position.x) / scale));
      return { scale, restError, drift, finite: held.every(Number.isFinite), teleportError };
    });
  });
  for (const r of result) { expect(r.restError, `${r.scale}`).toBeLessThan(0.002); expect(r.finite).toBe(true); expect(r.drift).toBeLessThan(1e-8); expect(r.teleportError).toBeLessThan(0.2); }
});

test('the wolf keeps its planted paws still and never snaps a joint, from standing to a full gallop and back', async ({ page }) => {
  await page.goto('/tools/enemy-motion.html?unit');
  const r = await page.evaluate(async () => {
    const T = (await import('/src/dev/enemyMotionReview.ts')).THREE;
    const { WolfVisual } = await import('/src/creatures/wolf/visual.ts');
    const { loadWolfScan } = await import('/src/creatures/wolf/scan.ts');
    await loadWolfScan();
    const w = new WolfVisual(), dt = 1 / 60, vel = new T.Vector3(), ground = (x: number, z: number) => Math.sin(x * 0.4) * 0.2 + z * 0.08;
    const last = new Map<any, any>(), turn = new Map<any, number>(), planted = new Map<any, any>();
    let where = "", speed = 0, slide = 0, sink = 0, snap = 0, fastest = 0, finite = true;
    w.gait.reset(w.root, ground);
    for (const [seconds, to] of [[1.5, 0], [2.5, 1.3], [2.5, 3.2], [2.5, 8.2], [2, 0], [1.5, 6], [1.5, 1.3]]) for (let i = 0; i < seconds * 60; i++) {
      speed += Math.max(-0.23, Math.min(0.23, to - speed));
      w.root.rotation.y += Math.sin(i / 40) * 0.6 * dt;
      vel.set(Math.sin(w.root.rotation.y), 0, Math.cos(w.root.rotation.y)).multiplyScalar(speed);
      w.root.position.addScaledVector(vel, dt); w.root.position.y = ground(w.root.position.x, w.root.position.z);
      w.update(dt, vel, ground);
      for (const f of w.gait.feet) {
        const at = f.toe.getWorldPosition(new T.Vector3()), was = planted.get(f);
        // (rolling off the toes at the very end of a step doesn't count, only the paw bearing weight)
        if (!f.swinging && was && Math.abs(f.ahead) < 0.6) { slide = Math.max(slide, at.distanceTo(was)); sink = Math.max(sink, Math.abs(at.y - f.sole - f.planted.y)); }
        if (f.swinging) planted.delete(f); else planted.set(f, at);
      }
      for (const b of Object.values(w.bones) as any[]) {
        const q = b.quaternion.clone(), p = last.get(b); finite &&= q.toArray().every(Number.isFinite);
        if (p) { const d = T.MathUtils.radToDeg(p.angleTo(q)); fastest = Math.max(fastest, d); const jump = Math.abs(d - (turn.get(b) ?? d)); if (jump > snap) { snap = jump; where = `${b.name} at ${speed.toFixed(1)} m/s, second ${i / 60}`; } turn.set(b, d); }
        last.set(b, q);
      }
    }
    w.dispose();
    return { slide, sink, snap, where, fastest, finite, bones: Object.keys(w.bones).length };
  });
  expect(r.finite).toBe(true); expect(r.bones).toBe(35);
  expect(r.slide).toBeLessThan(0.03); expect(r.sink).toBeLessThan(0.05); expect(r.fastest).toBeLessThan(60); expect(r.snap).toBeLessThan(48);
});

test('a real wolf gives preparation, misses a committed sidestep, recovers and releases its pack slot when interrupted', async ({ page }) => {
  await page.goto('/tools/enemy-motion.html');
  await page.waitForFunction(() => (window as any).__enemyReview?.enemy && !document.getElementById('status')!.textContent!.includes('Preparing'), null, { timeout: 120_000 });
  const result = await page.evaluate(async () => {
    const api = (window as any).__enemyReview; api.setPaused(true); await api.reset();
    const { peekCombat } = await import('/src/combat/core.ts');
    const wolf = api.enemy, phases = new Set<string>(); let early = 0, committedYaw: number | null = null, maxTurn = 0;
    for (let i = 0; i < 100; i++) {
      api.step(); const read = peekCombat(wolf)?.read;
      if (i < 35) early = api.stats.hits;
      if (read) phases.add(read.phase);
      if (read?.phase === 'commit' && committedYaw === null) { committedYaw = wolf.yaw; api.player.pos.x = 4; }
      if (committedYaw !== null && read && ['commit', 'active', 'recovery'].includes(read.phase)) maxTurn = Math.max(maxTurn, Math.abs(wolf.yaw - committedYaw));
    }
    const missed = api.stats.hits === 0;
    await api.reset(); const live = api.enemy;
    api.step(); live.onBreak(1); const released = live.pack.biting;
    const cleared = !peekCombat(live)?.read;
    live.dispose(); const disposed = live.pack.biting;
    const T = (await import('/src/dev/enemyMotionReview.ts')).THREE;
    const { physics } = await import('/src/physics/physics.ts');
    const { Wolf } = await import('/src/creatures/wolf/wolf.ts');
    physics.addBox(new T.Vector3(10, 1.8, 0), new T.Vector3(2, 0.2, 2)); physics.step(1 / 60);
    const bridge = new Wolf(new T.Vector3(10, 2, 0), 3, live.scene, live.fx, { size: 1.3 });
    bridge.look.update(1 / 60, new T.Vector3(), bridge.groundAt);
    const support = bridge.groundAt(10, 0);
    const bridgeError = Math.max(...bridge.look.gait.feet.map((f: any) => Math.abs(f.toe.getWorldPosition(new T.Vector3()).y - f.sole * 1.3 - 2)));
    bridge.dispose();
    return { early, phases: [...phases], maxTurn, missed, released, disposed, cleared, support, bridgeError };
  });
  expect(result.early).toBe(0); expect(result.phases).toEqual(expect.arrayContaining(['windup', 'commit', 'active', 'recovery']));
  expect(result.maxTurn).toBeLessThan(1e-8); expect(result.missed).toBe(true); expect(result.released).toBe(0); expect(result.disposed).toBe(0); expect(result.cleared).toBe(true); expect(result.support).toBeCloseTo(2, 5); expect(result.bridgeError).toBeLessThan(0.01);
});

test('orc warrior feet match the capsule floor; war-bow volleys release exactly three committed shots', async ({ page }, info) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/tools/enemy-motion.html');
  await page.waitForFunction(() => (window as any).__enemyReview?.enemy, null, { timeout: 120_000 });
  const result = await page.evaluate(async () => {
    const api = (window as any).__enemyReview; api.setPaused(true);
    (document.getElementById('enemy') as HTMLSelectElement).value = 'orc'; await api.reset();
    for (let i = 0; i < 120; i++) api.step();
    const floor = api.enemy.position.y, rigged = !!api.enemy.char?.meshes.length;
    (document.getElementById('enemy') as HTMLSelectElement).value = 'warlord';
    (document.getElementById('move') as HTMLSelectElement).value = 'bow'; await api.reset();
    const o = api.enemy; let releases = 0, seen = new Set<object>(), lockedYaw = 0, maxTurn = 0;
    const { peekCombat } = await import('/src/combat/core.ts');
    for (let i = 0; i < 480; i++) {
      api.step();
      for (const arrow of o.arrows) if (!seen.has(arrow)) { seen.add(arrow); releases++; }
      const read = peekCombat(o)?.read;
      if (read?.phase === 'commit') { lockedYaw = o.yaw; api.player.pos.x = 3; }
      if (read?.phase === 'active') maxTurn = Math.max(maxTurn, Math.abs(o.yaw - lockedYaw));
      if (o.state !== 'attack') break;
    }
    // Crossing the enrage threshold during a draw must not shorten its tell
    // or turn an already prepared single shot into a volley.
    await api.reset(); const crossing = api.enemy;
    crossing.hp = crossing.maxHp; crossing.startMove('bow', api.player);
    const before = new Set(crossing.arrows); let firstRelease = -1, crossingShots = 0;
    for (let i = 0; i < 260; i++) {
      if (i === 48) crossing.hp = crossing.maxHp * 0.2;
      api.step();
      for (const arrow of crossing.arrows) if (!before.has(arrow)) { before.add(arrow); crossingShots++; if (firstRelease < 0) firstRelease = (i + 1) / 60; }
      if (crossing.state !== 'attack') break;
    }
    return { floor, releases, maxTurn, rigged, firstRelease, crossingShots };
  });
  await page.screenshot({ path: info.outputPath('enemy-workshop.png') });
  expect(result.rigged).toBe(true); expect(Math.abs(result.floor)).toBeLessThan(0.1); expect(result.releases).toBe(3); expect(result.maxTurn).toBeLessThan(0.1);
  // He plants the sword and takes the bow off his back first, then the full draw.
  expect(result.firstRelease).toBeGreaterThanOrEqual(2.48); expect(result.firstRelease).toBeLessThan(2.56); expect(result.crossingShots).toBe(1); expect(errors).toEqual([]);
});

test('Grukk: every move is readable, commits to a lane, and can be answered', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/tools/enemy-motion.html');
  await page.waitForFunction(() => (window as any).__enemyReview?.enemy, null, { timeout: 120_000 });
  const r = await page.evaluate(async () => {
    const api = (window as any).__enemyReview; api.setPaused(true);
    (document.getElementById('enemy') as HTMLSelectElement).value = 'warlord'; await api.reset();
    const { peekCombat } = await import('/src/combat/core.ts');
    const { GRUKK_MOVES } = await import('/src/enemies/warMoves.ts');
    const o = api.enemy, p = api.player;
    const place = (dist: number, side = 0) => { const s = Math.sin(o.yaw), c = Math.cos(o.yaw); p.pos.set(o.position.x + s * dist + c * side, 0, o.position.z + c * dist - s * side); p.center.copy(p.pos).setY(0.9); };
    const rows: any[] = [];
    const go = (id: string, dist: number, sidestep: boolean) => {
      o.stopMove(); o.setState('chase'); o.cooldown = 99; o.vel.set(0, 0, 0); o.clearShots(); o.placeBody(p.pos.clone().set(0, 0.02, 0)); api.step(); o.stopMove(); o.yaw = 0; place(dist);
      const before = api.stats.hits; o.startMove(id, p);
      let first = -1, yaw: number | null = null, turn = 0, low = 9;
      for (let i = 0; i < 330 && o.state === 'attack' && o.move?.id === id; i++) {
        api.step(); const read = peekCombat(o)?.read;
        if (read?.phase === 'active' && first < 0) first = (i + 1) / 60;
        if (read && read.blow === 1 && read.phase === 'commit' && yaw === null) { yaw = o.yaw; if (sidestep) place(dist, 4.5); }
        if (yaw !== null && first < 0) turn = Math.max(turn, Math.abs(o.yaw - yaw));
        low = Math.min(low, o.position.y);
      }
      return { id, tell: first, turn, low, hits: api.stats.hits - before };
    };
    for (const m of GRUKK_MOVES.filter((m: any) => !m.bow)) {
      const dist = m.id === 'still' ? 6 : m.id === 'earth' ? 7 : m.id === 'slam' ? 7 : 2.6;
      rows.push({ wanted: m.tell, stand: go(m.id, dist, false), step: go(m.id, dist, true) });
    }
    // Reach him while he has the bow out, and he takes the planted sword back through you.
    o.stopMove(); o.setState('chase'); o.cooldown = 99; place(9); o.startMove('bow', p);
    for (let i = 0; i < 100; i++) api.step();
    const planted = o.planted, inGround = o.body.sword.parent !== o.rig.hands.Right.socket; place(3.2); api.step();
    const answer = o.move?.id; for (let i = 0; i < 60; i++) api.step(); const back = !o.planted && o.body.sword.parent === o.rig.hands.Right.socket;
    // Interrupted with the sword in the ground, he still has it afterwards.
    o.stopMove(); o.setState('chase'); o.cooldown = 99; place(9); o.startMove('bow', p); for (let i = 0; i < 90; i++) api.step();
    o.onBreak(3.6); const kept = !o.planted && !o.body.bow.visible && o.state === 'stagger' && o.kneeling;
    // A parry throws him wide.
    o.onBreak(0.01); o.setState('chase'); place(2.6);
    const take = p.receiveAttack; p.receiveAttack = (a: any) => { a.onParried?.(); return 'parried'; };
    o.startMove('cleave', p); for (let i = 0; i < 80 && o.state === 'attack'; i++) api.step();
    const parried = o.state; p.receiveAttack = take;
    return { rows, planted, inGround, answer, back, kept, parried };
  });
  for (const { wanted, stand, step } of r.rows) {
    expect(Math.abs(stand.tell - wanted), `${stand.id} tell`).toBeLessThan(stand.id === 'still' ? 0.42 : 0.08);
    expect(stand.tell, stand.id).toBeGreaterThan(0.55); expect(stand.hits, `${stand.id} lands`).toBeGreaterThan(0);
    expect(step.turn, `${stand.id} turns`).toBeLessThan(1e-6); expect(stand.low, `${stand.id} floor`).toBeGreaterThan(-0.06);
    if (stand.id !== 'slam') expect(step.hits, `${stand.id} sidestepped`).toBe(0);
  }
  expect(r).toMatchObject({ planted: true, inGround: true, answer: 'uproot', back: true, kept: true, parried: 'stagger' });
  expect(errors).toEqual([]);
});

test('the enemy workshop runs the real attack families with visible preparation and finite skeletons', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/tools/enemy-motion.html');
  await page.waitForFunction(() => (window as any).__enemyReview?.enemy, null, { timeout: 120_000 });
  const result = await page.evaluate(async () => {
    const api = (window as any).__enemyReview; api.setPaused(true);
    const rows: { kind: string; early: number; contacts: number; finite: boolean; bones: number }[] = [];
    for (const kind of ['wolf', 'alpha', 'boar', 'spider', 'bat', 'beast', 'magma']) {
      (document.getElementById('enemy') as HTMLSelectElement).value = kind;
      await api.reset();
      let early = 0;
      for (let i = 0; i < 120; i++) { api.step(); if (i === 23) early = api.stats.hits; }
      const a = api.enemy, root = a.look?.root ?? a.char?.root ?? a.group;
      const values: number[] = []; let bones = 0;
      root.traverse((node: any) => { if (node.isBone) { bones++; values.push(...node.position, ...node.quaternion); } });
      rows.push({ kind, early, contacts: api.stats.hits, finite: values.every(Number.isFinite), bones });
    }
    return rows;
  });
  for (const r of result) { expect(r.early, r.kind).toBe(0); expect(r.finite, r.kind).toBe(true); expect(r.bones, r.kind).toBeGreaterThan(3); }
  expect(result.filter((r) => r.contacts > 0).length).toBeGreaterThanOrEqual(4);
  expect(errors).toEqual([]);
});

test('a bat brakes out of natural circling, reaches a standing target and keeps a fixed dive heading', async ({ page }) => {
  await page.goto('/tools/enemy-motion.html?unit');
  const result = await page.evaluate(async () => {
    const T = (await import('/src/dev/enemyMotionReview.ts')).THREE;
    const { physics } = await import('/src/physics/physics.ts'); await physics.init();
    physics.addBox(new T.Vector3(0, -0.25, 0), new T.Vector3(50, 0.25, 50)); physics.step(1 / 60);
    (await import('/src/creatures/geometryStore.ts')).prepareCreatureNow('bat');
    const { Bat } = await import('/src/creatures/bat/bat.ts');
    const { FX } = await import('/src/fx/particles.ts'); const { creatureView } = await import('/src/creatures/view.ts');
    const scene = new T.Scene(), fx = new FX(scene, () => 0); let hits = 0;
    const player = { pos: new T.Vector3(), center: new T.Vector3(0, 0.9, 0), vel: new T.Vector3(), dead: false, receiveAttack: () => { hits++; return 'hit'; } } as any;
    creatureView.night = true; creatureView.player = player;
    const random = Math.random; Math.random = () => 0.5;
    try {
      const bat = new Bat(new T.Vector3(0, 0, 8), 2, scene, fx) as any;
      bat.groundAt = () => 0; bat.angry = true; bat.setMode('harass', 1); bat.diveCd = 0;
      let previous = '', start = new T.Vector3(), heading = 0, drift = 0, turn = 0, dives = 0;
      for (let i = 0; i < 1200; i++) {
        bat.update(1 / 60, player); physics.step(1 / 60);
        if (bat.mode === 'brace') { if (previous !== 'brace') start.copy(bat.position); drift = Math.max(drift, start.distanceTo(bat.position)); }
        if (bat.mode === 'dive') { if (previous !== 'dive') { heading = bat.yaw; dives++; } turn = Math.max(turn, Math.abs(bat.yaw - heading)); }
        previous = bat.mode;
      }
      bat.dispose(); return { hits, drift, turn, dives };
    } finally { Math.random = random; }
  });
  expect(result.dives).toBeGreaterThan(1); expect(result.hits).toBeGreaterThan(0);
  expect(result.drift).toBeLessThan(0.8); expect(result.turn).toBeLessThan(1e-9);
});

test('a natural wolf pack closes the circling distance and threatens a standing target without exceeding two attack slots', async ({ page }) => {
  await page.goto('/tools/enemy-motion.html?unit');
  const result = await page.evaluate(async () => {
    const T = (await import('/src/dev/enemyMotionReview.ts')).THREE;
    const { physics } = await import('/src/physics/physics.ts'); await physics.init();
    physics.addBox(new T.Vector3(0, -0.25, 0), new T.Vector3(50, 0.25, 50)); physics.step(1 / 60);
    (await import('/src/creatures/geometryStore.ts')).prepareCreatureNow('wolf');
    const { Wolf, Pack } = await import('/src/creatures/wolf/wolf.ts');
    const { FX } = await import('/src/fx/particles.ts'); const { playerFoe } = await import('/src/creatures/foes.ts');
    const scene = new T.Scene(), fx = new FX(scene, () => 0), pack = new Pack(); pack.howled = true;
    let hits = 0, peak = 0;
    const player = { pos: new T.Vector3(), center: new T.Vector3(0, 0.9, 0), vel: new T.Vector3(), dead: false, receiveAttack: () => { hits++; return 'hit'; } } as any;
    const wolves = Array.from({ length: 4 }, (_, i) => {
      const at = new T.Vector3(Math.sin(i * Math.PI / 2) * 4.5, 0, Math.cos(i * Math.PI / 2) * 4.5);
      const w = new Wolf(at, 3, scene, fx, { pack, size: 1 }) as any;
      w.groundAt = () => 0; w.yaw = Math.atan2(-at.x, -at.z); w.foe = playerFoe(player); w.biteCd = 0; w.setMode('circle', 1);
      return w;
    });
    for (let i = 0; i < 900; i++) { for (const w of wolves) w.update(1 / 60, player); physics.step(1 / 60); peak = Math.max(peak, pack.biting); }
    wolves.forEach((w) => w.dispose()); return { hits, peak, released: pack.biting };
  });
  expect(result.hits).toBeGreaterThan(1); expect(result.peak).toBe(2); expect(result.released).toBe(0);
});
