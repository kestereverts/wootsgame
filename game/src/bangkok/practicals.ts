import { bridgeEnd, bridgeStart, crossingSetback, kerb } from '../simulation/avenue.ts'
import { ribbons } from './canopies.ts'
import { elevated } from './guideway.ts'

const washes = ['vec3(.11,.754,.968)', 'vec3(1.,.049,.239)', 'vec3(.261,.467,1.)', 'vec3(1.,.501,.156)']

export const practicals = `
uniform vec4 railway;
float zone(float s,float a,float b,float w){
  return smoothstep(a-w,a+w,s)*(1.-smoothstep(b-w,b+w,s));
}
vec3 skywayStrip(float s){
  return ${elevated.map((line, i) => `zone(s,${line.start + 104}.,${line.end - 104}.,9.)*${washes[i]}`).join('+')};
}
float silk(float s){
  return ${ribbons.map(([a, b]) => `zone(s,${a}.,${b}.,4.)`).join('+')};
}
vec3 bridgeTint(float s){
  return zone(s,${bridgeStart}.,${bridgeEnd}.,36.)*mix(vec3(1.,.56,.171),vec3(.171,.73,1.),smoothstep(6350.,6503.,s));
}
vec3 practicalLight(vec3 p,vec3 n,float shelter){
  vec3 closest=vec3(sign(p.x)*2.26-p.x,11.02-p.y,0.);
  float r2=max(.05,dot(closest,closest));
  float facing=max(.0,dot(n,closest*inversesqrt(r2)));
  vec3 key=skywayStrip(-p.z)*(.19+.81*facing)*(.543/(1.+.017*r2));
  float wrap=.64+.36*n.y;
  float fashion=silk(-p.z);
  key+=mix(vec3(.304,.089,.924),vec3(1.,.051,.352),.42+.37*cos(p.z*.784))*fashion*.61*wrap;
  key+=bridgeTint(-p.z)*.413*wrap;
  key*=1.-shelter;
  if(abs(p.z-railway.x)<21.){
    vec3 beacon=vec3(sign(p.x)*${kerb + 0.36}-p.x,2.77-p.y,railway.x+${crossingSetback + 0.33}-p.z);
    float red=(.11+.89*max(0.,dot(n,normalize(beacon))))*railway.w;
    key+=vec3(1.,.012,.003)*red*(6.4/(2.4+dot(beacon,beacon)));
    float train=(railway.y-p.x)*railway.z;
    float spill=zone(train,0.,80.,1.4);
    float distance=abs(p.z-railway.x);
    key+=vec3(1.,.679,.405)*spill*(.051+.047*cos(p.x*4.302-railway.y*4.302))/(1.+distance*distance*.029);
  }
  return key;
}
vec3 fixtures(vec3 p,vec3 r,float rough){
  vec3 high=p+r*(11.01-p.y)/max(.02,r.y);
  float mask=smoothstep(.04,.31,r.y);
  float width=.11+9.*rough*rough;
  float light=1.-smoothstep(.043,width,abs(abs(high.x)-2.26));
  vec3 gloss=skywayStrip(-high.z)*light*4.17/(.12+width);
  float local=silk(-p.z);
  if(local>.0){
    vec3 arch=p+r*(8.56-p.y)/max(.02,r.y);
    float width2=.091+5.*rough*rough;
    float band=1.-smoothstep(.036,width2,abs(mod(arch.z+2.,4.)-2.));
    gloss+=local*mix(vec3(.381,.182,.98),vec3(.992,.146,.489),.5+.48*cos(arch.z*1.57))*band*2.7/width2;
  }
  float cable=1.-smoothstep(.25,.36+rough*3.,abs(mod(high.z+1.9,3.8)-1.9));
  gloss+=bridgeTint(-p.z)*cable*3.1/(1.+14.*rough);
  return gloss*mask;
}
`
