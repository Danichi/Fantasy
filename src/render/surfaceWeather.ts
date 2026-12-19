import * as T from 'three';
import { trackGL, trackUniforms } from '../world/glen/tracks';

export function surfaceUniforms() {
  return {
    ...trackUniforms,
    reservoirs: { value: new T.Vector4() },
    dew: { value: 0 },
    outdoor: { value: 1 },
    windStrength: { value: 0 },
  };
}
export const surfaceGL = /* glsl */ `
${trackGL}
// reservoirs holds wetness, snowpack, standing water and frost
uniform float dew,windStrength;
vec3 wetReflection(vec3 wp,vec3 ray,vec3 n){
 vec3 reflected=reflect(ray,n);
 vec3 fallback=mix(uHazeColor,vec3(.21,.32,.53)*(.18+waterLight),clamp(reflected.y,0.,1.));
 vec3 cam=transpose(mat3(uCamWorld))*(wp-uCamPos);
 vec3 dir=transpose(mat3(uCamWorld))*reflected;
 // March in view space. Reject silhouettes with a large depth discontinuity.
 for(int j=1;j<=14;j++){
   float t=float(j);
   vec3 p=cam+dir*(.075*t+.077*t*t);
   if(p.z>-.08)break;
   vec2 uv=.5-.5*p.xy/(p.z*vec2(uProjInv[0][0],uProjInv[1][1]));
   vec2 edge=min(uv,1.-uv);
   if(min(edge.x,edge.y)<0.)break;
   float z=texture2D(tDepth,uv).r;
   if(z>=.99999)continue;
   float gap=viewPos(uv,z).z-p.z;
   if(gap>0.&&gap<.09+.115*t){
     vec3 c=texture2D(tColor,uv).rgb;
     if(!any(isnan(c))&&!any(isinf(c)))return mix(fallback,min(c,vec3(4.)),smoothstep(.0,.1,min(edge.x,edge.y)));
   }
 }
 return fallback;
}
vec3 surfaceWeather(vec3 col,vec3 wp,vec3 ray,vec3 n,float dist){
 if(outdoor<.5||dist>460.||max(max(reservoirs.x,reservoirs.y),dew)<.001)return col;
 float open=exposed(wp)*(1.-smoothstep(235.,460.,dist));
 float slope=smoothstep(.25,.96,n.y);
 vec2 p=wp.xz;
 float band=noise2(p*.0026);
 float fine=noise2(p*.071);
 float track=compression(p);
 float wind=noise2(p*vec2(.002,.011)+wp.y*.001)*windStrength;
 float sun=waterLight*litWater(wp)*max(0.,dot(n,uSunDir));
 float layer=reservoirs.y*(1.08+.82*(band-.5)+.44*wind-.39*sun);
 float snow=open*smoothstep(.095,.51,layer*slope+.12*(fine-.5))*(1.-track*.87);
 vec3 powder=(vec3(.155,.223,.354)*(.25+.75*waterLight)+sun*uSunColor*.72)*(.76+.46*fine);
 powder+=min(col,vec3(.8))*.21;
 float wet=clamp(reservoirs.x+.29*dew,0.,1.)*open;
 float puddle=reservoirs.z*smoothstep(.956,.999,n.y)*smoothstep(.36,.63,band+.11*fine)*open;
 float fresnel=pow(1.-clamp(dot(-ray,n),0.,1.),4.);
 float gloss=(puddle*(.36+.51*fresnel)+wet*(.01+.19*fresnel))*(1.-smoothstep(17.,46.,dist));
 col*=1.-.16*wet;
 if(gloss>.018 && snow<.9){
   vec2 ripple=waves(p)*(.013+.082*waterRain);
   vec3 normal=normalize(n+vec3(ripple.x,0.,ripple.y));
   col=mix(col,wetReflection(wp,ray,normal),min(.86,gloss));
 }
 col+=wet*uSunColor*sun*.47*pow(max(0.,dot(reflect(ray,n),uSunDir)),76.);
 return mix(col,powder,snow);
}
`;
