// The colours of the grass beyond the Glen and the coast, by the kind of land:
// the same broad fields of colour as the ground under it (render/palette.ts).
import { MEADOW_FIELD_GLSL } from '../../render/palette';

/** `t`: 0 at the root, 1 at the tip. `kind`: 0 temperate, 0.33 alpine, 0.66 jungle and wetland, 1 dry. */
export const wildTintGL = `
uniform sampler2D uNoise;
${MEADOW_FIELD_GLSL}
vec3 wildGrass(vec2 p,float kind,float t,float shade){
 vec4 n=texture2D(uNoise,p*.004);
 vec3 root=vec3(.105,.2,.075),body=mix(vec3(.19,.35,.1),vec3(.28,.41,.12),n.r);
 vec3 tip=mix(vec3(.5,.6,.2),vec3(.66,.6,.28),smoothstep(.55,.85,n.g));
 vec3 field=meadowTint(p,uNoise);
 // (no paler than the Glen's, so the two meet unseen)
 body*=field*vec3(.86,.88,.8);tip*=field*vec3(.8,.82,.74);
 float alpine=smoothstep(.2,.4,kind)*(1.-smoothstep(.5,.6,kind));
 float lush=smoothstep(.55,.7,kind)*(1.-smoothstep(.8,.95,kind));
 float dry=smoothstep(.85,1.,kind);
 body=mix(body,vec3(.16,.3,.16),alpine);tip=mix(tip,vec3(.42,.56,.36),alpine);
 body=mix(body,vec3(.06,.24,.08),lush);tip=mix(tip,vec3(.2,.46,.12),lush);
 body=mix(body,vec3(.42,.36,.14),dry);tip=mix(tip,vec3(.78,.66,.34),dry);
 vec3 c=t<.5?mix(root,body,t*2.):mix(body,tip,t*2.-1.);
 return pow(c*mix(.9,1.08,shade)*1.1,vec3(.4545));
}
`;
