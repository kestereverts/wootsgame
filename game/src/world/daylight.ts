import { declarations as shared } from '../../../prototypes/atmosphere/surfaces.ts'
import { length, width } from '../simulation/field.ts'
import { enabled } from './exposure.ts'

export const declarations =
  shared +
  `
float sunlight=1.;
uniform float mist;
uniform sampler2D cloudLight;
vec2 cloudUV(vec3 p){
  return .5+(p.xz-p.y*sunVector.xz/sunVector.y)*vec2(.0078,.0039);
}
float opening(vec3 p){
  return texture2DLod(cloudLight,cloudUV(p),0.).r;
}
`

export const ambient = enabled('indirect')
  ? `
void addAmbient(vec3 n){
  float up=n.y*.5+.5;
  vec3 sky=vec3(.31,.41,.62)*up;
  vec3 ground=vec3(.255,.205,.117)*(1.-up);
  dDiffuseLight+=sky+ground+vec3(.044,.033,.026);
}
`
  : undefined

const machineLight = `
uniform sampler2D cropMap;
vec3 surroundings(vec2 p,float h){
  vec2 edge=abs(p)-vec2(${width / 2}.,${length / 2}.);
  float verge=smoothstep(-h,h,max(edge.x,edge.y));
  float harvested=texture2DLod(cropMap,clamp(p/vec2(${width}.,${length}.)+.5,vec2(0.),vec2(1.)),log2(8.*h)).r;
  return mix(mix(vec3(.94,.49,.108),vec3(.245,.126,.061),harvested),vec3(.265,.306,.092),verge);
}
`
export const vehicleAmbient =
  machineLight +
  (enabled('indirect')
    ? `
void addAmbient(vec3 n){
  float h=clamp(vPositionW.y,.0,5.);
  float reach=.68+h*.78;
  vec3 ground=surroundings(vPositionW.xz+n.xz*reach,reach);
  float up=clamp(.49+.51*n.y,0.,1.);
  vec3 sky=vec3(.52,.61,.8)*(.88+.12*dot(n,sunVector));
  float occlusion=.65+.35*smoothstep(-.05,1.1,h);
  vec3 bounce=ground*(1.-up)*(.96-.1*h);
  dDiffuseLight+=(sky*up+bounce+vec3(.086,.064,.046))*occlusion;
}
`
    : 'void addAmbient(vec3 n){dDiffuseLight+=light_globalAmbient;}')

// A single bounded directional PCF map is shared by the three views.
export const air = enabled('air')
  ? `
  float path=max(0.,distanceToEye-11.);
  float low=exp(-max(world.y,0.)*.078);
  float facingSun=pow(sunward,9.);
  float valley=smoothstep(82.,230.,path);
  float veil=1.-exp(-path*(.00151+.00214*low+.00127*valley));
  float lightPath=.63;
  #if defined(LIGHT0CASTSHADOW) && defined(LIGHT0SHADOW_PCF)
  if(mist>.5 && path>6. && sunward>.68){
    float reach=min(94.,path);
    vec3 stride=(light0_shadowMatrix*vec4(rayToPoint*reach*.1,0.)).xyz;
    vec3 origin=(light0_shadowMatrix*vec4(view_position+rayToPoint*6.,1.)).xyz;
    vec2 cloudStart=cloudUV(view_position+rayToPoint*6.);
    vec2 cloudStride=cloudUV(rayToPoint*reach*.1)-.5;
    float sum=0.;
    for(int i=0;i<10;i++){
      vec3 uvw=origin+stride*(float(i)+.5);
      float visibility=textureShadow(light0_shadowMap,uvw);
      float skyLight=texture2DLod(cloudLight,cloudStart+cloudStride*(float(i)+.5),0.).r;
      sum+=visibility*(.09+.91*skyLight);
    }
    lightPath=sum*.1;
  }
  #endif
  vec3 distanceColor=mix(vec3(.146,.211,.321),vec3(.283,.273,.285),facingSun);
  float pool=valley*(1.-smoothstep(11.,46.,world.y));
  pool*=.52+.72*noiseAt(world.xz*.021);
  distanceColor+=vec3(.37,.302,.211)*pool;
  color=mix(color,distanceColor,veil);
  vec3 amber=vec3(1.,.549,.179);
  float forwardScatter=(.14*facingSun+.88*pow(sunward,29.))*smoothstep(2.,123.,path);
  color+=amber*forwardScatter*(.055+.945*lightPath*lightPath);
  color+=vec3(.002,.003,.006);
`
  : ''
