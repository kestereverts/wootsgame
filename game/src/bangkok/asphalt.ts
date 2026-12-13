import {
  ADDRESS_REPEAT,
  Entity,
  FILTER_LINEAR,
  LAYERID_WORLD,
  PIXELFORMAT_R8,
  SEMANTIC_POSITION,
  ShaderMaterial,
  Texture,
  Vec3,
} from 'playcanvas'
import { PlanarRenderer } from 'playcanvas/scripts/esm/planar-renderer.mjs'
import {
  block,
  bridgeEnd,
  bridgeStart,
  finishLine,
  halfMedian,
  junctionHalf,
  kerb,
  laneWidth,
} from '../simulation/avenue.ts'
import { drainage, drainageSize } from '../simulation/water.ts'
import type { Quality } from '../world/light.ts'
import { Batch } from '../world/mesh.ts'
import { projection } from '../world/projection.ts'
import { specular } from './brdf.ts'
import { instance } from './geometry.ts'
import { inlays, ironwork } from './ironwork.ts'
import { common, type Lights, withDepth } from './light.ts'
import { vehicleLights } from './moving-lights.ts'
import { apron, spanLength } from './wake.ts'

const vertexGLSL = `
attribute vec3 aPosition;
${projection}
uniform mat4 matrix_model;
varying vec3 fromEye;
void main(){
  fromEye=relativePoint(matrix_model,aPosition);
  gl_Position=projectRelative(fromEye);
}`

const fragmentGLSL =
  common +
  specular +
  vehicleLights +
  inlays +
  `
uniform sampler2D fracture;
uniform sampler2D aggregate;
uniform sampler2D asphaltNormal;
uniform sampler2D asphaltHeight;
uniform sampler2D worn;
uniform sampler2D wearNormal;
uniform sampler2D grading;
uniform sampler2D tyreWash;
uniform sampler2D wetView;
uniform mat4 wetMatrix;
varying vec3 fromEye;
float mark(float d,float w,float aa){
  return 1.-smoothstep(w-aa,w+aa,abs(d));
}
vec2 rings(vec2 p,float t){
  vec2 cell=floor(p);
  float phase=hash(cell);
  float age=fract(t*1.93+phase);
  vec2 local=fract(p)-.5-.39*(vec2(phase,hash(cell+73.))-.5);
  float r=length(local);
  float front=r-.277*age;
  float rip=sin(front*90.)*smoothstep(.0,.105,age)*(1.-age)*(1.-smoothstep(.008,.113,abs(front)));
  return (local/max(r,.01))*rip;
}
float drainageSample(vec2 q){
  return texture2D(grading,(q+.5)/${drainageSize}.).r;
}
float waterMillimetres(vec2 road,float rut,float x,float cover){
  vec2 q=vec2(road.x,-road.y);
  float land=drainageSample(q*vec2(.41,.117));
  float hollows=drainageSample(q*vec2(1.35,.69)+vec2(26.,0.));
  float puddle=smoothstep(.42,.825,.66*land+.34*hollows);
  float gutter=smoothstep(${kerb - 1.6},${kerb - 0.16},x)+(1.-smoothstep(${halfMedian + 0.08},${halfMedian + 1.12},x))*smoothstep(0.,${halfMedian},x);
  return (.083+.22*hollows+.23*rut+.47*gutter+1.16*puddle)*(1.-.9*cover);
}
vec3 reflectedStreet(vec3 p,vec3 ray,vec3 n,float rough,float d){
  vec3 r=reflect(ray,n);
  float lens=mix(.72,2.1,smoothstep(1.,11.,d));
  vec4 projected=wetMatrix*vec4(p+r*lens,1.);
  vec2 uv=getGrabScreenPos(projected);
  float film=rough*rough;
  float footprint=float(textureSize(wetView,0).y)*.055*film;
  float level=clamp(log2(max(.94,footprint)),0.,4.7);
  float blur=.00176+film*.235;
  vec2 streak=vec2(.02,1.)*blur;
  vec3 colour=.34*texture2DLod(wetView,uv,level).rgb;
  colour+=.226*(texture2DLod(wetView,uv-streak,level).rgb+texture2DLod(wetView,uv+streak,level).rgb);
  colour+=.104*(texture2DLod(wetView,uv-2.46*streak,level+.54).rgb+texture2DLod(wetView,uv+2.46*streak,level+.54).rgb);
  float fade=smoothstep(.0,.022,min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y)));
  return mix(vec3(.029,.049,.067),colour,fade);
}
void main(){
  vec3 p=view_position+fromEye;
  vec3 ray=fromEye;
  float d=length(ray);
  ray/=max(.001,d);
  float x=abs(p.x);
  float channel=x-${halfMedian};
  float lane=centre(channel-${laneWidth / 2},${laneWidth});
  bool bridge=-p.z>=${bridgeStart}.&&-p.z<=${bridgeEnd}.;
  float junction=bridge?98.:centre(-p.z-${block / 2}.,${block}.);
  vec2 road=p.xz;
  vec2 aa=clamp(fwidth(road)*.62,vec2(.002),vec2(.14,.41));
  float roadEdge=1.-smoothstep(${kerb - 0.04},${kerb},x);
  float around=1.-smoothstep(27.,29.,abs(junction));
  float medianEnd=1.-smoothstep(${junctionHalf - 0.1},${junctionHalf}.,abs(junction));
  float marker=(1.-around)*step(.45,channel)*step(x,${kerb - 0.5})*mark(abs(lane)-1.75,.066,aa.x);
  marker*=max(mark(centre(p.z,9.),1.79,aa.y),1.-smoothstep(41.,55.,abs(junction)));
  float outer=mark(x-${kerb - 0.28},.066,aa.x)*(1.-medianEnd);
  float inner=mark(x-${halfMedian + 0.26},.075,aa.x)*(1.-medianEnd);
  float crossing=mark(abs(junction)-21.,2.8,aa.y)*mark(centre(p.x,1.04),.308,aa.x);
  crossing*=step(1.71,x)*step(x,11.9);
  float stopline=mark(junction*sign(p.x)-26.4,.21,aa.y)*step(1.82,x)*roadEdge;
  float zn=centre(junction*sign(p.x)-44.,300.);
  float arrow=max(mark(lane,.118,aa.x)*mark(zn-.8,1.62,aa.y),
    mark(abs(lane)-.451*(zn+2.55),.137,aa.x)*mark(zn+1.65,.91,aa.y)) * roadEdge * step(0.,channel);
  float flag=mark(-p.z-${finishLine}.,1.02,aa.y)*roadEdge;
  float squares=mod(floor(p.x*2.)+floor(p.z*2.),2.);
  float white=max(max(marker,outer),max(max(stopline,crossing),max(arrow,flag*squares)));
  float close=1.-smoothstep(8.,39.,d);
  float cover=viaductCover(-p.z);
  float rut=1.-smoothstep(.07,.39,abs(abs(lane)-.83));
  float depth=waterMillimetres(road,rut,x,cover);
  float cleared=texture2D(tyreWash,road/vec2(${apron}.,-${spanLength}.)+vec2(.5,.0)).r;
  cleared*=roadEdge*(1.-smoothstep(27.,49.,d));
  depth*=1.-cleared*.61;
  vec2 uv=road/4.04;
  vec4 casting=utility(road,x,d,junction,min(.04,.5*(aa.x+aa.y)));
  vec2 bend=vec2(drainageSample(road*.265),drainageSample(road*.65+16.))-.5;
  vec2 fixes=road+vec2(.153,.187)*bend;
  vec2 cracks=vec2(texture2D(fracture,fixes/3.,-.55).r,texture2D(fracture,(fixes.yx+1.35)/3.17,-.41).r);
  float exposed=smoothstep(.21,.76,drainageSample(road*vec2(.394,.237)+.65));
  float split=(1.-smoothstep(.078,.209,mix(cracks.x,cracks.y,smoothstep(.27,.53,bend.x))))*exposed;
  float roll=1.-smoothstep(.165,.318,abs(abs(lane)-.84+.116*bend.x));
  split*=1.-smoothstep(8.,32.,d);
  vec3 aggregateRGB=texture2D(aggregate,uv,-.41).rgb;
  float h=texture2D(asphaltHeight,uv,-.5).r;
  vec2 grains=texture2D(asphaltNormal,uv,-.48).xy*2.-1.;
  float dark=texture2D(worn,road*vec2(.238,.147),-.34).r;
  vec2 wornN=texture2D(wearNormal,road*vec2(.36,.241),-.49).xy*2.-1.;
  float grit=texture2D(worn,road*.97,-.43).r;
  float flecks=clamp(.53+(h-.4)*1.92+(grit-.236)*1.12+.79*(cracks.x-.349),.07,1.32);
  float broad=noise2d(road*vec2(1.47,.73));
  float wash=(dark-.28)*.78+.17*(broad-.5);
  float slick=smoothstep(.124,.874,depth+wash-1.94*(h-.4)-.21*(cracks.y-.34));
  float filler=1.-smoothstep(.003,.026+aa.x,abs(abs(lane)-1.75+.071*(broad-.5)));
  float seam=mark(centre(p.z+.033*(dark-.2)+step(0.,lane)*.22,29.3),.015,aa.y)*.65;
  float service=centre(p.z+floor(channel/3.5)*7.91,41.);
  float contract=hash(vec2(floor(channel/3.5),floor((p.z+floor(channel/3.5)*7.91+20.5)/41.)));
  float band=lane+(contract-.49)*1.6+.069*(dark-.237);
  float lengthOfCut=1.77+contract*1.76;
  float widthOfCut=.397+.65*abs(contract-.37);
  float repair=mark(band,widthOfCut,.004+aa.x)*mark(service+grit*.036,lengthOfCut,.011+aa.y);
  float edgeTar=mark(abs(band)-widthOfCut,.011,aa.x)*mark(service,lengthOfCut,aa.y)+mark(abs(service)-lengthOfCut,.012,aa.y)*mark(band,widthOfCut,aa.x);
  float drain=casting.a;
  slick*=1.-.49*repair;
  slick=mix(slick,.411+.288*casting.z,drain);
  float wear=smoothstep(.122,.412,.688*h+grit*.413-.089*rut+.266*(dark-.232)+.57*(cracks.y-.338)-split*.17);
  float pigment=clamp(max(white,inner)*wear*(1.-.44*filler),0.,1.);
  vec3 bitumen=aggregateRGB*aggregateRGB*vec3(.156,.164,.174);
  bitumen*=mix(.44,1.53,flecks)*(1.-.19*rut-.39*repair-.135*roll)*(1.-.57*max(max(filler,seam),min(1.,edgeTar)));
  bitumen*=(1.-.29*slick)*(1.-.78*split);
  vec3 paint=mix(vec3(.453,.457,.411),vec3(.692,.413,.043),inner);
  vec3 base=mix(bitumen,paint*mix(.562,1.16,flecks),pigment);
  base=mix(base,vec3(.213,.182,.145)*casting.z*casting.z,drain);
  vec2 impact=rings(road*2.35,weather.x)+.72*rings(road*3.93+3.1,weather.x*1.41);
  impact*=close*(1.-cover)*(1.-cleared*.73);
  vec2 tilt=vec2(dark-.24,broad-.5)*vec2(.042,.025);
  vec2 slope=(grains*.83+wornN*.47)*mix(.83,.065,slick)+tilt;
  slope+=impact*(.017+.036*slick);
  slope=mix(slope,casting.xy*.94,drain);
  vec3 n=normalize(vec3(slope.x,1.,-slope.y));
  vec3 diffuseN=normalize(vec3(grains.x+wornN.x,1.,-grains.y-wornN.y));
  float rough=mix(.431,.142,slick)+.061*pigment+.147*(.54-flecks)-.037*roll;
  rough=clamp(rough+.049*cover+.084*cleared,.085,.568);
  rough=mix(rough,.362-.148*casting.z,drain);
  diffuseN=mix(diffuseN,n,drain);
  float contactShade;
  vec3 glitter;
  vec3 passing=movingLight(p,n,-ray,rough,contactShade,glitter);
  vec3 spot=ledWhite*headlight(p)*2.12;
  vec3 lit=base*(pools(p,diffuseN)+passing+spot*(1.12-.46*diffuseN.z));
  vec3 reflection=reflectedStreet(p,ray,n,rough,d);
  float grazing=oneMinus5(max(0.,dot(n,-ray)));
  float fresnelWet=mix(.0204+.9796*grazing,.241+.59*grazing,drain);
  float reflectivity=fresnelWet*mix(.36,.94,slick)*(1.-.65*pigment)*(1.-.46*cover);
  vec3 glint=lampGlint(p,n,-ray,mix(vec3(.021),vec3(.237,.215,.198),drain),rough);
  vec3 surface=mix(lit,reflection,reflectivity)+(glint+glitter)*(.42+.47*slick);
  surface+=reflection*(.016+.044*slick)*(.42+.74*flecks)*(1.-pigment*.44)*(1.-cover*.82);
  surface+=impact.y*impact.y*.034*overhead(p);
  surface*=contactShade*(1.-.473*split)*mix(1.,smoothstep(.029,.296,casting.z),drain);
  float stud=mark(abs(lane)-1.75,.054,aa.x)*mark(centre(p.z+3.,9.),.069,aa.y);
  stud*=(1.-around)*step(.45,channel)*step(x,${kerb - 0.5})*(1.-smoothstep(25.,57.,d));
  if(stud>.0001){
    float lens=mark(abs(centre(p.z+3.,9.))-.041,.014,aa.y);
    surface=mix(surface,vec3(.32,.33,.287)*(.16+.27*lens+headlight(p)*lens*2.7),stud);
  }
  vec2 delta=p.xz-ridePose.xy;
  vec2 forward=vec2(sin(ridePose.z),-cos(ridePose.z));
  vec2 contact=vec2(dot(delta,vec2(-forward.y,forward.x)),-dot(delta,forward));
  vec2 silhouette=contact*vec2(1.85,.89)+vec2(0.,.61);
  surface*=1.-.93*exp(-dot(silhouette,silhouette)*1.43);
  float glow=exp(-4.3*contact.x*contact.x-.66*abs(contact.y-1.1))*smoothstep(.05,.81,contact.y);
  surface+=brakeRed*(.018+.099*weather.z)*glow*flecks;
  surface*=1.-.54*max(smoothstep(${kerb - 0.58},${kerb},x),1.-smoothstep(${halfMedian},${halfMedian + 0.46},x))*(1.-medianEnd)*roadEdge;
  if(bridge && x>15.5){
    vec2 shift=vec2(0.,weather.x*.071);
    vec2 current=texture2D(asphaltNormal,road*vec2(.044,.094)+shift).rg-.5;
    vec2 river=getGrabScreenPos(wetMatrix*vec4(p,1.))+vec2(.053,.43)*current;
    surface=vec3(.007,.021,.047)+.78*texture2D(wetView,river).rgb;
  }
  gl_FragColor=vec4(displayLight(haze(surface,p,d*.79)),1.);
}`

export function carriageway(
  lights: Lights,
  root: Entity,
  camera: Entity,
  detail: number,
  wiped: Texture,
  reflected: number,
) {
  const mirror = new Entity('Rainwater reflection')
  mirror.addComponent('camera', { priority: -4, layers: [LAYERID_WORLD, reflected] })
  mirror.addComponent('script')
  const planar = mirror.script?.create(PlanarRenderer, {
    properties: {
      sceneCameraEntity: camera,
      planePoint: new Vec3(0, 0, 0),
      planeNormal: new Vec3(0, 1, 0),
      mipmaps: true,
      hdr: true,
      scale: 0.56,
    },
  })
  if (!planar) throw new Error('Missing road reflection')
  root.addChild(mirror)
  const mat = lights.bind(
    new ShaderMaterial({
      uniqueName: 'Water film',
      attributes: { aPosition: SEMANTIC_POSITION },
      vertexGLSL,
      fragmentGLSL: withDepth(fragmentGLSL),
    }),
  )
  mat.setParameter('wetMatrix', planar.viewProjectionMatrix.data)
  const level = new Texture(lights.app.graphicsDevice, {
    name: 'Surface drainage',
    width: drainageSize,
    height: drainageSize,
    levels: [drainage],
    format: PIXELFORMAT_R8,
    addressU: ADDRESS_REPEAT,
    addressV: ADDRESS_REPEAT,
    minFilter: FILTER_LINEAR,
    magFilter: FILTER_LINEAR,
    mipmaps: false,
  })
  lights.app.on('destroy', () => level.destroy())
  mat.setParameter('grading', level)
  mat.setParameter('tyreWash', wiped)
  mat.setParameter('drains', ironwork(lights.app))
  mat.setParameter('fracture', lights.maps.fracture)
  mat.setParameter('aggregate', lights.maps.aggregate)
  mat.setParameter('asphaltNormal', lights.maps.aggregateNormal)
  mat.setParameter('asphaltHeight', lights.maps.height)
  mat.setParameter('worn', lights.maps.asphalt)
  mat.setParameter('wearNormal', lights.maps.normal)
  const b = new Batch()
  b.face(0xffffff, [-140, 0, -580], [-140, 0, 580], [140, 0, 580], [140, 0, -580])
  const road = instance(root, 'Wet avenue', b.mesh(lights.app, true), mat, detail)
  return (s: number, q: Quality) => {
    road.setLocalPosition(0, 0, -s)
    planar.scale = q === 'low' ? 0.24 : q === 'medium' ? 0.38 : 0.56
    mat.setParameter('wetView', planar.frameUpdate() ?? lights.maps.sky)
  }
}
