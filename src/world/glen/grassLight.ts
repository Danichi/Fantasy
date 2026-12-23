import { GRAVEWOOD_GL } from './glenlands';
// Both grass layers use the terrain's moving directional shadow. The village
// also has a separate cached depth pass, which contains no woodland meshes.
export const grassLightVertex = `
#include <shadowmap_pars_vertex>
varying float woodlandWeight; varying float fenWeight;
// The field survey's tone channel holds canopy closure wherever nothing is sown.
float woodShade(vec4 plot){
 return (1.-smoothstep(.02,.05,plot.r))*(1.-smoothstep(.1,.4,plot.b))*smoothstep(.1,.3,plot.g);
}
void grassLight(vec3 p, float openness, float wood){
 fenWeight = 1.-smoothstep(150.,218.,length((p.xz-${GRAVEWOOD_GL})*vec2(.96,1.05)));
 woodlandWeight = max(wood,1.-smoothstep(.78,1.,length((p.xz-vec2(242.,-33.))/vec2(66.,105.))))
                 *smoothstep(.01,.25,1.-openness);
 #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
 vDirectionalShadowCoord[0]=directionalShadowMatrix[0]*vec4(p+vec3(0.,directionalLightShadows[0].shadowNormalBias,0.),1.);
 #endif
}
`;

export const grassLightFragment = `
#include <common>
#include <packing>
#include <shadowmap_pars_fragment>
varying float woodlandWeight; varying float fenWeight;
vec3 filterGrass(vec3 c){
 // Sour ground: whatever grows there is thin and grey-olive.
 c=mix(c,(dot(c,vec3(.3,.6,.1))*vec3(.86,.76,.47)),.78*fenWeight);
 float direct=1.;
 #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
 DirectionalLightShadow s=directionalLightShadows[0];
 direct=getShadow(directionalShadowMap[0],s.shadowMapSize,s.shadowIntensity,s.shadowBias,s.shadowRadius,vDirectionalShadowCoord[0]);
 #endif
 // In shade, skylight replaces the warm transmitted light at the blade tips.
 float shade=1.-direct;
 float luma=dot(c,vec3(.21,.72,.07));
 vec3 muted=mix(c,vec3(luma),.18+.12*shade);
 vec3 understory=muted*mix(vec3(.41,.46,.54),vec3(.78,.77,.84),direct);
 return mix(c*mix(vec3(.55,.61,.73),vec3(1.),direct),understory,woodlandWeight);
}
`;
