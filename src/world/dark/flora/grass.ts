import * as THREE from 'three';
import { DARK_U } from '../../../render/darkSky';
import { darkGL } from '../surfaces';
import { rng } from './noise';

/** A clump of dead grass: thin blades, long cured, all blown a little to leeward (+x). `seg` bends per blade. */
export function tuftGeometry(seed: number, blades: number, seg: number, wide: number) {
  const r = rng(seed), P: number[] = [], N: number[] = [], U: number[] = [], I: number[] = [];
  for (let b = 0; b < blades; b++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * 0.24, x0 = Math.cos(a) * d, z0 = Math.sin(a) * d;
    const tall = (0.3 + r() * 0.55) * (1 - d * 1.2), out = 0.12 + r() * 0.85 + (r() < 0.15 ? 0.9 : 0), dir = a + (r() - 0.5) * 1.6, tint = r();
    const dx = Math.cos(dir) * out + 0.35, dz = Math.sin(dir) * out, w = wide * (0.6 + r() * 0.7), face = r() * 6.28, fx = Math.cos(face), fz = Math.sin(face);
    let start = P.length / 3;
    for (let s = 0; s <= seg; s++) {
      const t = s / seg, h = tall * (t - 0.28 * out * t * t), q = tall * 0.62 * t * t, ww = w * (1 - t * 0.92);
      for (const e of s === seg ? [0] : [-1, 1]) {
        P.push(x0 + dx * q + fx * ww * e, h - 0.03, z0 + dz * q + fz * ww * e);
        N.push(dx * 0.35 + fz * e * 0.5, 0.85, dz * 0.35 - fx * e * 0.5);
        U.push(tint, t);
      }
      if (s) {
        if (s === seg) I.push(start - 2, start - 1, start);
        else I.push(start - 2, start - 1, start, start - 1, start + 1, start);
      }
      start = P.length / 3;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('blade', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  g.computeBoundingSphere();
  return g;
}

export function grassMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, side: THREE.DoubleSide });
  m.name = 'dark-grass';
  m.userData.styleSoftness = 0;
  m.userData.styleRim = 0;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, DARK_U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec2 blade; varying vec2 vBl; varying vec3 vDW, vDN; uniform float dkTime;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec3 o=vec3(0.);
        #ifdef USE_INSTANCING
          o=instanceMatrix[3].xyz;
        #endif
        float g=sin(dkTime*1.3+o.x*.21+o.z*.13)+.5*sin(dkTime*3.7+o.x*.9+blade.x*9.);
        transformed.x+=(.035*g+.03)*blade.y*blade.y; transformed.z+=.018*sin(dkTime*2.9+blade.x*17.+o.z)*blade.y*blade.y; }`)
      .replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 w=vec4(transformed,1.); vec3 n=objectNormal;
        #ifdef USE_INSTANCING
          w=instanceMatrix*w; n=mat3(instanceMatrix)*n;
        #endif
        vDW=(modelMatrix*w).xyz; vDN=n; vBl=blade; }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vBl; varying vec3 vDW, vDN; ${darkGL} vec3 dGlow;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      vec3 straw=mix(vec3(.225,.145,.070),vec3(.40,.285,.155),vBl.x);
      straw=mix(straw,vec3(.17,.135,.105),smoothstep(.45,.7,dN(vDW*.35)));
      vec3 col=mix(vec3(.030,.020,.013),straw,smoothstep(0.,.75,vBl.y));
      diffuseColor.rgb*=col;
      // Sun through the blades, when you look into it.
      vec3 eye=normalize(vDW-cameraPosition);
      dGlow=col*pow(max(0.,dot(eye,dkSun)),4.)*mix(vec3(.75,.33,.24),vec3(1.25,.27,.07),dkNight)*vBl.y*.9;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nnormal=normalize((viewMatrix*vec4(normalize(vDN),0.)).xyz);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance+=dGlow;`);
  };
  m.customProgramCacheKey = () => 'dark-grass';
  return m;
}
