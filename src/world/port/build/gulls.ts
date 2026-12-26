import * as THREE from 'three';
import { mulberry32 } from '../../../core/math';
import type { PortYard } from './context';

/** Gulls wheeling over the boats: one draw, flown in the shader. */
export function gulls(y: PortYard) {
  // u, height, v, how many, how wide they range
  const flocks: [number, number, number, number, number][] = [[88, 15, 98, 9, 26], [120, 17, -220, 8, 34], [40, 14, -90, 6, 28], [440, 34, -440, 7, 30], [30, 16, -330, 5, 24]];
  // A bird: body, two-part wings, tail. x runs along the wing, z ahead.
  const P = [0, 0.02, 0.24, -0.06, 0, -0.05, 0.06, 0, -0.05, 0, 0, -0.32, 0.05, 0.02, 0.1, 0.05, 0.02, -0.08, 0.34, 0.02, -0.04, 0.34, 0.02, 0.12, 0.78, 0.02, -0.12], grey = [0.95, 0.93, 0.93, 0.8, 0.62, 0.62, 0.66, 0.72, 0.1];
  const pos = [...P], tone = [...grey]; for (let i = 4; i < 9; i++) { pos.push(-P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); tone.push(grey[i]); }
  const wing = (a: number, b: number, c: number, d: number, e: number) => [a, b, c, a, c, d, d, c, e], g = new THREE.InstancedBufferGeometry(), r = mulberry32(61);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('shade', new THREE.Float32BufferAttribute(tone, 1)); g.setIndex([0, 1, 2, 1, 3, 2, ...wing(4, 5, 6, 7, 8), ...wing(9, 10, 11, 12, 13)]);
  const ring: number[] = [], gait: number[] = [];
  for (const [u, h, v, n, range] of flocks) for (let i = 0; i < n; i++) { ring.push(u + (r() - 0.5) * range, h + (r() - 0.3) * 9, v + (r() - 0.5) * range, 7 + r() * range * 0.6); gait.push((r() < 0.5 ? -1 : 1) * (0.16 + r() * 0.14), r() * 6.3); }
  g.setAttribute('ring', new THREE.InstancedBufferAttribute(new Float32Array(ring), 4)); g.setAttribute('gait', new THREE.InstancedBufferAttribute(new Float32Array(gait), 2)); g.instanceCount = gait.length / 2;
  const clock = { value: 0 }, mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  mat.onBeforeCompile = (s) => {
    s.uniforms.clock = clock;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float shade; attribute vec4 ring; attribute vec2 gait; uniform float clock; varying float vShade;').replace('#include <begin_vertex>', /* glsl */ `
      float t = clock * gait.x + gait.y, beat = smoothstep(.1, .7, sin(clock * .5 + gait.y * 5.)), flap = sin(clock * 9. + gait.y * 9.) * mix(.08, .55, beat);
      vec3 transformed = position * 1.05; float out_ = abs(transformed.x);
      transformed.y += out_ * (flap + .12) - max(0., out_ - .34) * (.35 + flap * .7);
      float bank = -sign(gait.x) * .35, c = cos(bank), q = sin(bank); transformed.xy = mat2(c, q, -q, c) * transformed.xy;
      vec2 ahead = vec2(-sin(t), cos(t)) * sign(gait.x), side = vec2(ahead.y, -ahead.x);
      transformed = vec3(ring.x + cos(t) * ring.w, ring.y + sin(clock * .31 + gait.y * 3.) * 1.6 + transformed.y, ring.z + sin(t) * ring.w) + vec3(side.x, 0., side.y) * transformed.x + vec3(ahead.x, 0., ahead.y) * transformed.z;
      vShade = shade;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vShade;').replace('#include <color_fragment>', 'diffuseColor.rgb *= vShade;');
  };
  const birds = new THREE.Mesh(g, mat); birds.name = 'Gulls'; birds.frustumCulled = false;
  y.own(g); y.own(mat); y.m.root.add(birds);
  y.moving.push((t, night) => { clock.value = t; birds.visible = night < 0.6; });
}
