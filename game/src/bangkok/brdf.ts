// GGX with height-correlated Smith visibility. Add the source's angular extent
// to the lobe so that a luminaire stays finite on a polished facet.
export const specular = `
float oneMinus5(float u){
  float x=clamp(1.-u,0.,1.);
  return x*x*x*x*x;
}
vec3 fresnel(vec3 f0,float cosTheta){
  return f0+(1.-f0)*oneMinus5(cosTheta);
}
vec3 highlight(vec3 n,vec3 v,vec3 l,vec3 f0,float roughness,float angular){
  vec3 h=normalize(v+l);
  float vn=max(.003,dot(n,v)),ln=clamp(dot(n,l),0.,1.);
  float hn=clamp(dot(n,h),0.,1.);
  float a=roughness*roughness;
  float a2=min(1.,a*a+angular*angular);
  float d=1.-hn*hn*(1.-a2);
  float distribution=a2/(3.141593*d*d+.0000001);
  float smith=.5/max(.0001,ln*sqrt(vn*vn*(1.-a2)+a2)+vn*sqrt(ln*ln*(1.-a2)+a2));
  return fresnel(f0,dot(h,v))*distribution*smith*ln;
}
vec3 lampGlint(vec3 p,vec3 n,vec3 v,vec3 f0,float roughness){
  vec3 light=toLamp(p);
  float r=max(1.,length(light));
  vec3 direction=light/r;
  float cosine=smoothstep(-.08,.61,direction.y);
  float power=138./(r*r+7.)*(1.-smoothstep(10.,15.,abs(light.z)));
  return overhead(p)*(power*cosine)*highlight(n,v,direction,f0,roughness,.48/r);
}
`
