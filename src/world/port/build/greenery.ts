import * as THREE from 'three';
import { fbm } from '../../../core/math';
import { worldHeightFn } from '../../terrainHeight';
import { ACADEMY_FRAME, CASTLE_FRAME, PARADE, STREETS, along, inFrame, localGround, pavingAt, shoreAt, streetAt, at } from '../../portCity';
import type { PortYard } from './context';
import { TINT, mix, tone } from './mason';
import { bush, cypress, seeded, tree } from './parts';
import { builtOver } from './town';

// Cypress, olive and garden: the green that threads the stone. Trees stand in
// the gaps the houses leave, thicker up the slopes, never in a street, a court
// or a doorway. The wild meadow and grass around belong to the world's own
// vegetation (glen/stylizedNature.ts).
export function buildGreenery(y: PortYard) {
  const { m } = y, r = seeded(4141), taken: [number, number, number][] = [];
  const free = (u: number, v: number, pad: number) => shoreAt(u, v).land > 5 && streetAt(u, v).edge > 1.2 && !builtOver(u, v, pad) && !taken.some(([a, b, q]) => (a - u) ** 2 + (b - v) ** 2 < (q + pad) ** 2);
  const plant = (kind: 'cypress' | 'broad' | 'olive', u: number, v: number, h: number, solid = true) => {
    if (v > 112 && v < 240 && Math.abs(u - (5.6 - 0.417 * (246.4 - v))) < 8) return; // the brow's view of the gate stays open
    const g = localGround(u, v);
    if (kind === 'cypress') cypress(m, u, g, v, h, r); else tree(m, u, g, v, h, kind, r);
    taken.push([u, v, kind === 'cypress' ? 1 : h * 0.3]);
    if (solid) m.solid(0.5, 3, 0.5, u, g, v);
  };
  // Cypress stand in files: along the Academy's walls, up its steps, round the castle hill.
  const file = (pts: [number, number][], gap: number, h: number) => { for (const p of along(pts, gap, 1)) if (free(p.u, p.v, 0.7) && r() < 0.86) plant('cypress', p.u + (r() - 0.5) * 0.8, p.v + (r() - 0.5) * 0.8, h * (0.8 + r() * 0.45)); };
  const A = ACADEMY_FRAME, a = (x: number, z: number) => inFrame(A, x, z), P = (x: number, z: number) => inFrame(PARADE, x, z);
  file([a(-A.hu - 7, -30), a(-A.hu - 7, 38), a(-40, 41), a(-8, 41)], 4.2, 11);
  file([a(52, 41), a(A.hu + 7, 39), a(A.hu + 8, -34)], 3.8, 12);
  file([a(A.hu + 14, 30), a(A.hu + 14, -30)], 4.4, 11);
  file([P(-PARADE.hu - 7, -8), P(-PARADE.hu - 7, 20), P(-14, 20)], 4.4, 9);
  file([P(12, 20), P(PARADE.hu + 7, 20), P(PARADE.hu + 7, -10)], 4.4, 9);
  for (const s of ['riseTop', 'west', 'highWay'] as const) for (const side of [-1, 1]) for (const p of along(STREETS.find((q) => q.id === s)!.pts, 9, 4)) {
    const u = p.u - p.dir[1] * side * 5.6, v = p.v + p.dir[0] * side * 5.6;
    if (r() < 0.7 && free(u, v, 0.8)) plant('cypress', u, v, 7 + r() * 4);
  }
  // Everything else grows where the houses left room.
  let grown = 0;
  for (let v = -430; v < 235; v += 7.5) for (let u = -270; u < 205; u += 7.5) {
    const pu = u + (r() - 0.5) * 7, pv = v + (r() - 0.5) * 7, k = r();
    if (streetAt(pu, pv).edge > 60 && k > 0.4) continue;
    const slope = Math.abs(localGround(pu + 3, pv) - localGround(pu - 3, pv)) + Math.abs(localGround(pu, pv + 3) - localGround(pu, pv - 3)), paved = pavingAt(...at(pu, pv)) > 0.6, south = pv > 130;
    if (k > (paved ? 0.34 : slope > 2 ? 0.62 : 0.4) || !free(pu, pv, 1.7) || grown > 620) continue;
    const pickKind = r(), kind = south ? (pickKind < 0.45 ? 'olive' : pickKind < 0.75 ? 'cypress' : 'broad') : pickKind < 0.3 ? 'cypress' : pickKind < 0.42 ? 'olive' : 'broad';
    plant(kind, pu, pv, kind === 'cypress' ? 7 + r() * 6 : kind === 'olive' ? 4.2 + r() * 1.6 : 5 + r() * 3.4);
    grown++;
    for (let i = 0; i < 3; i++) { const bu = pu + (r() - 0.5) * 7, bv = pv + (r() - 0.5) * 7; if (streetAt(bu, bv).edge > 0.8 && shoreAt(bu, bv).land > 4 && !builtOver(bu, bv, 0.4)) bush(m, bu, localGround(bu, bv), bv, 0.9 + r() * 0.9, r() < 0.12 ? 'lavender' : r() < 0.3 ? 'ivy' : 'broad'); }
  }
  // The slopes round about: thickets of holm oak and pine, seen from the harbour and the sea more
  // than walked through, so each is a few cards. They gather in the folds and thin out on the tops.
  for (let i = 0; i < 9000 && taken.length < 3600; i++) {
    const u = -900 + r() * 1010, v = -1010 + r() * 1290, thick = fbm(u * 0.011 + 3, v * 0.011 + 8, 3);
    if (thick < 0.4 + r() * 0.12 || !free(u, v, 1.4) || (v > 105 && u > -75)) continue; // the brow keeps its view
    const [wx, wz] = at(u, v), g = worldHeightFn(wx, wz);
    if (wx < 3720 && wz < 600) continue; // the coast has its own woods, and a stag to be seen (world/coast)
    if (g < 7 || Math.hypot(u, v) < 210 && v > -330) continue;
    const h = 4.5 + r() * 4.5, dark = tone(mix(TINT.leaf, 0x6f8450, 0.35 + r() * 0.4), 0.62 + r() * 0.3), slim = r() < 0.16;
    if (slim) cypress(m, u, g - 0.3, v, h * 1.3, r);
    else {
      m.beam('timber', [u, g - 0.4, v], [u, g + h * 0.5, v], h * 0.05, h * 0.05, TINT.dark, 4);
      for (let k = 0; k < 4; k++) { const q = (k / 4) * Math.PI * 2 + r(), o = k ? h * 0.2 : 0; m.leaves('broad', h * 0.98, h * 0.82, u + Math.cos(q) * o, g + h * (k ? 0.12 : 0.3), v + Math.sin(q) * o, q + 0.7, dark); }
    }
    taken.push([u, v, h * 0.22]);
  }
  chimneySmoke(y);
  // Scrub over the castle's hill.
  for (let i = 0; i < 170; i++) {
    const q = r() * Math.PI * 2, d = 58 + r() * 62, u = CASTLE_FRAME.at[0] + Math.cos(q) * d, v = CASTLE_FRAME.at[1] + Math.sin(q) * d * 0.85;
    if (shoreAt(u, v).land > 10 && streetAt(u, v).edge > 1.5 && !builtOver(u, v, 1)) { if (r() < 0.24) plant(r() < 0.4 ? 'cypress' : 'broad', u, v, 5 + r() * 3, false); else bush(m, u, localGround(u, v), v, 1.4 + r() * 1.5); }
  }
}

/** Hearth smoke leaning off a few roofs on the sea wind: one draw for the whole town. */
function chimneySmoke(y: PortYard) {
  const from: [number, number, number][] = [[-96, -20, 17], [-128, 30, 17], [-70, 62, 17], [-150, -44, 18], [-60, -120, 18], [-92, -210, 18], [-40, -300, 18]], PUFFS = 14;
  const pos: number[] = [], phase: number[] = [];
  from.forEach(([u, v, up], i) => { const g = localGround(u, v); for (let k = 0; k < PUFFS; k++) { pos.push(u, g + up, v); phase.push(k / PUFFS + i * 0.137); } });
  const geo = y.own(new THREE.BufferGeometry());
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('phase', new THREE.Float32BufferAttribute(phase, 1));
  const mat = y.own(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uDay: { value: 1 }, uHalf: { value: 540 } },
    vertexShader: /* glsl */ `attribute float phase; uniform float uT, uHalf; varying float vA; varying float vS;
      void main(){ float t = fract(uT * .045 + phase); vS = phase * 37.; vec3 p = position; p.y += 26. * pow(t, .8); p.x -= 15. * t * t; p.z += 9. * t * t + sin(t * 9. + phase * 40.) * t;
      vA = smoothstep(0., .08, t) * pow(1. - t, 1.4); vec4 q = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * q; gl_PointSize = min(uHalf * .3, (1.3 + 7.5 * t) * projectionMatrix[1][1] * uHalf / max(1., -q.z)); }`,
    fragmentShader: /* glsl */ `uniform float uDay; varying float vA; varying float vS;
      void main(){ vec2 c = gl_PointCoord * 2. - 1.; float r = length(c) + .16 * sin(atan(c.y, c.x) * 5. + vS); float a = (1. - smoothstep(.15, 1., r)) * vA * .2; if (a < .004) discard; gl_FragColor = vec4(vec3(.74, .77, .82) * (.12 + .88 * uDay), a);
      #include <colorspace_fragment>
      }`,
  }));
  const puffs = new THREE.Points(geo, mat); puffs.frustumCulled = false; puffs.onBeforeRender = (r) => { mat.uniforms.uHalf.value = (r.getRenderTarget()?.height ?? r.domElement.height) / 2; }; y.m.root.add(puffs);
  y.moving.push((t, night) => { mat.uniforms.uT.value = t; mat.uniforms.uDay.value = 1 - night; });
}
