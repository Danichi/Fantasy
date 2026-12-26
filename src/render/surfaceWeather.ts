import { fieldMap } from './grassSnow';
import { sheetGL } from '../world/glen/country';
import * as T from 'three';
import { trackGL, trackUniforms } from '../world/glen/tracks';

export function surfaceUniforms() {
  return {
    ...trackUniforms,
    fieldCover: fieldMap,
    reservoirs: { value: new T.Vector4() },
    dew: { value: 0 },
    outdoor: { value: 1 },
    windStrength: { value: 0 },
  };
}
export const surfaceGL = sheetGL + /* glsl */ `
${trackGL}
// reservoirs holds wetness, snowpack, standing water and frost
uniform sampler2D fieldCover;
uniform float dew,windStrength;
// Project through the jittered camera. The inverse projection carries
// the asymmetric frustum offset in its translation column.
float reflectionGap(vec3 p,out vec2 uv){
 vec2 scale=vec2(uProjInv[0][0],uProjInv[1][1]);
 uv=.5+.5*(-p.xy/p.z-uProjInv[3].xy)/scale;
 float z=textureLod(tDepth, uv, 0.).r;
 return z>=.99999 ? -1e4 : viewPos(uv,z).z-p.z;
}
vec3 wetReflection(vec3 wp,vec3 ray,vec3 n){
 vec3 reflected=reflect(ray,n);
 vec3 fallback=(.1+.57*outdoor)*mix(uHazeColor,vec3(.21,.32,.53)*(.18+waterLight),clamp(reflected.y,0.,1.));
 mat3 toView=transpose(mat3(uCamWorld));
 vec3 cam=toView*(wp-uCamPos+n*.008);
 vec3 dir=toView*reflected;
 float nearT=0.;
 for(int j=1;j<=22;j++){
   float t=float(j);
   float farT=.052*t+.032*t*t;
   vec3 p=cam+dir*farT;
   if(p.z>-.08)break;
   vec2 uv;
   float gap=reflectionGap(p,uv);
   if(any(greaterThan(abs(uv-.5),vec2(.5))))break;
   if(gap<=0.){nearT=farT;continue;}
   // Locate the actual crossing instead of copying one colour across
   // the entire interval. Reject foreground occluders after refinement.
   for(int k=0;k<7;k++){
     float mid=.5*(nearT+farT);
     vec2 testUV;
     if(reflectionGap(cam+dir*mid,testUV)>0.)farT=mid;
     else nearT=mid;
   }
   gap=reflectionGap(cam+dir*farT,uv);
   float error=1.-smoothstep(.035,.12+.012*farT,abs(gap));
   float border=.5-max(abs(uv.x-.5),abs(uv.y-.5));
   vec3 c=textureLod(tColor, uv, 0.).rgb;
   if(any(isnan(c))||any(isinf(c)))break;
   return mix(fallback,min(c,vec3(4.)),error*smoothstep(0.,.085,border)*smoothstep(.01,.06,farT));
 }
 return fallback;
}
vec3 surfaceWeather(vec3 col,vec3 wp,vec3 ray,vec3 n,float dist,float continuity,float surface){
 // Opaque grass writes zero to the HDR alpha channel. Its own shader
 // handles snow on whole blades, independent of depth derivatives.
 if(surface<.5||outdoor<.5||dist>460.||max(max(reservoirs.x,reservoirs.y),dew)<.001)return col;
 float branches;
 float open=exposed(wp,branches)*(1.-smoothstep(235.,460.,dist));
 vec2 p=wp.xz;
 float band=noise2(p*.032);
 float fine=noise2(p*.28);
 float grain=noise2(p*1.7);
 float track=compression(p);
 float wind=noise2(p*vec2(.027,.093)+wp.y*.001)*windStrength;
 float sun=waterLight*litWater(wp)*max(0.,dot(n,uSunDir));
 float layer=reservoirs.y*(.93+.66*(band-.5)+.24*wind-.21*sun);
 float cover=smoothstep(.025,.68,layer+.22*(fine-.5)*min(1.,reservoirs.y*5.));
 // Blend from local roof detail into the same canopy shade used by
 // grass. Tall branches admit drifting snow even in their lee.
 vec2 fieldUV=landUV(p);
 float canopy=0.;
 if(textureSize(fieldCover,0).x>1 && landEdge(p)>0.)
   canopy=1.-smoothstep(.24,.97,textureLod(fieldCover,fieldUV,1.).a);
 float local=open+(1.-open)*.48*canopy*branches;
 float snowAccess=mix(local,1.-.57*canopy,smoothstep(8.,17.,dist)*canopy);
 float snow=snowAccess*cover*(1.-track*.87)*(1.-smoothstep(235.,460.,dist));
 float green=smoothstep(.04,.29,(col.g-max(col.r,col.b))/max(.02,col.g));
 // Thin foliage has no stable screen-space slope. Keep its colour and
 // layer a muted frost tint over it rather than painting bright flakes.
 float leaf=max(green,1.-continuity);
 float slope=smoothstep(.28,.92,n.y);
 vec3 powder=(vec3(.145,.202,.295)*(.19+.81*waterLight)+sun*uSunColor*.52)
              *(.74+.36*fine+.16*grain);
 powder+=min(col,vec3(.8))*.22;
 vec3 frost=vec3(.78,.90,1.)*(.035*waterLight+dot(col,vec3(.30,.54,.16))*1.2);
 powder=mix(powder,frost,leaf);
 snow*=mix(slope,.53,leaf);
 float wet=clamp(reservoirs.x+.29*dew,0.,1.)*open;
 float puddle=reservoirs.z*smoothstep(.956,.999,n.y)*smoothstep(.36,.63,band+.11*fine)*smoothstep(.40,.62,.72*fine+.28*noise2(p*.83))*open;
 float fresnel=pow(1.-clamp(dot(-ray,n),0.,1.),4.);
 float gloss=continuity*(1.-green)*(puddle*(.36+.51*fresnel)+wet*(.01+.19*fresnel))*(1.-smoothstep(17.,46.,dist));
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
