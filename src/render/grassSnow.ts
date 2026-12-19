import type { DataTexture } from 'three';

export const fieldMap = { value: null as DataTexture | null };
// Near blades and distant clumps share the same snow load in world space.
export const grassSnow = { value: 0 };
export const grassSnowGL = /* glsl */ `
uniform float snowLoad;
float drift(vec2 base){
 float shelter=sin(dot(base,vec2(.57,.34))+.59*sin(base.y))*.09
              +cos(dot(base,vec2(.9,-1.3)))*.055;
 return smoothstep(.015,.94,snowLoad*(1.+shelter));
}
vec3 frosted(vec3 colour,float load,float tip,float light){
 vec3 ice=vec3(.82,.86,.90)*(.74+.26*light)*(.74+.26*tip);
 return mix(colour,ice,load*(.61+.33*tip));
}
`;
