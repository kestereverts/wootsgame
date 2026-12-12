import { skyFunctions } from './sky.ts'

// StandardMaterial still handles light and shadow passes. These functions
// grade the lit linear colour before tone mapping, in world coordinates.
export const declarations = `
uniform float dream;
uniform vec4 busPivot;
uniform vec2 tailDirection;
float contact(vec2 delta,vec2 direction, float sectionLength){
  vec2 edge=vec2(abs(dot(delta,vec2(direction.y,-direction.x)))-1.04,abs(dot(delta,direction)-sectionLength*.5)-sectionLength*.48);
  return 1.-smoothstep(0.,1.16,length(max(edge,0.)));
}
${skyFunctions}
float speckle(vec2 p) {
  vec3 v=fract(p.xyx*vec3(.1031,.103,.0973));
  v+=dot(v,v.yzx+33.33);
  return fract((v.x+v.y)*v.z);
}
float noiseAt(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(speckle(i),speckle(i+vec2(1,0)),f.x),
             mix(speckle(i+vec2(0,1)),speckle(i+vec2(1,1)),f.x),f.y);
}
vec3 atmosphere(vec3 color, vec3 point, vec3 eye, float density) {
  vec3 delta = point-eye;
  vec3 dir=normalize(delta);
  float back=max(0.,dot(dir,sunVector));
  float depth=max(0.,length(delta)-15.);
  float low=exp(-max(0.,point.y)*.055);
  float veil=1.-exp(-density*depth*(.54+.84*low));
  float glare=pow(back,12.);
  vec3 haze=mix(vec3(.21,.285,.39),vec3(1.,.515,.228),pow(back,7.));
  haze+=vec3(1.,.64,.27)*glare*(.06+.31*rays(dir));
  color=mix(color,haze,veil);
  color+=vec3(1.,.55,.18)*pow(back,56.)*.19*smoothstep(10.,110.,depth);
  return color;
}
`

const countryside = `
  // Backlit seed heads transmit more light than the stems.
  float stalk=smoothstep(.3,.96,vVertexColor.r);
  color*=vec3(1.10,1.09,.77);
  color+=vec3(1.,.61,.17)*stalk*stalk*(.05+.59*pow(sunward,7.));
`
const leaves = `
  float edge=pow(1.-abs(dot(normal,rayToPoint)),2.);
  float mottling=noiseAt(world.xz*2.7+world.y);
  color*=vec3(.75,.85,.96)*(.42+.96*mottling);
  color+=vec3(.64,.42,.09)*(.04+edge*.56)*mottling*(.18+sunward);
`
const road = `
  vec2 p=world.xz;
  float grain=speckle(floor(p*58.));
  float flecks=noiseAt(p*3.);
  float wear=noiseAt(p*.62)*.6+flecks*.4;
  color*=.65+.54*wear+.31*(grain-.5)*(1.-smoothstep(8.,39.,distanceToEye));
  float streak=pow(max(0.,dot(reflect(rayToPoint,normal),sunVector)),14.);
  color+=vec3(1.,.52,.23)*streak*max(0.,normal.y)*(.08+.52*wear*wear);
`
const asphalt =
  road +
  `
  vec2 delta=p-busPivot.xy;
  float shadow=max(contact(delta,busPivot.zw,10.45),contact(delta,tailDirection,7.55));
  color*=1.-shadow*.83;
`
const stone = `
  vec2 wall=vec2(world.x+world.z,world.y);
  float detail=noiseAt(wall*2.1);
  color*=.84+.24*detail;
  if (vVertexColor.r>vVertexColor.b && abs(normal.y)<.2) {
    vec2 grid=wall*vec2(.92,2.38);
    grid.x+=mod(floor(grid.y),2.)*.5;
    vec2 seam=abs(fract(grid)-.5);
    float joint=smoothstep(.455,.5,max(seam.x,seam.y));
    color*=1.-joint*.23*(1.-smoothstep(18.,55.,distanceToEye));
  }
  color*=.72+.28*smoothstep(0.,1.3,world.y);
  if(vVertexColor.g>vVertexColor.r*1.35 && vVertexColor.g>vVertexColor.b){
    color*=vec3(.91,.70,.72)*(.65+.77*noiseAt(wall*5.));
    color+=vec3(.17,.112,.025)*pow(1.-abs(dot(normal,rayToPoint)),2.)*sunward;
  }
`
const bus = `
  vec3 paint=vVertexColor.rgb;
  if (paint.r>.94 && paint.g>.12 && paint.g<.57 && paint.b<.06) {
    // Orange and yellow panels, leaving the lamps and plate alone.
    color=vec3(1.,.093,.055)*dDiffuseLight;
    color+=vec3(.102,.009,.005);
  }
  if (paint.b>paint.r*1.75 && paint.b>.07 && abs(normal.y)<.2) {
    vec3 bounced=reflect(rayToPoint,normal);
    vec3 sky=heavens(normalize(vec3(bounced.x,abs(bounced.y)*.58,bounced.z)));
    float skyline=.09+.17*noiseAt(bounced.xz*14.+world.xz*.08);
    float reflection=smoothstep(skyline-.02,skyline+.06,abs(bounced.y));
    float crowns=noiseAt(world.xz*.87+world.y*.34)*.12+noiseAt(world.xz*4.76)*.046;
    float windows=smoothstep(.05,.085,abs(bounced.y)+.4*(world.y-2.21)-crowns);
    color=mix(vec3(.006,.019,.028),pow(sky,vec3(2.2)),.022+.19*reflection*windows);
    color+=vec3(.006,.026,.034)*noiseAt(world.xz*1.3+world.y);
    color+=vec3(.006,.018,.023)*smoothstep(1.5,2.7,world.y);
  }
  if(paint.r>.65 && paint.g<.08 && paint.b<.04)color+=vec3(.59,.023,.002);
  if(paint.r>.97 && paint.g>.93 && paint.b>.62)color+=vec3(.13,.093,.05);
  float rim=pow(1.-abs(dot(normal,rayToPoint)),3.);
  color+=vec3(1.,.64,.35)*rim*(.09+.35*sunward);
`
export type Surface = 'asphalt' | 'stone' | 'road' | 'leaves' | 'grain' | 'body' | 'solid'
const surfaces = { asphalt, stone, road, leaves, grain: countryside, body: bus, solid: '' }

export function shadeEnd(kind: Surface, city: boolean) {
  return `
    vec3 color=combineColor(litArgs_albedo,litArgs_sheen_specularity,litArgs_clearcoat_specularity)+litArgs_emission;
    if(dream>.5){
      vec3 world=vPositionW;
      vec3 normal=normalize(vNormalW);
      vec3 rayToPoint=normalize(world-view_position);
      float distanceToEye=length(world-view_position);
      float sunward=max(0.,dot(rayToPoint,sunVector));
      ${surfaces[kind]}
      color=atmosphere(color,world,view_position,${city ? '0.0065' : '0.0039'});
      color+=vec3(.003,.004,.009);
    }else{
      color=addFog(color);
    }
    gl_FragColor.rgb=gammaCorrectOutput(toneMap(color));
  `
}
