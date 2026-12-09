import { test, expect } from '@playwright/test';

test('upper-body guards preserve UE and Mixamo leg motion; missing directions retain a gait', async ({ page }) => {
  await page.goto('/tools/motion-review.html?unit');
  const result = await page.evaluate(async () => {
    const T = (await import('/src/dev/motionReview.ts')).THREE;
    const { Character } = await import('/src/player/character.ts');
    const { Animator } = await import('/src/player/animator.ts');
    const { lowerBodyMask } = await import('/src/anim/humanoid.ts');
    return ['ue', 'mixamo'].map((family) => {
      const c = new Character(); c.model = new T.Group(); c.visual.add(c.model); c.root.add(c.visual);
      c.root.position.y = family === 'ue' ? 20 : 0;
      const names = family === 'ue' ? ['pelvis', 'thigh_l', 'calf_l', 'foot_l', 'spine_01'] : ['mixamorigHips', 'mixamorigLeftUpLeg', 'mixamorigLeftLeg', 'mixamorigLeftFoot', 'mixamorigSpine'];
      const b = names.map((name) => { const n = new T.Bone(); n.name = name; c.bones.set(name, n); return n; });
      c.model.add(b[0]); b[0].position.y = 1; b[0].add(b[1], b[4]); b[1].add(b[2]); b[2].add(b[3]);
      b[1].position.x = 0.15; b[2].position.y = b[3].position.y = -0.45;
      const helper = new T.Bone(); helper.name = 'leg_twist_helper'; b[2].add(helper); c.bones.set(helper.name, helper);
      c.mixer = new T.AnimationMixer(c.model);
      const rotation = (name: string, angle: number) => new T.QuaternionKeyframeTrack(`${name}.quaternion`, [0, 0.5, 1], [0, 0, 0, 1, Math.sin(angle / 2), 0, 0, Math.cos(angle / 2), 0, 0, 0, 1]);
      for (const key of ['idle', 'walk', 'run', 'block_idle', 'block_hit']) {
        const guard = key.startsWith('block');
        if (key === 'walk' || key === 'run') c.clipInfo.set(key, { file: '', speedRatio: key === 'walk' ? 1.5 : 4.2 });
        c.clips.set(key, new T.AnimationClip(key, 1, [rotation(names[1], guard || key === 'idle' ? 0 : 0.65), rotation(names[4], guard ? 0.7 : 0), new T.VectorKeyframeTrack(`${names[0]}.position`, [0, 0.5, 1], [0, 1, 0, 0, guard ? 1 : 1.08, 0, 0, 1, 0])]));
      }
      const a = new Animator(c), input = { local: { x: 0, z: 1.5 }, grounded: true };
      a.update(0.01, { ...input, local: { x: 0, z: 0 } });
      a.setUpper('block_idle', true, 0.5); a.setUpper('block_hit', true, 0.5);
      for (let i = 0; i < 25; i++) a.update(1 / 60, input);
      const guardedLeg = b[1].quaternion.angleTo(new T.Quaternion());
      const guardWeights = [...(a as any).upper.values()].reduce((sum: number, s: any) => sum + s.action.getEffectiveWeight(), 0);
      const mask = lowerBodyMask(c.bones);
      // Keep locomotion in the legs even when a full action permits movement.
      a.setFull('block_idle', 0.5); a.mobility = 1;
      for (let i = 0; i < 20; i++) a.update(1 / 60, input);
      const mobileLeg = b[1].quaternion.angleTo(new T.Quaternion());
      a.setFull(null, 0); a.setUpper('block_idle', false, 0); a.setUpper('block_hit', false, 0);
      for (let i = 0; i < 90; i++) a.update(1 / 60, { local: { x: 0, z: -2 }, grounded: true });
      return { family, guardedLeg, mobileLeg, guardWeights, phase: a.locoPhase, helperMasked: mask('leg_twist_helper.quaternion'), spineMasked: mask(`${names[4]}.quaternion`), legWeight: (a as any).loco.reduce((sum: number, l: any) => sum + l.lower.getEffectiveWeight(), 0) };
    });
  });
  expect(result[0].phase).toBeCloseTo(result[1].phase, 6); // World elevation must not change gait speed.
  for (const r of result) {
    expect(r.guardedLeg, r.family).toBeGreaterThan(0.15);
    expect(r.mobileLeg, r.family).toBeGreaterThan(0.15);
    expect(r.guardWeights).toBeCloseTo(1, 6);
    expect(r.helperMasked).toBe(true); expect(r.spineMasked).toBe(false);
    expect(r.legWeight).toBeGreaterThan(0.99);
  }
});

test('limb solving reaches targets with stable poles and respects both reach limits at different scales', async ({ page }) => {
  await page.goto('/tools/motion-review.html?unit');
  const results = await page.evaluate(async () => {
    const T = (await import('/src/dev/motionReview.ts')).THREE; const { twoBoneIK, basisQuat } = await import('/src/player/ik.ts');
    return [0.5, 1, 3].flatMap((scale) => [[0.4, -0.6, 0.2], [0, 0, 0], [0, -10, 0], [0, -0.6, 0]].map((xyz) => {
      const root = new T.Group(); root.scale.setScalar(scale);
      const upper = new T.Bone(), lower = new T.Bone(), end = new T.Bone(); root.add(upper); upper.add(lower); lower.add(end);
      lower.position.y = -0.6; end.position.y = -0.4; root.updateMatrixWorld(true);
      const target = new T.Vector3(...xyz).multiplyScalar(scale), pole = new T.Vector3(0, -2, 0).multiplyScalar(scale);
      twoBoneIK(upper, lower, end, target, pole);
      const a = upper.getWorldPosition(new T.Vector3()), b = lower.getWorldPosition(new T.Vector3()), c = end.getWorldPosition(new T.Vector3());
      const frame = basisQuat(new T.Vector3(0, 0, 1), new T.Vector3(0, 0, 1));
      const frameValid = [...frame].every(Number.isFinite) && Math.abs(frame.length() - 1) < 1e-6
        && new T.Vector3(0, 1, 0).applyQuaternion(frame).distanceTo(new T.Vector3(0, 0, 1)) < 1e-6;
      return { frameValid, scale, distance: c.distanceTo(target) / scale, targetDistance: target.length() / scale, reach: c.length() / scale, upper: a.distanceTo(b) / scale, lower: b.distanceTo(c) / scale, finite: [...upper.quaternion, ...lower.quaternion, ...c].every(Number.isFinite) };
    }));
  });
  for (const r of results) {
    expect(r.finite).toBe(true); expect(r.frameValid).toBe(true); expect(r.upper).toBeCloseTo(0.6, 5); expect(r.lower).toBeCloseTo(0.4, 5);
    if (r.targetDistance > 0.2 && r.targetDistance < 1) expect(r.distance).toBeLessThan(0.001);
    expect(r.reach).toBeGreaterThanOrEqual(0.199); expect(r.reach).toBeLessThanOrEqual(1.001);
  }
});

test('ground contact follows a cross-slope, scales in world metres and never accumulates on a held pose', async ({ page }) => {
  await page.goto('/tools/motion-review.html?unit');
  const results = await page.evaluate(async () => {
    const T = (await import('/src/dev/motionReview.ts')).THREE;
    const { HumanoidGrounding } = await import('/src/anim/grounding.ts');
    const { PoseBuffer } = await import('/src/anim/poseBuffer.ts');
    return [0.6, 1, 2.5].map((scale) => {
      const root = new T.Group(); root.scale.setScalar(scale);
      const hips = new T.Bone(); hips.name = 'Hips'; hips.position.y = 1; root.add(hips);
      const bones = new Map<string, any>([['Hips', hips]]);
      for (const [side, sign] of [['Left', 1], ['Right', -1]] as const) {
        const up = new T.Bone(), knee = new T.Bone(), foot = new T.Bone();
        up.position.x = sign * 0.18; knee.position.set(0, -0.45, 0.05); foot.position.set(0, -0.45, -0.05);
        hips.add(up); up.add(knee); knee.add(foot);
        bones.set(side + 'UpLeg', up); bones.set(side + 'Leg', knee); bones.set(side + 'Foot', foot);
      }
      const parent = new T.Group(); parent.add(root);
      const pose = new PoseBuffer(bones.values()), ground = new HumanoidGrounding({ root, bone: (name) => bones.get(name) });
      // A moving actor parent must be refreshed before the solver reads its children.
      parent.position.set(10, 2, -4); parent.rotation.y = 0.6;
      const height = (x: number, z: number) => 2 + (x - 10) * 0.3 + (z + 4) * 0.18;
      let initial: number[] = [], worst = 0;
      for (let i = 0; i < 120; i++) {
        pose.restore(); root.updateMatrixWorld(true); ground.plantFeet(height, 1, 0, 0, i === 0 ? 1 / 60 : 0); root.updateMatrixWorld(true);
        const values = [...bones.values()].flatMap((b) => [...b.position, ...b.quaternion]);
        if (!i) initial = values; else worst = Math.max(worst, ...values.map((v, j) => Math.abs(v - initial[j])));
      }
      const errors = ['LeftFoot', 'RightFoot'].map((name) => { const p = bones.get(name).getWorldPosition(new T.Vector3()); return Math.abs((p.y - height(p.x, p.z)) / scale - 0.1); });
      const hipY = (hips.getWorldPosition(new T.Vector3()).y - 2) / scale;
      pose.restore(); parent.position.set(0, 0, 0); parent.rotation.y = 0; ground.releaseFeet();
      ground.plantFeet((_x, z) => z * 0.2, 1, 0, 0, 1 / 60);
      const slopeAngle = bones.get('LeftFoot').getWorldQuaternion(new T.Quaternion()).angleTo(new T.Quaternion());
      pose.restore(); ground.releaseFeet(); ground.plantFeet(() => 0, 1, 0, 1, 1 / 60);
      pose.restore(); root.position.x = 0.1; root.updateWorldMatrix(true, true);
      const animatedX = bones.get('LeftFoot').getWorldPosition(new T.Vector3()).x;
      ground.plantFeet(() => 0, 0.2, 0, 1, 1 / 60);
      const fadingLock = Math.abs(bones.get('LeftFoot').getWorldPosition(new T.Vector3()).x - animatedX);
      return { scale, worst, errors, hipY, slopeAngle, fadingLock };
    });
  });
  for (const r of results) {
    expect(r.worst).toBeLessThan(1e-8); expect(Math.max(...r.errors)).toBeLessThan(0.015);
    expect(r.hipY).toBeCloseTo(results[1].hipY, 5);
    expect(r.slopeAngle).toBeGreaterThan(0.15); expect(r.fadingLock).toBeLessThan(0.025);
  }
});

test('real player, orc and villager rigs stay finite through the workshop scenarios', async ({ page }, info) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('favicon')) errors.push(m.text()); });
  await page.goto('/tools/motion-review.html');
  await page.waitForFunction(() => (window as any).__motionReview?.actors.length === 3, null, { timeout: 120_000 });
  const result = await page.evaluate(() => {
    const api = (window as any).__motionReview; api.setPaused(true);
    const result: { mode: string; finite: boolean; drift: number; sway: number }[] = [];
    for (const mode of ['walk', 'run', 'strafe', 'guard', 'attack', 'turn', 'reach']) {
      (document.getElementById('mode') as HTMLSelectElement).value = mode;
      (document.getElementById('slope') as HTMLInputElement).checked = true;
      let sway = 0;
      api.reset(); for (let i = 0; i < (mode === 'turn' ? 600 : 90); i++) {
        api.frame(1 / 60, false);
        const a = api.actors[0], hip = a.bones.get('Hips');
        const p = a.root.worldToLocal(hip.getWorldPosition(a.root.position.clone()));
        sway = Math.max(sway, Math.abs(p.x));
      }
      const values = () => api.actors.flatMap((a: any) => [...new Set(a.bones.values())].flatMap((b: any) => [...b.position, ...b.quaternion]));
      const initial = values(); api.frame(0); const held = values();
      result.push({ mode, sway, finite: held.every(Number.isFinite), drift: Math.max(...held.map((v: number, i: number) => Math.abs(v - initial[i]))) });
    }
    (document.getElementById('mode') as HTMLSelectElement).value = 'guard'; api.reset(); api.frame(0.25);
    return result;
  });
  await page.screenshot({ path: info.outputPath('motion-workshop.png') });
  console.log('real rig held-pose checks', result);
  for (const r of result) {
    expect(r.finite, r.mode).toBe(true); expect(r.drift, r.mode).toBeLessThan(1e-5);
    if (['walk', 'run', 'guard'].includes(r.mode)) expect(r.sway, r.mode).toBeLessThan(0.03);
  }
  expect(errors).toEqual([]);
});
