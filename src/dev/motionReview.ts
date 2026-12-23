import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Character } from '../player/character';
import { OrcBody } from '../enemies/orcBody';
import { Animator } from '../player/animator';
import { RigLayer } from '../player/rigLayer';
import { HumanoidMotion } from '../anim/humanoidMotion';
import { buildCharacter } from '../npc/charBuilder';
import { dampAngle } from '../core/math';
import { HERO } from '../npc/heroLook';
import { buildGreatsword } from '../items/weapons/models';

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const mode = el<HTMLSelectElement>('mode'), actor = el<HTMLSelectElement>('actor');
const slope = el<HTMLInputElement>('slope'), contacts = el<HTMLInputElement>('contacts');
const skeleton = el<HTMLInputElement>('skeleton'), speed = el<HTMLSelectElement>('speed');
const status = el('status');
type ReviewActor = { id: string; root: THREE.Object3D; bones: Map<string, THREE.Bone>; animator?: Animator; rig?: RigLayer; motion?: HumanoidMotion; mixer: THREE.AnimationMixer; actions?: Record<string, THREE.AnimationAction> };

async function start() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
  document.body.prepend(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x25343d);
  scene.fog = new THREE.Fog(0x25343d, 18, 45);
  scene.add(new THREE.HemisphereLight(0xdceff7, 0x8b8272, 2));
  const sun = new THREE.DirectionalLight(0xffe7bf, 3.4); sun.position.set(-4, 9, 6); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10 });
  sun.shadow.normalBias = 0.025; scene.add(sun);
  const camera = new THREE.PerspectiveCamera(37, innerWidth / innerHeight, 0.05, 80); camera.position.set(6, 3.5, 10.5);
  const controls = new OrbitControls(camera, renderer.domElement); controls.target.set(0, 1, 0); controls.update();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: 0x546861, roughness: 0.95 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
  const platform = new THREE.Group(); platform.add(floor); platform.add(new THREE.GridHelper(40, 80, 0x80998b, 0x617970)); scene.add(platform);
  const height = (x: number, _z: number) => slope.checked ? x * 0.22 : 0;
  const actors: ReviewActor[] = [];
  const clips = ['idle', 'walk', 'run', 'walk_back', 'run_back', 'strafe_l', 'strafe_r', 'strafe_run_l', 'strafe_run_r', 'block_idle', 'attack_light_1'];
  for (const id of ['hero', 'orc']) {
    const char = new Character();
    const orc = id === 'orc' ? await OrcBody.load('orc') : null;
    await char.load('/assets/character/', { clips, ...(orc ? { kit: { key: 'orc', model: orc.model } } : {}) }, id === 'hero' ? HERO : undefined);
    const animator = new Animator(char); animator.update(0, { local: { x: 0, z: 0 }, grounded: true });
    const rig = new RigLayer(char); rig.setup();
    rig.setCurl('Right', 0.9);
    if (id === 'hero') rig.hands.Right.socket.add(buildGreatsword('iron', { len: 0.9 }));
    scene.add(char.root); actors.push({ id, root: char.root, bones: char.bones, animator, rig, mixer: char.mixer });
  }
  const town = await buildCharacter({ body: 'female', outfit: 'peasant', hair: 'buns', cloth: 0x497c75 }, ['idle', 'walk', 'talk']);
  const actions: Record<string, THREE.AnimationAction> = {};
  for (const a of (town.mixer as unknown as { _actions: THREE.AnimationAction[] })._actions) actions[a.getClip().name] = a;
  actions.idle.play(); town.mixer.update(0);
  scene.add(town.root); actors.push({ id: 'town', ...town, actions, motion: new HumanoidMotion(town) });
  const helpers = actors.map((a) => { const h = new THREE.SkeletonHelper(a.root); scene.add(h); return h; });
  let time = 0, paused = false, townClip = 'idle';
  function reset() {
    time = 0;
    for (const a of actors) { a.rig?.releaseFeet(); a.motion?.reset(); a.animator?.stopAll(); }
  }
  for (const input of [mode, actor, slope, contacts]) input.addEventListener('change', reset);
  function frame(dt: number, render = true) {
    time += dt;
    platform.rotation.z = slope.checked ? Math.atan(0.22) : 0;
    const moving = ['walk', 'run', 'strafe', 'guard', 'attack'].includes(mode.value);
    const frequency = mode.value === 'run' ? 1.6 : 0.5;
    const travel = moving ? Math.sin(time * frequency) * 2.6 : 0;
    const velocity = moving ? Math.cos(time * frequency) * 2.6 * frequency : 0;
    actors.forEach((a, i) => {
      const shown = actor.value === 'all' || actor.value === a.id;
      a.root.visible = shown; helpers[i].visible = shown && skeleton.checked;
      if (!shown) return;
      const baseX = actor.value === 'all' ? (i - 1) * 3 : 0;
      a.root.position.set(baseX + (mode.value === 'strafe' ? travel * 0.3 : 0), 0, mode.value === 'strafe' ? 0 : travel);
      a.root.position.y = height(a.root.position.x, a.root.position.z);
      const yaw = mode.value === 'turn' ? time * 0.75 : a.id === 'town' && moving && velocity < 0 ? Math.PI : 0;
      a.root.rotation.y = a.id === 'town' && mode.value !== 'turn' ? dampAngle(a.root.rotation.y, yaw, 9, dt) : yaw;
      const local = { x: mode.value === 'strafe' ? velocity * 0.3 : 0, z: mode.value === 'strafe' ? 0 : velocity };
      if (a.animator) {
        a.animator.mobility = mode.value === 'attack' ? 0.8 : 0;
        a.animator.setFull(mode.value === 'attack' ? 'attack_light_1' : null, time % 1.7, 0.16, 0.2);
        a.animator.setUpper('block_idle', mode.value === 'guard', time);
        a.animator.update(dt, { local, grounded: true });
        a.rig!.apply(mode.value === 'reach' ? { right: { grip: [-0.45, 1.35 + 0.45 * Math.sin(time), 0.35 + 0.55 * Math.cos(time)], dir: [0, 1, 0], normal: [0, 0, 1], w: 1 }, hipsDrop: 0.15 * (1 + Math.sin(time)) } : null);
      } else {
        const want = moving ? 'walk' : mode.value === 'reach' ? 'talk' : 'idle';
        if (townClip !== want) { const prev = a.actions![townClip]; a.actions![want].reset().play(); prev.crossFadeTo(a.actions![want], 0.25, false); townClip = want; }
        a.actions!.walk.timeScale = Math.max(0.15, Math.abs(velocity) / 0.82);
        a.motion!.animate(dt);
      }
      const ground = a.motion?.grounding;
      if (contacts.checked) {
        const lock = !moving || mode.value === 'attack' ? 0.85 : 0;
        if (a.rig) a.rig.plantFeet(height, 1, 0, lock, dt); else ground!.plantFeet(height, 1, 0, lock, dt);
      } else { a.rig?.releaseFeet(); ground?.releaseFeet(); }
      a.root.updateMatrixWorld(true);
    });
    if (render) renderer.render(scene, camera);
  }
  el('pause').onclick = () => { paused = !paused; el('pause').textContent = paused ? 'Resume' : 'Pause'; };
  el('step').onclick = () => { paused = true; el('pause').textContent = 'Resume'; frame(1 / 60); };
  addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
  status.textContent = 'Three rigs ready · same runtime as the game';
  const api = { actors, frame, reset, setPaused: (value: boolean) => { paused = value; }, get time() { return time; } };
  (window as unknown as { __motionReview: typeof api }).__motionReview = api;
  let previous = performance.now();
  renderer.setAnimationLoop((now) => { const dt = Math.min(1 / 30, (now - previous) / 1000); previous = now; if (!paused) frame(dt * Number(speed.value)); else renderer.render(scene, camera); });
  frame(0);
}
if (!new URLSearchParams(location.search).has('unit')) start().catch((err) => { status.textContent = String(err); console.error(err); });

export { THREE };
