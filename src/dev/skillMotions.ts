import * as THREE from 'three';
import { Character } from '../player/character';
import { Animator } from '../player/animator';
import { RigLayer, type ProcPose } from '../player/rigLayer';
import { HERO } from '../npc/heroLook';
import { MOTIONS, motionAction, motionCtx } from '../combat/skillMotions';
import { ACTIONS, flairAt } from '../combat/actions';
import { GREATSWORD } from '../items/weapons/greatsword';
import { SPEAR } from '../items/weapons/spear';
import { buildAxe, buildDagger, buildGreatsword, buildPlayerBow, buildSpear, buildStaff } from '../items/weapons/models';

// Film strips of every technique motion (combat/skillMotions.ts) on the hero's
// own rig: tools/skill-motions.html?hold=sword&from=0&n=12&only=chop,thrust

const q = new URLSearchParams(location.search);
const hold = q.get('hold') ?? 'sword', view = q.get('view') ?? 'front';
const W = Number(q.get('w') ?? 170), H = Math.round(W * 1.15), COLS = Number(q.get('cols') ?? 8);
const HOLDS: Record<string, () => { main?: THREE.Object3D; off?: THREE.Object3D; bow?: 'bow'; follow?: ProcPose['leftFollows'] }> = {
  bare: () => ({}),
  sword: () => ({ main: buildGreatsword('iron', { len: 0.9 }) }),
  dual: () => ({ main: buildDagger({ metal: 'steel', len: 0.4, style: 'plain' }), off: buildDagger({ metal: 'steel', len: 0.4, style: 'plain' }) }),
  greatsword: () => ({ main: buildGreatsword('steel', {}), follow: { off: GREATSWORD.hold!.off!, w: 1 } }),
  axe: () => ({ main: buildAxe({ metal: 'steel', wood: 'oak', two: true } as never), follow: { off: -0.3, w: 1 } }),
  spear: () => ({ main: buildSpear({ metal: 'steel', wood: 'ash', head: 'leaf' } as never), follow: { off: SPEAR.hold!.off!, w: 1, slide: SPEAR.hold!.slide } }),
  staff: () => ({ main: buildStaff({ wood: 'oak' } as never) }),
  bow: () => ({ off: buildPlayerBow({ wood: 'yew', len: 1.5 } as never), bow: 'bow' }),
};

async function start() {
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  r.setSize(W, H);
  r.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x33434d);
  scene.add(new THREE.HemisphereLight(0xe8f2ff, 0x8b8272, 2.4));
  const sun = new THREE.DirectionalLight(0xffe7bf, 3);
  sun.position.set(3, 6, 5);
  scene.add(sun, new THREE.GridHelper(8, 16, 0x93a9a0, 0x5d7169));
  const cam = new THREE.PerspectiveCamera(36, W / H, 0.05, 40);
  const eye: Record<string, [number, number, number]> = { front: [2.5, 1.75, 3.5], side: [-4.3, 1.4, 0.4], back: [-1.6, 2.1, -4] };
  cam.position.set(...(eye[view] ?? eye.front));
  cam.lookAt(0, 1.05, 0.15);
  const char = new Character();
  const clips = ['idle', ...new Set(Object.values(MOTIONS).flatMap((m) => (m.clip ? [m.clip[0]] : [])))];
  await char.load('/assets/character/', { clips }, HERO);
  const anim = new Animator(char);
  anim.update(0, { local: { x: 0, z: 0 }, grounded: true });
  const rig = new RigLayer(char);
  rig.setup();
  scene.add(char.root);
  // full: his real surface, even on the CPU (slow); otherwise the light copy stands in there.
  if (q.has('full')) char.model.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.visible = !o.name.endsWith('Light'); });
  const h = HOLDS[hold]();
  if (h.main) rig.hands.Right.socket.add(h.main);
  if (h.off) rig.hands.Left.socket.add(h.off);
  rig.setCurl('Right', h.main ? 0.9 : 0.35);
  rig.setCurl('Left', h.off || h.follow ? 0.9 : 0.35);
  Object.assign(motionCtx, { right: !!h.main, left: !!h.off, shield: false, bow: h.bow ?? '', flip: q.has('flip') });

  /** Put the hero at `u` (0..1) of a motion. */
  const show = (id: string, u: number) => {
    const def = ACTIONS[motionAction(id)], a = def.startAt ?? 0, t = a + (def.dur - a) * u;
    anim.stopAll();
    const clip = def.clip && char.has(def.clip) ? def.clip : null;
    for (let i = 0; i < 30; i++) {
      anim.setFull(clip, t, 0.01, 0.01);
      anim.update(1 / 60, { local: { x: 0, z: 0 }, grounded: true });
    }
    let pose = def.proc!(t / def.dur);
    const fl = flairAt(def.flair, t);
    pose = { ...pose, spinePitch: (pose.spinePitch ?? 0) + fl.lean, hipsDrop: (pose.hipsDrop ?? 0) + fl.crouch };
    if (h.follow && MOTIONS[id].weapon) pose.leftFollows = h.follow;
    char.visual.rotation.set(0, fl.spin, fl.bank);
    char.visual.position.set(0, fl.hop, 0);
    char.root.updateMatrixWorld(true);
    rig.apply(pose);
    rig.releaseFeet();
    rig.plantFeet(() => 0, 1, 0, 1, 1 / 60);
    char.root.updateMatrixWorld(true);
    r.render(scene, cam);
    return pose;
  };
  const only = q.get('only')?.split(',');
  const ids = only ?? Object.keys(MOTIONS).slice(Number(q.get('from') ?? 0), Number(q.get('from') ?? 0) + Number(q.get('n') ?? 100));
  const sheet = document.createElement('canvas');
  sheet.width = W * COLS;
  sheet.height = H * ids.length;
  const g = sheet.getContext('2d')!;
  g.font = `${Math.round(W * 0.085)}px sans-serif`;
  ids.forEach((id, row) => {
    const m = MOTIONS[id];
    // Evenly through the move, with the nearest frame snapped onto its first beat.
    const us = Array.from({ length: COLS }, (_, i) => 0.06 + (i / (COLS - 1)) * 0.88);
    const near = us.reduce((b, u, i) => (Math.abs(u - m.at[0]) < Math.abs(us[b] - m.at[0]) ? i : b), 0);
    us[near] = m.at[0];
    us.forEach((u, col) => {
      show(id, u);
      g.drawImage(r.domElement, col * W, row * H, W, H);
      g.fillStyle = col === near ? '#ffd36b' : '#e8eef0';
      g.fillText(col === 0 ? `${id} · ${m.sec}s` : u.toFixed(2), col * W + 5, row * H + W * 0.1);
    });
  });
  document.body.append(sheet);
  Object.assign(window, { __skillMotions: { show, ids, rig, char, THREE, ready: true } });
}
start().catch((e) => {
  document.body.textContent = String(e?.stack ?? e);
  Object.assign(window, { __skillMotions: { error: String(e) } });
});
