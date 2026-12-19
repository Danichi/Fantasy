import * as T from 'three';

// Sample the same displacement at every attachment point so petals and buds
// follow their stems. Use the same shader for the sun shadow pass.
export function plantMotion(material: T.Material, wind: T.Vector2, veins = false) {
  material.customProgramCacheKey = () => (veins ? 'veined' : 'breeze');
  material.onBeforeCompile = (s) => {
    s.uniforms.gardenWind = { value: wind };
    s.vertexShader =
      'uniform vec2 gardenWind; varying vec2 bladeUV;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
 bladeUV=uv;
 vec3 gardenPos=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
 float wave=sin(dot(gardenPos.xz,vec2(1.7,.68))+gardenWind.x*2.05)
 +.32*sin(gardenPos.z*4.5+gardenWind.x*3.63);
 vec3 bend=vec3(1.,-.06,.46)*wave*(.009+.024*gardenWind.y)*smoothstep(.16,1.18,gardenPos.y);
 mat3 axes=mat3(modelMatrix*instanceMatrix);
 transformed+=(bend*axes)/vec3(dot(axes[0],axes[0]),dot(axes[1],axes[1]),dot(axes[2],axes[2]));`,
      );
    if (veins)
      s.fragmentShader =
        'varying vec2 bladeUV;\n' +
        s.fragmentShader.replace(
          '#include <color_fragment>',
          `#include <color_fragment>
 float edge=abs(bladeUV.x*2.-1.);
 float midrib=1.-smoothstep(.007,.048+fwidth(edge),edge);
 float vein=abs(fract(6.*bladeUV.y-1.1*edge)-.5);
 float detail=1.-smoothstep(.05,.25,fwidth(bladeUV.y));
 diffuseColor.rgb*=1.-edge*.19+detail*(.38*midrib+.19*(1.-smoothstep(0.,.095,vein))*(1.-edge));`,
        );
  };
}
