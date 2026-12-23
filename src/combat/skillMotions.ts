import type { ProcPose, HandPose, V3 } from '../player/rigLayer';
import { sampleF, sampleV3 } from '../player/rigLayer';
import { drawPose } from '../items/weapons/bow';
import { ACTIONS, mirrorPose, type ActionDef, type Flair } from './actions';

// The technique motion library (docs/design/skill-rework.md).
//
// A motion is a short score: where the right hand goes (named stations in
// character space, +Z forward, +X left), what the body does, and the beats a
// technique lands on. The left hand is built from the right by mirroring:
//   'mirror'  both hands do it together (two fists, two palms, an X of blades)
//   'echo'    the mirrored hand follows half a beat behind (flurries, claws)
//   a track   the left hand's own stations, still written right-handed
//   nothing   it swings back as the right goes out, for balance
// Arms and spine are procedural. Where a motion names a clip, that clip moves
// the legs and carries the body underneath. The rig has no leg controls yet;
// when it does, `clip` is the part to replace.
//
// Times are fractions of the motion (0..1); `sec` is how long it takes.

type Station = { g: V3; /** weapon: blade direction and flat */ d?: V3; n?: V3; /** open hand: fingers and palm */ f?: V3; p?: V3 };

const S: Record<string, Station> = {
  // ---- weapon stations (right hand) ----
  guard: { g: [-0.2, 1.02, 0.3], d: [0.12, 0.8, 0.6], n: [1, 0, -0.15] },
  shoulder: { g: [-0.32, 1.52, -0.02], d: [-0.15, 0.55, -0.82], n: [1, 0, 0] },
  top: { g: [-0.07, 1.82, 0.02], d: [0, 0.55, -0.84], n: [1, 0, 0] },
  sky: { g: [-0.14, 1.94, 0.12], d: [0, 1, 0.05], n: [1, 0, 0] },
  mid: { g: [-0.05, 1.32, 0.6], d: [0, 0.3, 1], n: [1, 0, 0] },
  chop: { g: [-0.05, 0.92, 0.54], d: [0, -0.62, 0.78], n: [1, 0, 0] },
  coilR: { g: [-0.46, 1.24, -0.08], d: [-0.65, 0.15, -0.75], n: [0, 1, 0] },
  sideR: { g: [-0.56, 1.16, 0.26], d: [-0.96, 0.05, 0.25], n: [0, 1, 0] },
  front: { g: [-0.06, 1.18, 0.58], d: [0, 0.05, 1], n: [0, 1, 0] },
  sideL: { g: [0.36, 1.1, 0.32], d: [0.94, 0, 0.28], n: [0, 1, 0] },
  coilL: { g: [0.3, 1.22, 0.12], d: [0.85, 0.12, -0.5], n: [0, 1, 0] },
  hipL: { g: [0.24, 0.94, 0.12], d: [0.35, -0.3, -0.88], n: [0, 1, 0] },
  lowR: { g: [-0.42, 0.74, 0.02], d: [-0.35, -0.62, -0.68], n: [1, 0, 0] },
  lowF: { g: [-0.12, 0.72, 0.5], d: [0, -0.3, 0.95], n: [1, 0, 0] },
  rise: { g: [-0.12, 1.74, 0.4], d: [0.05, 0.95, 0.25], n: [1, 0, 0] },
  sweepR: { g: [-0.5, 0.72, 0.2], d: [-0.9, -0.3, 0.3], n: [0, 1, 0] },
  sweepL: { g: [0.34, 0.7, 0.34], d: [0.9, -0.3, 0.3], n: [0, 1, 0] },
  chamber: { g: [-0.34, 1.08, -0.14], d: [0.08, 0.1, 1], n: [1, 0, 0] },
  point: { g: [-0.06, 1.26, 0.66], d: [0, 0.04, 1], n: [1, 0, 0] },
  couch: { g: [-0.3, 1.04, 0.2], d: [0.05, 0.06, 1], n: [1, 0, 0] },
  overPt: { g: [-0.36, 1.68, -0.1], d: [0.05, 0.12, 1], n: [1, 0, 0] },
  plantHi: { g: [-0.04, 1.58, 0.36], d: [0, -1, 0.12], n: [1, 0, 0] },
  plant: { g: [-0.03, 0.98, 0.44], d: [0, -1, 0.12], n: [1, 0, 0] },
  plantLow: { g: [-0.03, 0.64, 0.48], d: [0, -1, 0.12], n: [1, 0, 0] },
  slam: { g: [-0.05, 0.62, 0.62], d: [0, -0.4, 0.92], n: [1, 0, 0] },
  salute: { g: [-0.06, 1.3, 0.3], d: [0, 1, 0.02], n: [0, 0, 1] },
  crossed: { g: [0.13, 1.28, 0.34], d: [0.5, 0.84, 0.2], n: [0, 0, 1] },
  crossHi: { g: [0.12, 1.58, 0.34], d: [0.55, 0.8, 0.1], n: [0, 0, 1] },
  wide: { g: [-0.66, 1.22, 0.12], d: [-0.55, 0.6, 0.5], n: [1, 0, 0] },
  wideHi: { g: [-0.56, 1.68, 0.02], d: [-0.4, 0.9, 0.05], n: [1, 0, 0] },
  wideLo: { g: [-0.5, 0.86, -0.12], d: [-0.4, -0.5, -0.3], n: [1, 0, 0] },
  back: { g: [-0.34, 1.0, -0.3], d: [-0.2, -0.35, -0.9], n: [1, 0, 0] },
  level: { g: [-0.2, 1.36, 0.36], d: [1, 0.05, 0.12], n: [0, 0, 1] },
  rest: { g: [-0.26, 0.86, 0.22], d: [-0.12, -0.6, 0.78], n: [1, 0, 0] },
  // ---- open hands and fists (no blade direction: the wrist follows the arm) ----
  fistIn: { g: [-0.2, 1.22, 0.12] },
  fistHip: { g: [-0.28, 1.02, -0.06] },
  fistOut: { g: [-0.05, 1.4, 0.66] },
  fistLow: { g: [-0.14, 1.06, 0.62] },
  fistUp: { g: [-0.08, 1.62, 0.44] },
  hookOut: { g: [-0.52, 1.36, 0.2] },
  hookIn: { g: [0.16, 1.38, 0.5] },
  chest: { g: [-0.07, 1.27, 0.24], f: [0.8, 0.5, 0.1], p: [0, 0, -1] },
  palmOut: { g: [-0.12, 1.34, 0.6], f: [0, 0.95, 0.2], p: [0, 0, 1] },
  palmHip: { g: [-0.26, 1.08, 0.08], f: [0, 0.3, 1], p: [0, 1, 0] },
  palmUp: { g: [-0.22, 1.12, 0.42], f: [0, 0.2, 1], p: [0, 1, 0] },
  palmLow: { g: [-0.24, 0.72, 0.4], f: [0, 0, 1], p: [0, 1, 0] },
  palmSky: { g: [-0.3, 1.86, 0.16], f: [-0.2, 0.8, 0.3], p: [0.1, 0.5, 0.6] },
  palmDown: { g: [-0.12, 0.52, 0.46], f: [0, -0.1, 1], p: [0, -1, 0] },
  press: { g: [-0.24, 1.05, 0.46], f: [0, 0.2, 1], p: [0, -1, 0] },
  pray: { g: [-0.025, 1.3, 0.3], f: [0, 0.9, 0.35], p: [1, 0, 0] },
  orbR: { g: [-0.2, 1.22, 0.4], f: [0.3, 0.3, 0.9], p: [1, 0.1, 0] },
  orbHi: { g: [-0.06, 1.44, 0.4], f: [0.4, 0, 0.9], p: [0, -1, 0] },
  orbLo: { g: [-0.06, 1.06, 0.42], f: [0.4, 0, 0.9], p: [0, 1, 0] },
  reach: { g: [-0.1, 1.38, 0.64], f: [0, 0.1, 1], p: [0.5, -0.8, 0] },
  pull: { g: [-0.24, 1.12, 0.06], f: [0.1, 0.4, 0.9], p: [0.8, 0.4, 0] },
  spread: { g: [-0.64, 1.3, 0.2], f: [-0.8, 0.3, 0.4], p: [0.1, 0.1, 1] },
  spreadLo: { g: [-0.52, 0.92, 0.12], f: [-0.5, -0.6, 0.4], p: [0, 0.1, 1] },
  mouth: { g: [-0.06, 1.53, 0.2], f: [0.8, 0.5, 0], p: [0, 0, -1] },
  brow: { g: [-0.1, 1.66, 0.22], f: [0.9, 0.3, 0], p: [0, 0, -1] },
  face: { g: [0.16, 1.52, 0.3], f: [0.9, 0.2, 0.1], p: [0, 0, -1] },
  clawHi: { g: [-0.42, 1.68, 0.16] },
  clawLo: { g: [0.1, 0.96, 0.5] },
  throwB: { g: [-0.38, 1.66, -0.16] },
  throwF: { g: [-0.02, 1.36, 0.64] },
  lobB: { g: [-0.32, 0.84, -0.24] },
  lobF: { g: [-0.1, 1.46, 0.56] },
};

const nrm = (v: V3): V3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
/** A two-handed weapon keeps both hands on the grip through this (blows do; gestures let go of it). */
export const keepsGrip = (action: string) => {
  const m = motionOf(action);
  return !m || !!m.weapon;
};
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const SHOULDER: V3 = [-0.2, 1.44, 0];

/** A station as a hand target: `armed` when that hand holds something with a direction to it. */
function resolve(s: Station, armed: boolean): { grip: V3; dir: V3; normal: V3 } {
  if (armed) {
    if (s.d) return { grip: s.g, dir: nrm(s.d), normal: nrm(s.n ?? [1, 0, 0]) };
    // An open-hand gesture with a weapon in the fist: the blade stands up out of the way, leaning where the arm goes.
    const out = nrm([s.g[0] - SHOULDER[0], s.g[1] - SHOULDER[1], s.g[2] - SHOULDER[2]]);
    return { grip: s.g, dir: nrm([out[0] * 0.5, 0.85 + out[1] * 0.2, out[2] * 0.55]), normal: [1, 0, -0.1] };
  }
  // Bare: fingers run on from the forearm unless the station says otherwise.
  const f = nrm(s.f ?? [s.g[0] - SHOULDER[0], s.g[1] - SHOULDER[1] - 0.1, s.g[2] - SHOULDER[2]]);
  let p = s.p;
  if (!p) {
    // a fist, thumb up: the palm faces in
    const up: V3 = Math.abs(f[1]) > 0.85 ? [0, 0, -Math.sign(f[1])] : [0, 1, 0];
    p = cross(up, f);
  }
  const dir = nrm(cross(f, p));
  return { grip: s.g, dir, normal: nrm(p) };
}

type Keys = [number, number][];
type HandKeys = { t: number; s: Station }[];

/** "guard top@.3 chop@.5 guard": the first key sits at 0 and the last at 1 unless they say. */
function handKeys(text: string): HandKeys {
  const parts = text.trim().split(/\s+/);
  return parts.map((w, i) => {
    const [name, at] = w.split('@');
    const s = S[name];
    if (!s) throw new Error(`skill motion: no station "${name}"`);
    return { t: at !== undefined ? Number(at) : i === 0 ? 0 : i === parts.length - 1 ? 1 : i / (parts.length - 1), s };
  });
}
function curve(text: string | undefined): Keys | null {
  if (!text) return null;
  const parts = text.trim().split(/\s+/);
  return parts.map((w, i) => {
    const [v, at] = w.split('@');
    return [at !== undefined ? Number(at) : i === 0 ? 0 : i === parts.length - 1 ? 1 : i / (parts.length - 1), Number(v)];
  });
}

export interface MotionSpec {
  /** seconds, start to finish */
  sec: number;
  /** the right hand */
  r: string;
  /** the left hand: see the top of the file */
  l?: string;
  /** seconds-fraction the echo hand trails by (default 0.09) */
  lag?: number;
  /** spine turn (- to the right), forward bend, hips dropped (m), head */
  yaw?: string;
  bend?: string;
  drop?: string;
  head?: string;
  /** when it lands */
  at: number[];
  /** free to act again */
  free: number;
  /** turns to follow the target until here (default: the first beat) */
  aim?: number;
  /** legs: a clip and the part of it used, in clip seconds */
  clip?: [string, number, number];
  /** [metres forward, from, to] */
  go?: [number, number, number];
  flair?: [Flair['kind'], number, number, number][];
  iframes?: [number, number];
  /** can't be staggered out of it */
  hyper?: boolean;
  /** a one-handed move: bare fists and paired blades take it left and right by turns */
  side?: boolean;
  /** fingers: a fist (default for bare hands) or an open hand */
  open?: boolean;
  /** played on a bow or crossbow: how far the string is drawn, and where it points */
  bow?: { draw: string; pitch?: string };
  /** speeds up with the weapon and attack speed (blows), rather than running at its own time (spells) */
  weapon?: boolean;
}

/** What the hero is holding, set by the player each time a motion is sampled. */
export const motionCtx = { right: true, left: false, shield: false, bow: '' as '' | 'bow' | 'crossbow', flip: false };

const M: Record<string, MotionSpec> = {
  // ==== blows ================================================================================
  chop: { sec: 1.15, weapon: true, r: 'guard top@.3 top@.4 mid@.47 chop@.54 chop@.72 guard', l: 'mirror', yaw: '0 -.2@.3 .05@.55 0', bend: '0 -.25@.36 .5@.56 .35@.75 0', drop: '0 0@.4 .16@.56 .1@.78 0', at: [0.51], free: 0.74, clip: ['attack_heavy', 0, 1.5] },
  cleave: { sec: 0.95, weapon: true, side: true, r: 'guard coilR@.3 sideR@.4 front@.47 sideL@.55 sideL@.72 guard', yaw: '0 -.75@.32 .1@.47 .7@.6 .2@.85 0', bend: '0 .12@.47 0', drop: '0 .06@.3 .1@.5 0', at: [0.47], free: 0.68, clip: ['attack_light_1', 0.15, 1.35] },
  backhand: { sec: 0.85, weapon: true, side: true, r: 'guard coilL@.3 sideL@.38 front@.45 sideR@.54 sideR@.7 guard', yaw: '0 .7@.3 0@.45 -.7@.58 -.2@.85 0', bend: '0 .1@.45 0', drop: '0 .08@.3 .04@.6 0', at: [0.45], free: 0.66, clip: ['attack_light_2', 0, 0.95] },
  uppercut: { sec: 0.9, weapon: true, side: true, r: 'guard lowR@.3 lowF@.4 mid@.46 rise@.54 rise@.7 guard', yaw: '0 -.55@.3 .35@.54 0', bend: '0 .4@.3 -.22@.56 0', drop: '0 .3@.32 0@.54 0', at: [0.48], free: 0.7, flair: [['hop', 0.42, 0.78, 0.28]] },
  xcut: { sec: 0.95, weapon: true, r: 'guard wideHi@.28 wideHi@.36 crossed@.48 sweepL@.56 sweepL@.72 guard', l: 'mirror', bend: '0 -.22@.32 .35@.52 0', drop: '0 0@.3 .16@.54 0', at: [0.47], free: 0.68, go: [0.9, 0.3, 0.5], clip: ['attack_light_2', 0, 0.95] },
  thrust: { sec: 0.8, weapon: true, side: true, r: 'guard chamber@.32 chamber@.4 point@.5 point@.62 guard', yaw: '0 -.6@.36 .4@.5 .3@.64 0', bend: '0 0@.36 .22@.5 0', drop: '0 .08@.36 .18@.5 .1@.7 0', at: [0.49], free: 0.68, go: [1.1, 0.38, 0.54] },
  jabs: { sec: 1.0, weapon: true, r: 'fistIn fistOut@.14 fistIn@.24 fistIn@.32 fistOut@.42 fistIn@.52 fistHip@.62 fistOut@.76 fistOut@.84 fistIn', l: 'echo', lag: 0.14, yaw: '-.15 .3@.14 -.3@.28 .3@.42 -.3@.56 -.45@.64 .5@.77 0', bend: '.1 .14@.5 .24@.77 0', drop: '.06 .06@.6 .12@.77 0', at: [0.14, 0.28, 0.42, 0.56, 0.77], free: 0.86, aim: 0.7 },
  flurry: { sec: 1.35, weapon: true, r: 'guard shoulder@.1 chop@.18 sweepL@.24 rise@.32 sideR@.4 sideL@.48 top@.56 chop@.64 coilL@.7 sideR@.78 sideR@.86 guard', l: 'echo', lag: 0.07, yaw: '0 -.4@.1 .3@.2 -.3@.34 .4@.48 -.2@.6 .4@.7 -.6@.8 0', bend: '.08 .3@.18 0@.32 .2@.48 .35@.64 .1@.8 0', drop: '.05 .1@.5 .14@.7 0', at: [0.17, 0.3, 0.46, 0.62, 0.77], free: 0.86, aim: 0.7, flair: [['bank', 0.15, 0.5, 0.12], ['bank', 0.5, 0.85, -0.14]] },
  plunge: { sec: 1.2, weapon: true, r: 'guard plantHi@.32 plantHi@.42 plantLow@.52 plantLow@.78 guard', l: 'mirror', bend: '0 -.2@.36 .5@.54 .45@.78 0', drop: '0 0@.4 .42@.54 .4@.78 0', head: '0 .2@.6 0', at: [0.52], free: 0.76, flair: [['hop', 0.22, 0.5, 0.3]] },
  hammer: { sec: 1.35, weapon: true, hyper: true, r: 'guard lowR@.2 shoulder@.36 top@.46 mid@.54 slam@.6 slam@.76 guard', l: 'mirror', yaw: '0 -.8@.26 -.5@.42 .25@.6 0', bend: '0 .1@.2 -.3@.46 .6@.62 .45@.78 0', drop: '0 .12@.2 0@.46 .28@.62 .2@.8 0', at: [0.585], free: 0.78, clip: ['attack_heavy', 0, 1.6] },
  execute: { sec: 1.55, weapon: true, hyper: true, r: 'guard salute@.16 sky@.36 sky@.58 mid@.64 chop@.69 chop@.86 guard', l: 'mirror', yaw: '0 -.15@.4 .1@.7 0', bend: '0 -.1@.3 -.28@.58 .55@.7 .45@.86 0', drop: '0 0@.58 .2@.7 .16@.86 0', head: '0 -.25@.45 .1@.7 0', at: [0.67], free: 0.84 },
  spincut: { sec: 1.2, weapon: true, r: 'guard coilR@.18 sideR@.3 sideR@.8 guard', yaw: '0 -.5@.2 -.15@.35 0', bend: '0 .16@.3 .16@.7 0', drop: '0 .14@.25 .14@.7 0', at: [0.38, 0.62], free: 0.82, aim: 0.25, flair: [['spin', 0.2, 0.82, 2]] },
  pirouette: { sec: 1.05, weapon: true, r: 'guard crossed@.16 wide@.34 wideHi@.55 wide@.74 crossed@.86 guard', l: 'mirror', bend: '0 -.08@.4 -.08@.7 0', drop: '0 .1@.14 0@.4 0', at: [0.3, 0.52, 0.74], free: 0.84, aim: 0.2, flair: [['spin', 0.12, 0.84, 3], ['hop', 0.2, 0.8, 0.16]] },
  windmill: { sec: 1.5, weapon: true, hyper: true, r: 'guard top@.14 coilL@.22 sky@.3 sideR@.38 top@.46 coilL@.54 sky@.62 sideR@.7 sideL@.8 sideL@.88 guard', l: 'mirror', yaw: '0 -.5@.16 .4@.24 -.5@.4 .4@.56 -.7@.7 .6@.82 0', bend: '0 -.1@.3 -.1@.6 .2@.8 0', drop: '0 .05@.5 .14@.8 0', at: [0.24, 0.5, 0.78], free: 0.88, aim: 0.6, flair: [['spin', 0.64, 0.86, 1]] },
  iai: { sec: 1.0, weapon: true, r: 'guard hipL@.2 hipL@.5 front@.55 sideR@.6 sideR@.78 guard', l: 'fistHip pull@.2 pull@.5 back@.6 fistHip', yaw: '0 .6@.24 .65@.5 -.75@.61 -.5@.78 0', bend: '0 .35@.24 .4@.5 .12@.62 0', drop: '0 .3@.24 .34@.5 .2@.62 0', head: '0 -.25@.4 0', at: [0.56], free: 0.76, go: [3.4, 0.48, 0.6], iframes: [0.46, 0.64] },
  lowsweep: { sec: 0.95, weapon: true, side: true, r: 'guard coilR@.24 sweepR@.38 lowF@.46 sweepL@.55 sweepL@.72 guard', yaw: '0 -.8@.3 .1@.46 .8@.58 0', bend: '0 .25@.3 .5@.48 .4@.7 0', drop: '0 .2@.28 .38@.46 .3@.7 0', at: [0.46], free: 0.72 },
  scythe: { sec: 1.2, weapon: true, r: 'guard shoulder@.26 coilR@.4 sweepR@.48 lowF@.54 sideL@.62 rise@.74 rise@.84 guard', l: 'mirror', yaw: '0 -.9@.38 .1@.54 .9@.66 .4@.86 0', bend: '0 .05@.3 .4@.52 .1@.7 0', drop: '0 .05@.3 .26@.52 .06@.72 0', at: [0.55], free: 0.8, flair: [['bank', 0.36, 0.76, 0.24]] },
  leapchop: { sec: 1.3, weapon: true, r: 'guard lowR@.14 top@.32 top@.54 mid@.6 slam@.65 slam@.82 guard', l: 'mirror', bend: '0 .4@.14 -.35@.4 .6@.66 .4@.84 0', drop: '0 .32@.14 0@.28 0@.56 .4@.67 .3@.84 0', at: [0.63], free: 0.84, go: [2.6, 0.2, 0.6], flair: [['hop', 0.2, 0.66, 1.15]] },
  dive: { sec: 1.2, weapon: true, r: 'guard back@.14 plantHi@.36 plantHi@.56 plantLow@.66 plantLow@.84 guard', l: 'mirror', bend: '0 .45@.14 .2@.4 .5@.66 0', drop: '0 .36@.14 0@.28 0@.58 .46@.68 .4@.84 0', at: [0.64], free: 0.86, flair: [['hop', 0.18, 0.66, 1.7]] },
  pounce: { sec: 0.95, weapon: true, r: 'fistHip back@.2 clawHi@.38 clawHi@.48 clawLo@.6 clawLo@.76 fistHip', l: 'mirror', bend: '.1 .7@.2 .25@.4 .75@.62 .5@.8 0', drop: '.05 .46@.2 .05@.36 .5@.64 .4@.8 0', head: '0 -.5@.2 -.2@.5 0', at: [0.57], free: 0.8, go: [3.0, 0.24, 0.58], flair: [['hop', 0.24, 0.62, 0.7]] },
  bodyslam: { sec: 1.2, hyper: true, r: 'fistIn wideHi@.3 wideHi@.5 spreadLo@.62 spreadLo@.8 fistIn', l: 'mirror', bend: '0 -.35@.36 .9@.62 .7@.8 0', drop: '0 .3@.14 0@.34 .55@.64 .5@.82 0', at: [0.6], free: 0.86, go: [2.4, 0.2, 0.58], flair: [['hop', 0.18, 0.62, 0.95], ['lean', 0.3, 0.75, 0.35]] },
  shoulder: { sec: 1.0, hyper: true, r: 'guard chest@.16 chest@.76 guard', l: 'fistHip back@.2 back@.7 fistHip', yaw: '0 .7@.18 .7@.72 0', bend: '0 .4@.18 .4@.7 0', drop: '0 .22@.2 .2@.7 0', at: [0.2, 0.32, 0.44, 0.56, 0.68], free: 0.84, aim: 0.14, clip: ['attack_sprint', 0.02, 0.95], go: [5.2, 0.08, 0.72] },
  lancecharge: { sec: 1.05, weapon: true, hyper: true, r: 'guard couch@.14 couch@.62 point@.74 point@.84 guard', yaw: '0 -.35@.2 -.3@.6 .3@.75 0', bend: '0 .34@.18 .34@.7 0', drop: '0 .12@.2 .12@.8 0', at: [0.2, 0.32, 0.44, 0.56, 0.72], free: 0.86, aim: 0.14, clip: ['attack_sprint', 0.02, 0.9], go: [5.6, 0.06, 0.74] },
  slidecut: { sec: 0.9, weapon: true, side: true, r: 'guard back@.18 sweepR@.4 lowF@.52 sweepL@.62 sideL@.8 guard', yaw: '0 -.6@.2 0@.5 .8@.64 0', bend: '0 .55@.2 .6@.55 0', drop: '0 .42@.22 .44@.6 0', at: [0.2, 0.34, 0.48, 0.6], free: 0.8, aim: 0.14, go: [4.6, 0.08, 0.62], iframes: [0.08, 0.6], flair: [['bank', 0.1, 0.7, -0.26]] },
  dashcut: { sec: 0.75, weapon: true, r: 'guard coilL@.14 coilL@.3 front@.4 sideR@.5 sideR@.72 guard', yaw: '0 .6@.16 .5@.3 -.6@.5 0', bend: '0 .4@.18 .3@.5 0', drop: '0 .2@.2 .14@.5 0', at: [0.16, 0.3, 0.42], free: 0.72, aim: 0.12, clip: ['attack_sprint', 0.05, 0.95], go: [4.4, 0.06, 0.5], iframes: [0.05, 0.5] },
  skirmish: { sec: 1.6, weapon: true, r: 'guard coilL@.1 sideR@.18 shoulder@.28 chop@.36 coilL@.46 sideR@.54 lowR@.64 rise@.72 salute@.86 guard', l: 'echo', lag: 0.05, yaw: '0 .5@.1 -.6@.18 -.4@.28 .4@.36 .5@.46 -.6@.54 -.4@.64 .3@.72 0', bend: '0 .3@.2 .35@.55 0@.74 0', drop: '0 .16@.2 .16@.6 0@.8 0', at: [0.16, 0.34, 0.52, 0.7], free: 0.88, aim: 0.05, iframes: [0.05, 0.78], flair: [['spin', 0.08, 0.76, 2]] },
  headbutt: { sec: 0.85, hyper: true, r: 'fistIn reach@.28 reach@.38 pull@.5 pull@.66 fistIn', l: 'mirror', bend: '0 .05@.2 -.4@.4 .75@.52 .5@.66 0', drop: '0 .04@.3 .1@.52 0', head: '0 -.45@.4 .6@.52 .3@.66 0', at: [0.51], free: 0.7, go: [0.7, 0.36, 0.52], open: true },
  bash: { sec: 0.85, weapon: true, hyper: true, r: 'guard back@.3 back@.6 guard', l: 'fistIn chest@.3 fistLow@.46 fistLow@.62 fistIn', yaw: '0 .5@.3 -.6@.47 -.45@.62 0', bend: '0 .1@.3 .3@.47 0', drop: '0 .16@.3 .12@.5 0', at: [0.45], free: 0.66, go: [1.2, 0.28, 0.48] },
  kick: { sec: 0.85, r: 'guard fistIn@.25 wideLo@.4 fistIn@.7 guard', l: 'fistIn chest@.3 chest@.6 fistIn', yaw: '0 .25@.35 0', bend: '0 -.25@.42 0', at: [0.53], free: 0.7, clip: ['kick', 0, 1.0], go: [0.8, 0.25, 0.53] },
  spinkick: { sec: 1.0, r: 'guard chest@.2 wide@.45 chest@.75 guard', l: 'mirror', bend: '0 .1@.2 -.2@.5 0', at: [0.46, 0.64], free: 0.82, clip: ['kick', 0, 1.1], flair: [['spin', 0.06, 0.74, 2], ['hop', 0.15, 0.7, 0.3]] },
  flykick: { sec: 0.95, r: 'guard back@.2 wide@.42 back@.7 guard', l: 'chest chest@.4 fistIn@.7 fistIn', yaw: '0 .5@.36 .3@.6 0', bend: '0 .3@.12 -.45@.42 0', at: [0.22, 0.34, 0.46, 0.58], free: 0.8, clip: ['kick', 0.34, 0.84], go: [4.6, 0.12, 0.6], flair: [['hop', 0.1, 0.72, 0.85]], iframes: [0.1, 0.55] },
  glide: { sec: 0.7, open: true, r: 'guard back@.18 back@.7 guard', l: 'mirror', bend: '0 .7@.18 .6@.66 0', drop: '0 .24@.18 .2@.66 0', head: '0 -.35@.2 -.3@.66 0', at: [0.16, 0.3, 0.44, 0.58], free: 0.74, aim: 0.12, go: [5.2, 0.1, 0.62], iframes: [0.05, 0.65] },
  surf: { sec: 1.0, open: true, r: 'guard spread@.2 palmDown@.4 spread@.7 guard', l: 'mirror', yaw: '0 .8@.2 .7@.7 0', bend: '0 .1@.2 -.2@.45 .2@.7 0', drop: '0 .36@.2 .3@.7 0', at: [0.2, 0.32, 0.44, 0.56, 0.68], free: 0.82, aim: 0.14, go: [5.6, 0.12, 0.72], flair: [['hop', 0.12, 0.8, 0.45], ['lean', 0.15, 0.75, -0.2]] },
  // ==== bare hands and claws ==================================================================
  palm: { sec: 0.8, side: true, open: true, r: 'guard palmHip@.3 palmHip@.4 palmOut@.49 palmOut@.66 guard', l: 'palmOut palmOut@.3 palmHip@.5 palmHip@.66 guard', yaw: '0 -.55@.36 .5@.5 .35@.66 0', bend: '0 .05@.36 .16@.5 0', drop: '0 .16@.34 .26@.5 .2@.68 0', at: [0.49], free: 0.68, go: [0.8, 0.36, 0.5] },
  palms: { sec: 1.25, open: true, r: 'palmHip palmOut@.12 palmHip@.22 palmOut@.34 palmHip@.44 palmOut@.56 palmHip@.68 palmHip@.74 palmOut@.82 palmOut@.9 palmHip', l: 'echo', lag: 0.11, yaw: '0 .3@.12 -.3@.23 .3@.34 -.3@.45 .3@.56 -.3@.68 0@.82 0', bend: '.1 .1@.7 .28@.82 0', drop: '.12 .14@.6 .24@.82 0', at: [0.12, 0.23, 0.34, 0.45, 0.56, 0.67, 0.82], free: 0.9, aim: 0.78 },
  claws: { sec: 1.1, r: 'fistHip clawHi@.12 clawLo@.22 clawHi@.4 clawLo@.52 clawHi@.68 clawLo@.78 clawLo@.86 fistHip', l: 'echo', lag: 0.15, yaw: '0 -.5@.12 .4@.22 .5@.28 -.4@.37 -.5@.42 .5@.52 .4@.6 -.4@.67 0@.78 0', bend: '.15 .4@.22 .25@.4 .45@.52 .5@.78 0', drop: '.1 .2@.4 .28@.78 0', head: '0 -.2@.3 -.2@.7 0', at: [0.2, 0.35, 0.5, 0.65, 0.77], free: 0.87, aim: 0.7 },
  rake: { sec: 0.95, r: 'fistHip clawHi@.3 clawHi@.42 clawLo@.54 sweepL@.6 sweepL@.76 fistHip', l: 'mirror', bend: '0 -.35@.38 .6@.56 .45@.76 0', drop: '0 0@.38 .3@.56 .2@.78 0', at: [0.52], free: 0.74, go: [1.0, 0.36, 0.54] },
  haul: { sec: 0.95, open: true, r: 'guard reach@.24 reach@.42 pull@.56 back@.68 guard', l: 'mirror', yaw: '0 .15@.3 -.7@.58 -.5@.72 0', bend: '0 .3@.28 .25@.42 -.25@.58 0', drop: '0 .05@.3 .22@.56 .1@.76 0', at: [0.4], free: 0.74 },
  hurl: { sec: 1.15, hyper: true, open: true, r: 'fistIn palmLow@.22 palmLow@.34 back@.48 wideHi@.6 throwF@.68 throwF@.8 fistIn', l: 'mirror', yaw: '0 0@.3 -.9@.5 .6@.69 0', bend: '0 .6@.26 .2@.5 .4@.7 0', drop: '0 .36@.28 .12@.5 .06@.7 0', at: [0.3, 0.66], free: 0.82, flair: [['spin', 0.34, 0.68, 1]] },
  // ==== throws ================================================================================
  overarm: { sec: 0.85, side: true, r: 'guard throwB@.32 throwB@.42 throwF@.52 clawLo@.64 guard', yaw: '0 -.7@.36 .5@.53 0', bend: '0 -.2@.36 .3@.54 0', drop: '0 .06@.36 .1@.54 0', at: [0.5], free: 0.68, clip: ['cast_fireball', 0.05, 0.98] },
  sidearm: { sec: 0.8, side: true, r: 'guard coilL@.3 coilL@.4 front@.48 sideR@.56 sideR@.7 guard', yaw: '0 .8@.36 -.5@.56 0', bend: '0 .2@.36 .1@.5 0', drop: '0 .16@.36 .06@.56 0', at: [0.47], free: 0.66 },
  fan: { sec: 0.9, r: 'guard crossed@.28 crossed@.4 front@.46 sideR@.54 wide@.72 guard', l: 'mirror', bend: '0 .35@.34 -.18@.54 0', drop: '0 .24@.34 .04@.54 0', at: [0.48], free: 0.68, flair: [['hop', 0.4, 0.66, 0.12]] },
  bladestorm: { sec: 1.5, r: 'guard crossHi@.12 sideR@.22 throwB@.34 throwF@.42 crossHi@.52 sideR@.62 throwB@.72 throwF@.8 throwF@.88 guard', l: 'echo', lag: 0.06, yaw: '0 .5@.12 -.5@.22 -.6@.34 .4@.42 .5@.52 -.5@.62 -.6@.72 .4@.8 0', bend: '0 .1@.2 .25@.42 .1@.6 .3@.8 0', drop: '.05 .12@.4 .12@.8 0', at: [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8], free: 0.9, aim: 0.8, flair: [['spin', 0.44, 0.64, 1]] },
  lob: { sec: 0.85, side: true, r: 'guard lobB@.32 lobB@.42 lobF@.54 palmSky@.64 guard', yaw: '0 -.6@.36 .3@.54 0', bend: '0 .35@.36 -.12@.56 0', drop: '0 .24@.36 0@.56 0', at: [0.52], free: 0.7 },
  javelin: { sec: 1.1, weapon: true, r: 'guard overPt@.28 overPt@.48 point@.58 chop@.68 guard', l: 'fistIn reach@.28 reach@.46 back@.6 fistIn', yaw: '0 -.85@.34 -.85@.48 .6@.6 0', bend: '0 -.3@.4 .4@.6 0', drop: '0 .12@.36 .06@.6 0', at: [0.55], free: 0.74, go: [0.9, 0.36, 0.56], flair: [['hop', 0.34, 0.6, 0.22]] },
  // ==== bow and crossbow ======================================================================
  loose: { sec: 0.95, r: 'guard point@.4 guard', at: [0.56], free: 0.72, bow: { draw: '0 0@.1 1@.46 1@.55 0@.57 0' }, drop: '0 .06@.4 0', bend: '0 0' },
  looseHigh: { sec: 1.2, r: 'guard rise@.4 guard', at: [0.62], free: 0.78, bow: { draw: '0 0@.1 1@.5 1@.61 0@.63 0', pitch: '0 1.0@.35 1.0@.7 0' }, drop: '0 .16@.45 .1@.7 0', bend: '0 -.25@.45 0' },
  looseFast: { sec: 1.3, r: 'guard point@.4 guard', at: [0.2, 0.34, 0.48, 0.62, 0.76], free: 0.88, aim: 0.8, bow: { draw: '0 .9@.18 0@.21 .9@.32 0@.35 .9@.46 0@.49 .9@.6 0@.63 1@.74 0@.77 0' }, drop: '.05 .12@.4 .12@.8 0', yaw: '0 .1@.25 -.1@.4 .1@.55 -.1@.7 0' },
  looseLow: { sec: 1.15, r: 'guard point@.4 guard', at: [0.62], free: 0.78, bow: { draw: '0 0@.14 1@.5 1@.61 0@.63 0', pitch: '0 -.12@.4 0' }, drop: '0 .44@.24 .46@.66 0', bend: '0 .16@.4 0' },
  looseSpin: { sec: 1.0, r: 'guard point@.6 guard', at: [0.6], free: 0.76, bow: { draw: '0 0@.2 1@.54 1@.59 0@.61 0' }, drop: '0 .2@.14 0@.3 0', flair: [['spin', 0.08, 0.5, 1], ['hop', 0.1, 0.5, 0.35]], aim: 0.55 },
  looseGround: { sec: 1.05, r: 'guard point@.4 guard', at: [0.56], free: 0.74, bow: { draw: '0 0@.1 1@.44 1@.55 0@.57 0', pitch: '0 -.7@.34 -.7@.6 0' }, drop: '0 .08@.4 0', bend: '0 .3@.4 .3@.6 0' },
  // ==== spells ================================================================================
  hurlspell: { sec: 0.85, r: 'guard shoulder@.3 shoulder@.38 point@.48 point@.64 guard', l: 'fistIn reach@.3 back@.5 fistIn', yaw: '0 -.55@.34 .4@.5 0', bend: '0 -.1@.34 .2@.5 0', at: [0.46], free: 0.64, clip: ['cast_fireball', 0.05, 0.98] },
  push: { sec: 0.9, open: true, r: 'guard chest@.3 chest@.4 palmOut@.5 palmOut@.68 guard', l: 'mirror', bend: '0 -.15@.36 .3@.52 .2@.7 0', drop: '0 .1@.34 .2@.52 0', at: [0.49], free: 0.68, go: [0.4, 0.4, 0.52] },
  flick: { sec: 0.55, open: true, r: 'guard rest@.4 guard', l: 'fistIn chest@.24 reach@.42 reach@.6 fistIn', yaw: '0 .15@.24 -.45@.42 0', bend: '0 .08@.42 0', at: [0.4], free: 0.56 },
  lash: { sec: 0.9, r: 'guard lowR@.18 top@.34 mid@.46 chop@.52 chop@.66 guard', l: 'fistIn spread@.34 fistHip@.55 fistIn', yaw: '0 -.7@.26 .35@.52 0', bend: '0 .1@.18 -.25@.34 .4@.54 0', drop: '0 .1@.2 .12@.54 0', at: [0.5], free: 0.68, flair: [['bank', 0.2, 0.6, -0.12]] },
  raise: { sec: 1.05, open: true, r: 'guard palmLow@.26 palmLow@.36 palmUp@.46 palmSky@.56 palmSky@.72 guard', l: 'mirror', bend: '0 .45@.3 -.2@.56 0', drop: '0 .32@.3 0@.56 0', head: '0 .2@.3 -.25@.56 0', at: [0.5], free: 0.72 },
  callsky: { sec: 1.15, r: 'guard sky@.3 sky@.48 mid@.56 chop@.63 chop@.76 guard', l: 'fistIn spread@.3 spread@.48 fistHip@.62 fistIn', yaw: '0 -.2@.3 .15@.6 0', bend: '0 -.28@.38 .35@.62 0', head: '0 -.5@.38 .1@.62 0', drop: '0 .2@.64 0', at: [0.54], free: 0.76 },
  groundpalm: { sec: 0.95, open: true, r: 'guard wideHi@.3 back@.5 back@.7 guard', l: 'fistIn palmSky@.3 palmDown@.48 palmDown@.7 fistIn', yaw: '0 .2@.3 -.4@.5 0', bend: '0 -.1@.28 .8@.5 .75@.7 0', drop: '0 0@.28 .5@.5 .5@.7 0', at: [0.48], free: 0.72 },
  weave: { sec: 1.0, open: true, r: 'guard orbHi@.18 orbR@.28 orbLo@.38 orbHi@.5 palmOut@.62 palmOut@.74 guard', l: 'fistIn orbLo@.18 orbR@.28 orbHi@.38 orbLo@.5 palmOut@.62 palmOut@.74 fistIn', bend: '0 .12@.3 .2@.62 0', drop: '0 .1@.3 .14@.62 0', at: [0.6], free: 0.76 },
  sigil: { sec: 0.95, open: true, r: 'guard rest@.3 rest@.7 guard', l: 'fistIn orbHi@.16 spread@.26 palmLow@.36 orbR@.46 palmOut@.58 palmOut@.72 fistIn', yaw: '0 .2@.2 -.3@.4 -.5@.6 0', bend: '0 .05@.4 .15@.58 0', at: [0.56], free: 0.74 },
  gather: { sec: 1.05, open: true, r: 'guard spread@.3 reach@.4 pull@.56 chest@.7 guard', l: 'mirror', bend: '0 .25@.38 -.15@.56 0', drop: '0 .1@.38 .24@.58 0', at: [0.52], free: 0.74 },
  burst: { sec: 1.0, r: 'guard crossed@.28 crossed@.42 wideHi@.52 wide@.7 guard', l: 'mirror', bend: '0 .45@.34 -.32@.53 0', drop: '0 .36@.36 0@.52 0', head: '0 .3@.36 -.35@.53 0', at: [0.5], free: 0.7, flair: [['hop', 0.44, 0.72, 0.3]] },
  float: { sec: 1.85, open: true, r: 'guard palmLow@.18 spread@.34 palmSky@.5 palmSky@.64 reach@.72 reach@.84 guard', l: 'mirror', bend: '0 -.1@.3 -.3@.55 .25@.72 0', head: '0 -.45@.5 .1@.72 0', at: [0.7], free: 0.86, flair: [['hop', 0.14, 0.86, 0.6]] },
  clap: { sec: 0.95, open: true, r: 'guard wide@.3 wide@.42 pray@.5 pray@.6 spread@.72 guard', l: 'mirror', bend: '0 -.22@.36 .25@.5 0', drop: '0 0@.36 .14@.5 0', at: [0.49], free: 0.68 },
  breathe: { sec: 1.6, r: 'guard back@.2 wideLo@.34 wideLo@.84 guard', l: 'mirror', bend: '0 -.45@.22 .35@.36 .4@.84 0', drop: '0 0@.22 .18@.36 .18@.84 0', head: '0 -.5@.22 -.1@.36 -.1@.84 0', yaw: '0 -.25@.4 .25@.62 -.1@.82 0', at: [0.34, 0.44, 0.54, 0.64, 0.74, 0.84], free: 0.92, aim: 0.8 },
  skybreath: { sec: 2.1, hyper: true, r: 'guard back@.16 wideHi@.3 spreadLo@.42 spreadLo@.86 guard', l: 'mirror', bend: '0 -.5@.24 -.45@.34 .5@.46 .3@.86 0', drop: '0 0@.3 .34@.46 .3@.86 0', head: '0 -.7@.26 -.6@.36 .1@.46 -.15@.86 0', yaw: '0 0@.44 -.5@.54 .5@.72 0@.86 0', at: [0.44, 0.52, 0.6, 0.68, 0.76, 0.84], free: 0.9 },
  channel: { sec: 1.5, open: true, r: 'guard rest@.2 rest@.84 guard', l: 'fistIn chest@.14 palmOut@.26 palmOut@.84 fistIn', yaw: '0 .1@.14 -.5@.28 -.5@.84 0', bend: '0 .14@.28 .14@.84 0', drop: '0 .14@.3 .14@.84 0', at: [0.28, 0.39, 0.5, 0.61, 0.72, 0.83], free: 0.92, aim: 0.82 },
  tear: { sec: 1.05, open: true, r: 'guard orbR@.24 pray@.36 pray@.44 spread@.56 wide@.7 guard', l: 'mirror', bend: '0 .3@.4 -.2@.58 0', drop: '0 .2@.4 .06@.58 0', at: [0.52], free: 0.74 },
  crush: { sec: 1.1, r: 'guard palmUp@.24 palmUp@.4 fistUp@.52 fistLow@.64 fistLow@.76 guard', l: 'fistIn palmUp@.24 palmUp@.4 fistUp@.52 fistLow@.64 fistLow@.76 fistIn', bend: '0 0@.3 -.1@.5 .4@.64 0', drop: '0 0@.5 .22@.64 0', at: [0.6], free: 0.78 },
  conduct: { sec: 1.25, r: 'guard sideL@.24 crossHi@.34 sky@.44 sideR@.56 sideR@.72 guard', l: 'fistIn wide@.24 palmSky@.38 chest@.56 chest@.72 fistIn', yaw: '0 .65@.24 0@.42 -.65@.58 0', bend: '0 .15@.24 -.12@.42 .18@.58 0', drop: '0 .16@.24 0@.42 .18@.58 0', at: [0.54], free: 0.76, flair: [['bank', 0.1, 0.4, -0.12], ['bank', 0.4, 0.75, 0.14]] },
  orbit: { sec: 1.0, open: true, r: 'guard chest@.18 spread@.4 spread@.7 guard', l: 'mirror', bend: '0 .1@.2 -.12@.5 0', at: [0.4], free: 0.72, flair: [['spin', 0.12, 0.8, 1], ['hop', 0.2, 0.75, 0.14]] },
  // ==== shouts, wards, blessings ==============================================================
  roar: { sec: 1.2, hyper: true, r: 'guard chest@.24 wideLo@.4 wideLo@.72 guard', l: 'mirror', bend: '0 .4@.26 -.38@.42 -.34@.72 0', drop: '0 .16@.26 .16@.7 0', head: '0 .35@.26 -.5@.42 -.45@.7 0', at: [0.42], free: 0.72 },
  beatchest: { sec: 1.0, r: 'guard hookOut@.16 chest@.28 hookOut@.42 chest@.54 wideHi@.7 guard', l: 'echo', lag: 0.12, bend: '0 -.1@.2 .12@.28 -.1@.42 .12@.54 -.3@.7 0', head: '0 -.35@.7 0', at: [0.54], free: 0.72 },
  empower: { sec: 1.05, r: 'guard salute@.22 sky@.42 sky@.7 guard', l: 'fistIn chest@.22 fistHip@.42 fistHip@.7 fistIn', yaw: '0 -.15@.42 0', bend: '0 .1@.22 -.2@.44 0', head: '0 .2@.22 -.4@.44 0', at: [0.42], free: 0.7 },
  anoint: { sec: 1.0, open: true, r: 'guard level@.2 level@.72 guard', l: 'fistIn orbR@.2 orbR@.3 spread@.62 spread@.72 fistIn', yaw: '0 -.1@.3 .2@.6 0', bend: '0 .16@.3 .05@.7 0', head: '0 .3@.3 .1@.7 0', at: [0.5], free: 0.72 },
  kneel: { sec: 1.25, r: 'guard plantHi@.18 plantLow@.34 plantLow@.74 guard', l: 'mirror', bend: '0 .1@.18 .45@.36 .45@.74 0', drop: '0 0@.14 .46@.34 .46@.74 0', head: '0 .5@.4 .5@.7 0', at: [0.4], free: 0.76 },
  praise: { sec: 1.15, open: true, r: 'guard pray@.22 pray@.48 palmSky@.62 spread@.76 guard', l: 'mirror', bend: '0 .25@.3 .2@.46 -.2@.64 0', drop: '0 .16@.3 0@.62 0', head: '0 .4@.3 -.35@.64 0', at: [0.5], free: 0.74 },
  forearms: { sec: 0.8, r: 'guard crossed@.24 crossed@.66 guard', l: 'mirror', bend: '0 .26@.26 .22@.66 0', drop: '0 .26@.26 .24@.66 0', at: [0.26], free: 0.6 },
  stance: { sec: 0.7, weapon: true, r: 'guard rest@.3 back@.5 back@.75 guard', l: 'fistIn palmOut@.34 palmOut@.75 fistIn', yaw: '0 -.6@.36 -.6@.75 0', bend: '0 .12@.36 .12@.75 0', drop: '0 .26@.36 .26@.75 0', at: [0.2], free: 0.6, open: true },
  swear: { sec: 0.95, weapon: true, r: 'guard salute@.24 salute@.7 guard', l: 'fistIn chest@.26 chest@.7 fistIn', bend: '0 .1@.26 0', head: '0 .25@.3 0@.6 0', at: [0.36], free: 0.66 },
  salute: { sec: 1.1, weapon: true, r: 'guard salute@.22 salute@.5 lowF@.66 lowF@.82 guard', l: 'fistIn back@.24 back@.82 fistIn', bend: '0 -.04@.24 .3@.42 .02@.62 0', head: '0 .35@.42 0@.62 0', at: [0.44], free: 0.72 },
  shroud: { sec: 0.8, open: true, r: 'guard back@.25 back@.6 guard', l: 'fistIn spread@.18 face@.38 face@.6 spreadLo@.78 fistIn', yaw: '0 .25@.2 -.6@.4 -.5@.6 0', bend: '0 .3@.4 .35@.6 0', drop: '0 .06@.2 .32@.42 .34@.6 0', head: '0 .3@.4 0', at: [0.38], free: 0.62 },
  lotus: { sec: 1.6, open: true, r: 'guard pray@.2 pray@.34 palmUp@.5 palmUp@.8 guard', l: 'mirror', bend: '0 .1@.3 -.05@.6 0', head: '0 .35@.4 .1@.7 0', at: [0.44], free: 0.82, flair: [['hop', 0.14, 0.94, 0.7]] },
  drink: { sec: 1.05, r: 'guard rest@.2 rest@.8 guard', l: 'fistHip mouth@.26 mouth@.56 fistHip@.76 fistHip', yaw: '0 -.12@.3 0', bend: '0 -.2@.32 -.26@.56 .1@.8 0', head: '0 -.35@.32 -.4@.56 .1@.8 0', at: [0.4], free: 0.7 },
  whistle: { sec: 0.95, r: 'guard rest@.2 rest@.8 guard', l: 'fistIn mouth@.24 mouth@.44 reach@.6 reach@.76 fistIn', yaw: '0 .1@.24 -.4@.6 0', bend: '0 -.1@.3 .1@.6 0', head: '0 -.25@.32 0@.6 0', at: [0.48], free: 0.7 },
  command: { sec: 0.75, weapon: true, r: 'guard shoulder@.26 point@.44 point@.68 guard', yaw: '0 -.4@.26 .35@.45 0', bend: '0 -.06@.26 .14@.45 0', at: [0.42], free: 0.62 },
  bleedpalm: { sec: 0.95, r: 'guard level@.24 level@.34 sideR@.48 sideR@.66 guard', l: 'fistIn orbR@.24 orbR@.36 fistUp@.54 fistUp@.7 fistIn', yaw: '0 .2@.26 -.3@.5 0', bend: '0 .25@.28 -.1@.54 0', head: '0 .3@.28 -.2@.56 0', at: [0.46], free: 0.7 },
  plantdown: { sec: 0.85, open: true, r: 'guard back@.3 back@.66 guard', l: 'fistIn chest@.18 palmDown@.42 palmDown@.62 fistIn', yaw: '0 -.35@.42 0', bend: '0 .7@.42 .7@.62 0', drop: '0 .46@.4 .46@.64 0', head: '0 .2@.42 0', at: [0.44], free: 0.66 },
  wingbeat: { sec: 1.0, open: true, r: 'guard wide@.16 palmSky@.34 palmSky@.42 spreadLo@.54 spreadLo@.7 guard', l: 'mirror', bend: '0 .1@.2 -.3@.38 .35@.55 0', drop: '0 .2@.2 0@.38 .16@.7 0', at: [0.52], free: 0.74, flair: [['hop', 0.4, 0.78, 0.55]] },
  // ==== steps ==================================================================================
  vanish: { sec: 0.5, open: true, r: 'guard chest@.2 back@.6 guard', l: 'mirror', yaw: '0 .5@.2 0', bend: '0 .4@.18 0', drop: '0 .34@.18 .1@.6 0', at: [0.2], free: 0.56, iframes: [0, 0.6] },
  bolt: { sec: 0.55, r: 'guard back@.16 back@.6 guard', l: 'mirror', bend: '0 .6@.14 .5@.6 0', drop: '0 .3@.14 .2@.6 0', at: [0.16], free: 0.66, iframes: [0, 0.6], go: [1.2, 0.05, 0.3], flair: [['lean', 0, 0.7, 0.3]] },
  backstab: { sec: 0.95, weapon: true, r: 'guard back@.14 overPt@.36 overPt@.44 plant@.54 plant@.7 guard', l: 'fistIn chest@.2 reach@.38 pull@.54 fistIn', yaw: '0 .4@.14 -.5@.38 .3@.54 0', bend: '0 .45@.14 -.05@.38 .4@.54 0', drop: '0 .36@.14 .08@.38 .16@.54 0', at: [0.16, 0.52], free: 0.72, aim: 0.5, iframes: [0, 0.4] },
};

export type MotionId = keyof typeof M & string;
export const MOTIONS: Record<string, MotionSpec> = M;

// ---- sampling ------------------------------------------------------------------------------
interface Track {
  grip: [number, V3][];
  dir: [number, V3][];
  normal: [number, V3][];
}
const track = (keys: HandKeys, armed: boolean): Track => {
  const out: Track = { grip: [], dir: [], normal: [] };
  for (const k of keys) {
    const h = resolve(k.s, armed);
    out.grip.push([k.t, h.grip]);
    out.dir.push([k.t, h.dir]);
    out.normal.push([k.t, h.normal]);
  }
  return out;
};
const sample = (t: Track, u: number, w = 1): HandPose => ({ grip: sampleV3(t.grip, u), dir: nrm(sampleV3(t.dir, u)), normal: nrm(sampleV3(t.normal, u)), w });
/** The same thing done by the other hand. */
const flipHand = (h: HandPose): HandPose => ({ ...h, grip: [-h.grip[0], h.grip[1], h.grip[2]], dir: [-h.dir[0], h.dir[1], h.dir[2]], normal: [-h.normal[0], h.normal[1], h.normal[2]] });

/** Fold a hand in and out at the very ends, so the motion joins the guard without a jump. */
const ends = (u: number) => Math.min(1, u / 0.1) * Math.min(1, (1 - u) / 0.12);

/** Build the pose function for a motion: u runs 0..1. */
function poser(m: MotionSpec) {
  const rk = handKeys(m.r);
  const own = m.l && m.l !== 'mirror' && m.l !== 'echo' ? handKeys(m.l) : null;
  const yaw = curve(m.yaw), bend = curve(m.bend), drop = curve(m.drop), head = curve(m.head);
  const draw = curve(m.bow?.draw), pitch = curve(m.bow?.pitch);
  const cache = new Map<string, Track>();
  const get = (k: string, keys: HandKeys, armed: boolean) => {
    const id = k + (armed ? 1 : 0);
    let t = cache.get(id);
    if (!t) cache.set(id, (t = track(keys, armed)));
    return t;
  };
  return (u: number): ProcPose => {
    const c = motionCtx, w = Math.max(0, ends(u));
    const body: ProcPose = { spineYaw: yaw ? sampleF(yaw, u) : 0, spinePitch: bend ? sampleF(bend, u) : 0, hipsDrop: drop ? sampleF(drop, u) : 0, headPitch: head ? sampleF(head, u) : 0 };
    if (draw && c.bow) {
      const d = sampleF(draw, u), up = pitch ? sampleF(pitch, u) : 0;
      if (c.bow === 'bow') {
        const p = drawPose(d, up, w);
        return { ...p, spineYaw: (p.spineYaw ?? 0) + (body.spineYaw ?? 0), spinePitch: body.spinePitch, hipsDrop: body.hipsDrop, headPitch: p.headPitch, bowDraw: d };
      }
      // A crossbow at the shoulder, kicking as it looses.
      const kick = d < 0.05 && u > m.at[0] - 0.02 ? Math.max(0, 1 - (u - m.at[0]) / 0.12) : 0;
      const dir = nrm([0.02, Math.sin(up) + kick * 0.25, Math.cos(up)]);
      return { ...body, right: { grip: [-0.12, 1.36 + up * 0.12, 0.2 - kick * 0.08], dir, normal: [0, 1, 0.1], w }, headPitch: -up * 0.4 };
    }
    const right = sample(get('r', rk, c.right), u, w);
    let left: HandPose;
    if (m.l === 'mirror') left = flipHand(sample(get('r', rk, c.left), u, w));
    else if (m.l === 'echo') left = flipHand(sample(get('r', rk, c.left), Math.max(0, u - (m.lag ?? 0.09)), w));
    else if (own) left = flipHand(sample(get('l', own, c.left), u, w));
    else {
      // Counterbalance: the free hand goes back as the working hand goes out.
      const g = right.grip;
      const s = resolve({ g: [-0.3 - Math.max(0, g[2] - 0.2) * 0.35, 1.0 + (g[1] - 1.1) * 0.3, 0.26 - (g[2] - 0.2) * 0.75] }, c.left);
      left = flipHand({ ...s, w: w * 0.85 });
    }
    // He sinks, and his shoulders with him: hands held high go down too (hands near the ground are where they're meant to be).
    const sink = (body.hipsDrop ?? 0) * 0.75 + Math.max(0, body.spinePitch ?? 0) * 0.12;
    for (const h of [right, left]) h.grip = [h.grip[0], h.grip[1] - sink * Math.max(0, Math.min(1, (h.grip[1] - 0.95) / 0.3)), h.grip[2]];
    // A shield stays on its arm unless the move is made with that arm.
    const pose: ProcPose = { ...body, right, left: c.shield && !own ? undefined : left, curl: { r: c.right ? undefined : m.open ? 0.1 : 0.95, l: c.left || c.shield ? undefined : m.open ? 0.1 : own || m.l ? 0.75 : 0.45 } };
    return m.side && c.flip ? mirrorPose(pose) : pose;
  };
}

export const MOTION_PREFIX = 'sk_m_';
/** The action id that plays a motion. */
export const motionAction = (id: string) => MOTION_PREFIX + id;
export const motionOf = (action: string | undefined): MotionSpec | undefined => (action?.startsWith(MOTION_PREFIX) ? M[action.slice(MOTION_PREFIX.length).split('~')[0]] : undefined);

/** Turn a motion into an action. `ev` names its beats (the older classes listen for their own). */
export function motionDef(id: string, ev = 'cast'): Omit<ActionDef, 'id'> {
  const m = M[id];
  if (!m) throw new Error(`no skill motion "${id}"`);
  // With a clip under it the action runs on the clip's clock.
  const [clip, a, b] = m.clip ?? [undefined, 0, m.sec];
  const len = b - a;
  const at = (u: number) => a + u * len;
  const pose = poser(m);
  const deep = Math.max(0, ...(curve(m.drop) ?? []).map(([, v]) => v));
  return {
    dur: b, startAt: a, stamina: 0, clip, layer: true,
    proc: (t) => pose(Math.max(0, Math.min(1, (t * b - a) / len))),
    events: m.at.map((u) => ({ at: at(u), name: ev })),
    cancel: at(m.free), track: at(m.aim ?? m.at[0]),
    boost: m.go ? { dist: m.go[0], from: at(m.go[1]), to: at(m.go[2]) } : undefined,
    flair: m.flair?.map(([kind, from, to, amt]) => ({ kind, from: at(from), to: at(to), amt })),
    iframes: m.iframes ? [at(m.iframes[0]), at(m.iframes[1])] : undefined,
    // Said standing up, a spell doesn't root you: the legs walk on under it.
    mobile: m.weapon || m.clip || m.go || m.hyper || m.flair || m.iframes || deep > 0.3 ? undefined : 0.45,
    hyper: m.hyper, weaponSpeed: m.weapon, clipTiming: clip ? { speed: len / m.sec } : undefined,
  };
}

for (const id of Object.keys(M)) ACTIONS[motionAction(id)] = { id: motionAction(id), ...motionDef(id) };

/** A motion whose beats answer to another event name; returns the action id. */
export function motionAs(id: string, ev: string): string {
  const aid = `${motionAction(id)}~${ev}`;
  ACTIONS[aid] ??= { id: aid, ...motionDef(id, ev) };
  return aid;
}

/** Which empty hand a motion casts with, or null if the weapon (or the fist) does it. */
export function castingHand(id: string): 'left' | 'both' | null {
  const m = MOTIONS[id];
  if (!m?.open) return null;
  // The right hand rests or hangs back: the left is doing the work.
  return m.r.split(' ').some((s: string) => /^(palm|orb|reach|spread|wide|pray|chest)/.test(s) && !/^wideHi/.test(s)) ? 'both' : 'left';
}
