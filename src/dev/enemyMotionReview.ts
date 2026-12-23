import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { physics } from '../physics/physics';
import { FX } from '../fx/particles';
import { combat, peekCombat } from '../combat/core';
import { director, MOVESETS, type MoveDef } from '../combat/ai';
import type { Target, IncomingAttack } from '../combat/targets';
import type { Player } from '../player/player';
import { Wolf } from '../creatures/wolf/wolf';
import { Boar } from '../creatures/boar/boar';
import { Spider } from '../creatures/spider/spider';
import { Bat } from '../creatures/bat/bat';
import { prepareCreature } from '../creatures/geometryStore';
import { creatureView } from '../creatures/view';
import { playerFoe } from '../creatures/foes';
import { OrcMob } from '../enemies/orcMob';
import { OrcWarlord } from '../enemies/orc';
import { Beast } from '../enemies/beast';

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const choice = el<HTMLSelectElement>('enemy'), move = el<HTMLSelectElement>('move');
const response = el<HTMLSelectElement>('response'), speed = el<HTMLSelectElement>('speed');
const phase = el('phase'), status = el('status'), skeleton = el<HTMLInputElement>('skeleton');
type Opponent = Target & { yaw: number; update(dt: number, player: Player): void; dispose(): void; present?(alpha: number, dt: number, p: Player): void };

async function start() {
  await physics.init();
  physics.addBox(new THREE.Vector3(0, -0.25, 0), new THREE.Vector3(30, 0.25, 30));
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; document.body.prepend(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x26363d);
  scene.add(new THREE.HemisphereLight(0xe5f0fa, 0x9a8c75, 2.5));
  const sun = new THREE.DirectionalLight(0xffe7bd, 3); sun.position.set(-4, 9, 6); sun.castShadow = true; scene.add(sun);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: 0x506a62, roughness: 0.95 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor, new THREE.GridHelper(60, 60, 0x9aaf9a, 0x607a70));
  const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.05, 100); camera.position.set(7, 4.5, 8);
  const orbit = new OrbitControls(camera, renderer.domElement); orbit.target.set(0, 0.8, 0); orbit.update();
  const fx = new FX(scene, () => 0);
  const marker = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 1, 4, 12), new THREE.MeshStandardMaterial({ color: 0xe1c27e, transparent: true, opacity: 0.65, roughness: 0.45 }));
  marker.castShadow = true; scene.add(marker);
  const lane = new THREE.ArrowHelper(new THREE.Vector3(0, 0, 1), new THREE.Vector3(), 3, 0x93d9e8, 0.3, 0.15); lane.visible = false; scene.add(lane);
  let hits = 0, damage = 0, parries = 0, time = 0, loading = false, paused = false, dodged = false;
  let enemy: Opponent | null = null, helper: THREE.SkeletonHelper | null = null;
  const target = {
    pos: new THREE.Vector3(0, 0, 1.8), center: new THREE.Vector3(0, 0.9, 1.8), vel: new THREE.Vector3(),
    hp: 1000, maxHp: 1000, dead: false, act: null, blocking: false, grounded: true, yaw: Math.PI,
    receiveAttack(att: IncomingAttack) {
      if (response.value === 'parry' && att.parryable) { parries++; att.onParried?.(); return 'parried'; }
      hits++; damage += att.damage; return 'hit';
    },
  };
  const player = target as unknown as Player;
  const keys = new Set<string>();
  addEventListener('keydown', (e) => { if (!['SELECT', 'INPUT', 'BUTTON'].includes((e.target as HTMLElement)?.tagName)) keys.add(e.code); });
  addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => keys.clear());

  async function reset() {
    if (loading) return;
    loading = true; status.textContent = 'Preparing opponent…';
    if (enemy) { combat.cancel(enemy); director.release(enemy); enemy.dispose(); } enemy = null; helper?.removeFromParent(); helper = null;
    hits = damage = parries = time = 0; dodged = false;
    target.pos.set(0, 0, choice.value === 'warlord' && ['bow', 'still', 'earth', 'slam'].includes(move.value) ? (move.value === 'bow' ? 9 : 5) : 1.8);
    target.center.copy(target.pos).y += 0.9; target.vel.set(0, 0, 0);
    const at = new THREE.Vector3(0, 0.03, -1.2), kind = choice.value;
    const gap = Math.abs(target.pos.z - at.z);
    orbit.target.set(0, 0.9, (target.pos.z + at.z) * 0.5);
    camera.position.copy(orbit.target).add(new THREE.Vector3(6 + gap * 0.3, 3.7 + gap * 0.12, 7 + gap * 0.3));
    orbit.update();
    if (['wolf', 'alpha', 'boar', 'spider', 'bat'].includes(kind)) await prepareCreature(kind === 'alpha' ? 'wolf' : kind);
    if (kind === 'wolf' || kind === 'alpha') {
      const w = new Wolf(at, 4, scene, fx, { leader: kind === 'alpha', size: kind === 'alpha' ? 1.3 : 1 });
      w.groundAt = () => 0; w.yaw = 0; w.pack.howled = true;
      // Development controls exercise the real state machine, not a parallel animation demo.
      const control = w as unknown as { foe: ReturnType<typeof playerFoe>; biting: boolean; setMode(mode: string, len: number): void };
      control.foe = playerFoe(player); control.setMode('snarl', 0.72); control.biting = true; w.pack.biting = 1;
      enemy = w;
    } else if (kind === 'orc') {
      const o = new OrcMob(at, scene, fx); await o.ready; o.yaw = 0;
      const control = o.brain as unknown as { start(m: MoveDef): void };
      control.start(MOVESETS.orc.find((m) => m.id === (move.value === 'heavy' ? 'delayed' : 'cut'))!); enemy = o;
    } else if (kind === 'warlord') {
      const o = await OrcWarlord.create(at, 0, scene, fx);
      if (move.value === 'bow') o.hp = o.maxHp * 0.24;
      (o as unknown as { startMove(name: string, p: Player): void }).startMove(move.value === 'heavy' ? 'held' : move.value === 'standard' ? 'combo' : move.value, player); enemy = o;
    } else if (kind === 'boar') {
      const o = new Boar(at, 4, scene, fx, { size: 1 }); o.groundAt = () => 0; o.yaw = 0;
      Object.assign(o, { angry: true }); (o as unknown as { setMode(m: string, t: number): void }).setMode('gore', 1.25); enemy = o;
    } else if (kind === 'spider') {
      const o = new Spider(at, 4, scene, fx); o.groundAt = () => 0; o.yaw = 0;
      Object.assign(o, { angry: true }); (o as unknown as { setMode(m: string, t: number): void }).setMode('crouch', 0.75); enemy = o;
    } else if (kind === 'bat') {
      const o = new Bat(at, 4, scene, fx); o.groundAt = () => 0; o.yaw = 0;
      Object.assign(o, { angry: true, diveAim: target.center.clone() }); (o as unknown as { setMode(m: string, t: number): void }).setMode('brace', 0.65); enemy = o;
    } else {
      const o = new Beast(kind === 'magma' ? 'magma' : 'green', at, scene, fx); await o.ready; o.yaw = 0;
      (o as unknown as { setState(m: string): void }).setState('attack'); enemy = o;
    }
    const visual = enemy as unknown as { look?: { root: THREE.Object3D; gait?: { reset(root: THREE.Object3D, ground: (x: number, z: number) => number): void } }; char?: { root: THREE.Object3D }; group?: THREE.Object3D };
    const root = visual.look?.root ?? visual.char?.root ?? visual.group;
    if (visual.look?.gait) { visual.look.root.position.copy(enemy.position); visual.look.root.rotation.y = enemy.yaw; visual.look.gait.reset(visual.look.root, () => 0); }
    if (root) { helper = new THREE.SkeletonHelper(root); scene.add(helper); }
    loading = false; status.textContent = 'Ready · WASD moves the target';
  }

  function step(dt = 1 / 60) {
    if (loading || !enemy) return;
    time += dt;
    const read = peekCombat(enemy)?.read;
    if (response.value === 'dodge' && !dodged && (read?.phase === 'commit' || read?.phase === 'windup' && read.left <= 0.24)) { target.pos.x += 2.2; dodged = true; }
    target.vel.set((+keys.has('KeyD') - +keys.has('KeyA')) * 4, 0, (+keys.has('KeyS') - +keys.has('KeyW')) * 4);
    target.pos.addScaledVector(target.vel, dt); target.center.copy(target.pos).y += 0.9;
    creatureView.camera = camera.position; creatureView.player = player; creatureView.night = true;
    combat.tick(dt); director.tick(dt, player); enemy.update(dt, player); enemy.present?.(1, dt, player); physics.step(dt);
    fx.update(dt, innerHeight, camera.fov);
    marker.position.copy(target.center);
    const current = peekCombat(enemy)?.read;
    phase.textContent = current ? ({ windup: 'Prepare', commit: 'Committed', active: 'Strike', recovery: 'Recovery' })[current.phase] : 'Moving / reset';
    status.textContent = `${time.toFixed(2)} s · ${hits} contacts · ${Math.round(damage)} damage · ${parries} parries`;
    lane.visible = !!current && current.phase !== 'windup';
    lane.position.copy(enemy.position).y += 0.08;
    lane.setDirection(new THREE.Vector3(Math.sin(enemy.yaw), 0, Math.cos(enemy.yaw)));
    if (helper) helper.visible = skeleton.checked;
  }
  const api = { step, reset, get enemy() { return enemy; }, player, get stats() { return { hits, damage, parries, time }; }, setPaused(value: boolean) { paused = value; } };
  (window as unknown as { __enemyReview: typeof api }).__enemyReview = api;
  for (const input of [choice, move, response]) input.addEventListener('change', () => void reset());
  el('retry').onclick = () => void reset();
  el('pause').onclick = () => { paused = !paused; el('pause').textContent = paused ? 'Resume' : 'Pause'; };
  el('step').onclick = () => { paused = true; el('pause').textContent = 'Resume'; step(); };
  addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
  await reset();
  let last = performance.now(), accumulator = 0;
  renderer.setAnimationLoop((now) => {
    const elapsed = Math.min(0.1, (now - last) / 1000); last = now;
    if (!paused && !loading) { accumulator += elapsed * Number(speed.value); while (accumulator >= 1 / 60) { step(); accumulator -= 1 / 60; } }
    renderer.render(scene, camera);
  });
}
if (!new URLSearchParams(location.search).has('unit')) start().catch((e) => { status.textContent = String(e); console.error(e); });
export { THREE };
