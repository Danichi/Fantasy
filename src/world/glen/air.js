export const windGL = `
vec3 breeze(vec2 p,float t){
 float side=p.y-.32*p.x;
 float front=p.x+.32*p.y-3.28*t;
 float fold=1.42*sin(.34*side+.38*t)+.68*sin(.89*side-.67*t);
 float swell=sin(.39*front+.8*sin(.18*side+.73*t)+.31*fold);
 float band=sin(.94*front+fold+.39*t)+.32*sin(1.84*front-.51*side+.36*fold);
 float gust=smoothstep(-.34,1.19,band*.68+swell*.66);
 float crossWind=.24*sin(.43*p.x-.37*side-1.47*t)+.13*sin(.68*side+1.22*t);
 return vec3(.17+.081*swell+.47*gust,crossWind+.16*gust,gust);
}
float cloudLight(vec2 p,float t){
 p-=vec2(1.1,.36)*t;
 float a=sin(.052*p.x+.074*p.y+.31*cos(.067*p.x))+.58*sin(.168*p.x-.083*p.y)+.26*cos(.235*p.y+.19*p.x);
 return 1.-.235*smoothstep(.29,1.54,a);
}
float sward(vec2 p){
 return .51+.22*sin(.32*p.x+.46*sin(p.y*.53)+.15*p.y)+.16*cos(.51*p.y-.29*p.x)+.11*sin(1.8*p.x+1.44*p.y);
}
`;

export const skyGL = `
uniform sampler2D sky;uniform float night,rain;uniform bool inside;uniform vec2 bounds;
vec3 atmosphere(vec3 d){
 float u=atan(d.x,-d.z)/6.283185+.591;
 float v=.509+asin(clamp(d.y,-1.,1.))*.347;
 vec3 c=texture2D(sky,vec2(u,v)).rgb*vec3(.84,.884,.99);
 c=mix(c,vec3(.84,.802,.735),.54*(1.-smoothstep(.0,.16,d.y)));
 float a=distance(d,normalize(vec3(.17,.106,-1.)));
 c+=vec3(.36,.235,.119)*exp(-a*7.);
 c=mix(c,vec3(.435,.476,.521)*(.77+c.g*.32),rain*.85);
 return mix(c,c*vec3(.123,.212,.384),night);
}
`;
