import * as T from 'three';
import bake from './lanternBake.json';
import type { Crossing } from '../landscape/layout';

const transfer = new T.DataTexture(
  Uint8Array.from(atob(bake.rgba), (c) => c.charCodeAt(0)),
  bake.width,
  bake.rows,
);
transfer.magFilter = transfer.minFilter = T.LinearFilter;
transfer.needsUpdate = true;

export const lanternLight = { value: 1 };
const finishes = new WeakMap<T.MeshStandardMaterial, T.MeshStandardMaterial>();

// The five vaults repeat one chart. Only the inside curve and straight inner
// walls use it. Keep moving sun, shadow maps and the current sky intensity.
export function lanternStone(base: T.MeshStandardMaterial, c: Crossing, span: number, spring: number) {
  const cached = finishes.get(base);
  if (cached) return cached;
  const stone = base.clone();
  stone.customProgramCacheKey = () => 'lantern-vault-1';
  stone.onBeforeCompile = (shader) => {
    shader.uniforms.vaultChart = { value: transfer };
    shader.uniforms.vaultEnabled = lanternLight;
    shader.uniforms.vaultLayout = { value: new T.Vector4(c.at[0], spring, c.at[1], span) };
    shader.uniforms.vaultSize = { value: new T.Vector3(bake.radius, bake.leg, bake.depth) };
    shader.vertexShader =
      'varying vec3 vStone;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      vStone = (modelMatrix * vec4(transformed,1.)).xyz;`,
      );
    shader.fragmentShader =
      `
      varying vec3 vStone;
      uniform sampler2D vaultChart;
      uniform float vaultEnabled;
      uniform vec4 vaultLayout;
      uniform vec3 vaultSize;
    ` +
      shader.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
        vec3 bay = vStone - vaultLayout.xyz;
        bay.x = mod(bay.x + .5* vaultLayout.w, vaultLayout.w) - .5*vaultLayout.w;
        float radius = vaultSize.x;
        float leg = vaultSize.y;
        float depth = vaultSize.z;
        // Follow the river and break up the absorption front using the stone grain.
        float grain = dot(diffuseColor.rgb,vec3(.3,.6,.1));
        float waterHeight = bay.y + leg - .012*max(0.,110.-vStone.z);
        float tide = waterHeight + clamp(grain-.31,-.23,.23)
                     + .06*sin(3.1*vStone.x + 4.6*vStone.z);
        float wet = (1.-smoothstep(.02,1.18,tide))*vaultEnabled;
        float film = (1.-smoothstep(.01,.38,tide))*vaultEnabled;
        diffuseColor.rgb *= mix(vec3(1.),vec3(.48,.55,.52),wet);
        roughnessFactor = mix(roughnessFactor,.49,wet);
        roughnessFactor = mix(roughnessFactor,.19,film);
      `,
        )
        .replace(
          '#include <lights_fragment_maps>',
          `#include <lights_fragment_maps>
        float height = max(bay.y,0.);
        float shell = abs(length(vec2(bay.x,height))-radius);
        float vault = (1.-smoothstep(.05,.32,shell)) *
                      (1.-smoothstep(.5*depth-.18,.5*depth+.08,abs(bay.z))) * vaultEnabled;
        float arc = atan(height, max(.001,abs(bay.x))) * radius + min(0.,bay.y);
        float run = 2.*leg + PI*radius;
        float u = (leg+arc)/run;
        vec2 chart = vec2(bay.x>0.?1.-u:u, .5+bay.z/depth);
        vec3 energy = mix(vec3(1.),texture2D(vaultChart,chart).rgb,vault);
        irradiance *= energy;
        iblIrradiance *= energy;
        radiance *= energy;
      `,
        );
  };
  finishes.set(base, stone);
  return stone;
}
