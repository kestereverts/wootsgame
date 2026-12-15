import {
  type Application,
  BLEND_NORMAL,
  BoundingBox,
  type CameraComponent,
  Color,
  CULLFACE_FRONT,
  CULLFACE_NONE,
  Entity,
  LAYERID_WORLD,
  SEMANTIC_POSITION,
  SHADERLANGUAGE_GLSL,
  ShaderChunks,
  ShaderMaterial,
  StandardMaterial,
  type Texture,
  Vec3,
} from 'playcanvas'
import { motes } from '../../../prototypes/atmosphere/motes.ts'
import { skyFunctions, vertexGLSL } from '../../../prototypes/atmosphere/sky.ts'
import { declarations } from '../../../prototypes/atmosphere/surfaces.ts'
import type { BusView } from '../simulation/bus.ts'
import { elevation, offset, stops } from '../simulation/streets.ts'
import { enabled, output } from '../world/exposure.ts'
import type { Quality, Surfaces } from '../world/light.ts'
import { projectFromEye } from '../world/projection.ts'
import { altitude, azimuth } from './daylight.ts'
import type { CityMaps } from './index.ts'
import { cabin, indirect, shopLight, type volumes } from './indirect.ts'

const sunVector = new Float32Array([
  Math.sin(azimuth) * Math.cos(altitude),
  Math.sin(altitude),
  -Math.cos(azimuth) * Math.cos(altitude),
])

const atmosphere = `
float depth=max(0.,rangeToEye-8.);
float intoSun=pow(max(0.,dot(ray,sunVector)),6.);
float pier=archStone;
float layers=smoothstep(56.,305.,depth);
float mist=(1.-exp(-depth*(.00076+layers*.00093+.00029*intoSun)))*(1.-.62*pier);
float low=1.-smoothstep(-66.,-21.,world.y);
float pool=low*(1.-exp(-depth*.009))*(1.-.49*pier);
vec3 veil=mix(vec3(.128,.182,.276),vec3(.475,.358,.269),intoSun);
veil+=vec3(.13,.135,.17)*pool;
color=mix(color,veil,clamp(mist+.49*pool,0.,.94));
if(luxMist>.5 && world.y<6. && ray.y<-.01 && world.x>5. && world.x<440. && world.z<108.){
 // Integrate until the bank or bridge cuts off the sight line. The sun picks out the top of the vapour.
 float begin=max(0.,(view_position.y-4.)/-ray.y);
 float end=min(rangeToEye,(view_position.y+58.)/-ray.y);
 float stepLength=max(0.,end-begin)/12.;
 float mistDepth=0.;
 float scatter=0.;
 for(int i=0;i<12;i++){
  vec3 p=view_position+ray*(begin+(float(i)+.5)*stepLength);
  vec2 q=vec2(p.x-.209*p.z,p.z+.209*p.x)*.034+vec2(.007*dawnTime,0.);
  float cloud=noiseAt(q)*.72+noiseAt(q*3.1)*.28;
  float cliff=min(min(p.x-5.,338.-p.x),min(94.-p.z,p.z+321.));
  float h=(p.y+29.)*.052-.65*sin(p.x*.054-p.z*.017)-(cloud-.5)*1.44;
  float haze=smoothstep(.04,.77,cloud)*smoothstep(0.,59.,cliff)*exp(-h*h*1.83);
  mistDepth+=haze*stepLength;
  scatter+=haze*max(0.,h+.62)*stepLength;
 }
 float opacity=1.-exp(-mistDepth*.0064*(1.-.61*pier));
 color=mix(color,vec3(.427,.495,.623)+vec3(.621,.354,.143)*intoSun*scatter/(.65+mistDepth),opacity);
}
float glow=pow(max(0.,dot(ray,sunVector)),49.);
float shafts=rays(ray);
float sunPath=.48;
#if defined(LIGHT0CASTSHADOW) && defined(LIGHT0SHADOW_PCF)
 if(luxMist>.5 && depth>3. && intoSun>.14){
  vec3 stride=(light0_shadowMatrix*vec4(ray*min(78.,depth)/7.,0.)).xyz;
  vec3 p=(light0_shadowMatrix*vec4(view_position+ray*6.,1.)).xyz;
  float sum=0.;
  for(int j=0;j<7;j++){
    sum+=textureShadow(light0_shadowMap,p);
    p+=stride;
  }
  sunPath=.14+.86*sum/7.;
 }
#endif
color+=vec3(1.,.51,.224)*(.06*intoSun+glow*.113+intoSun*.176*shafts)*smoothstep(1.,92.,depth)*sunPath*(1.-.62*pier);
color+=vec3(.002,.003,.006);`

const stone = `
vec2 uv=vec2(dot(world.xz,normalize(dVertexNormalW.zx*vec2(1.,-1.)+.00001)),world.y);
float distanceFade=1.-smoothstep(47.,216.,rangeToEye);
vec3 paint=vVertexColor.rgb;
if(abs(normal.y)<.45 && paint.r>paint.b*.98 && paint.r>.072){
 vec3 plaster=texture2D(masonry,uv*.238).rgb;
 color*=mix(vec3(1.),.31+plaster*vec3(1.07,1.255,1.42),distanceFade);
 float dirt=noiseAt(uv*vec2(1.18,.32));
 color*=.76+.346*dirt+.123*noiseAt(uv*14.1);
 color*=mix(.911,1.,smoothstep(.21,.57,noiseAt(uv*vec2(4.29,.19))));
 if(paint.r<.51 || world.y<-.5){
   vec2 courses=uv*vec2(1.18,2.4);
   courses.x+=.5*mod(floor(courses.y),2.);
   vec2 seam=abs(fract(courses)-.5);
   color*=1.-.33*distanceFade*smoothstep(.454,.498,max(seam.x,seam.y));
   color*=.85+.28*speckle(floor(courses));
 }
} else if(paint.b>paint.r*1.65 && paint.r<.058 && abs(normal.y)<.3){
 vec3 reflected=reflect(ray,normalize(dVertexNormalW));
 vec2 opposite=vec2(uv.x+dot(reflected.xz,vec2(.83,.57))*9.,uv.y+reflected.y*12.);
 vec2 arch=abs(fract(opposite*vec2(.291,.281))-.5);
 float opening=(1.-smoothstep(.17,.22,arch.x))*(1.-smoothstep(.28,.31,arch.y));
 float glint=smoothstep(.22,.77,noiseAt(opposite*.151));
 vec3 ghost=mix(vec3(.151,.107,.079),vec3(.014,.019,.02),opening)*(.28+.85*glint);
 vec3 lightSky=pow(heavens(reflected),vec3(2.2));
 color+=mix(ghost,.34*lightSky,smoothstep(.21,.6,reflected.y))*(.45+.4*visibility);
 color+=vec3(.48,.27,.11)*pow(max(0.,dot(reflected,sunVector)),125.);
} else if(abs(normal.y)>.30 && abs(normal.y)<.95){
 vec2 slate=uv*vec2(3.9,5.6);
 slate.x+=.5*floor(slate.y);
 float seam=smoothstep(.41,.499,max(abs(fract(slate.x)-.5),abs(fract(slate.y)-.5)));
 color*=1.-distanceFade*(.29*seam-.25*speckle(floor(slate))+.089);
}
if(vVertexColor.a<.99){
  float above=vVertexColor.a*30.-4.;
  float base=1.-smoothstep(.0,.92,above);
  float lip=exp(-abs(above-4.09)*5.4);
  float windowEdge=abs(fract((above-6.097)/3.36+.5)-.5)*3.36;
  float sill=exp(-abs(windowEdge-1.13)*6.)*smoothstep(4.44,4.85,above);
  color*=1.-distanceFade*(.47*base+.31*lip+.22*sill)*(.48+.52*(1.-visibility));
}
color+=(paint+.035)*windowLight(world,normal);
color*=shelterShadow(world,normal);
if(archStone>.5){
 color*=.61+.39*smoothstep(-.91,.16,normal.y);
 color*=paint.r>.851?vec3(1.397,1.28,1.12):vec3(.871,.746,.592);
}
if(paint.r>.89 && paint.g>.27 && paint.g<.72 && paint.b<.235)color+=paint*1.7;
`

const road = `
vec2 p=world.xz;
vec3 gravel=texture2D(tarmac,p*.34,-.43).rgb;
vec3 patches=texture2D(tarmac,vec2(p.x*.752-p.y*.66,p.x*.66+p.y*.752)*.072,-.45).rgb;
float fine=dot(gravel,vec3(.24,.6,.16));
float wear=noiseAt(p*.56)*.56+noiseAt(p*2.7)*.18+patches.g*.83;
float lane=abs(vUv0.x);
float longWear=noiseAt(vec2(vUv0.x*1.63,vUv0.y*.12));
float path=(1.-smoothstep(.142,.69,abs(abs(lane-3.)-.96)))*(.47+.73*longWear);
float edgeWear=smoothstep(4.58,6.42,lane);
float stripe=abs(1.48+noiseAt(vec2(1.,vUv0.y*.29))*.14-lane);
float tar=1.-smoothstep(.116,.16,stripe+.023*noiseAt(p*12.));
tar*=smoothstep(.41,.47,noiseAt(vec2(3.28,floor(vUv0.y*.112))));
float drips=noiseAt(p*23.);
color*=mix(.34+3.86*fine+.53*wear,1.,smoothstep(28.,100.,rangeToEye))*(1.-path*.116);
float coarse=texture2D(tarmac,p*.609,-.52).g;
float nearRoad=1.-smoothstep(15.,56.,rangeToEye);
vec3 aggregate=texture2D(tarmac,p*.102,-.54).rgb;
float chip=dot(aggregate,vec3(.212,.674,.114));
color*=mix(1.,clamp(.17+chip*3.23+coarse*1.05,.48,2.),nearRoad);
color*=.81+.38*longWear+.15*drips-.207*tar;
color*=1.-edgeWear*.19*wear;
color+=vec3(.028,.021,.017)*smoothstep(.085,.18,coarse);
float lightFall=pow(max(0.,dot(reflect(ray,normal),sunVector)),29.);
color+=vec3(1.,.54,.21)*lightFall*(.08+.92*visibility)*(.149+.38*wear+.29*path+.18*tar)*(.27+fine+.49*drips+chip*2.36);
float sparkle=pow(max(0.,dot(reflect(ray,normal),sunVector)),196.);
color+=vec3(1.,.452,.138)*sparkle*visibility*nearRoad*(.23+smoothstep(.24,.42,chip)*1.31);
float gutter=smoothstep(5.2,6.42,lane);
color*=1.-.25*gutter*(1.-drips);
vec2 delta=p-busPivot.xy;
float shade=max(contact(delta,busPivot.zw,10.48),contact(delta,tailDirection,7.59));
vec2 forward=vec2(dot(delta,vec2(busPivot.w,-busPivot.z)),dot(delta,busPivot.zw));
vec2 aft=vec2(dot(delta,vec2(tailDirection.y,-tailDirection.x)),dot(delta,tailDirection));
float tyres=min(length(vec2(abs(forward.x)-1.12,min(abs(forward.y-7.5),abs(forward.y-1.65)))),length(vec2(abs(aft.x)-1.12,aft.y-4.65)));
color*=(1.-.94*shade)*(.18+.82*smoothstep(.04,.77,tyres));`

const pavement = `
 vec2 p=world.xz;
 vec3 tile=texture2D(masonry,p*.343).rgb;
 color*=.28+1.04*tile;
 color*=.81+.24*noiseAt(p*vec2(2.67,1.311))+.138*noiseAt(p*17.3);
 vec2 g=vUv0*vec2(1.62,1.17);
 g.y+=.5*floor(g.x);
 vec2 uv=abs(fract(g)-.5);
 float fade=1.-smoothstep(26.,76.,rangeToEye);
 color*=1.-fade*(.25*smoothstep(.455,.5,max(uv.x,uv.y))+.16*speckle(floor(g)));
 if(abs(normal.y)<.5) color*=.73;
 color*=1.-.36*smoothstep(2.64,3.54,vUv0.x)-.21*exp(-abs(vUv0.x-.257)*8.);
 color+=litArgs_albedo*windowLight(world,normal);
 color*=shelterShadow(world,normal);
`

const leaves = `
if(rangeToEye<3.6)discard;
float specks=noiseAt(world.xz*1.86+world.y)+.41*noiseAt(world.xy*5.7);
float rim=pow(1.-abs(dot(normal,ray)),2.);
color*=vec3(.74,.87,.61)*(.46+.76*specks);
color+=vec3(.56,.292,.039)*(.13+.64*rim)*specks*sunward*visibility;
color+=.34*litArgs_albedo*sunward*(.31+.69*visibility);`

const reflectedStreet = `
vec3 bounced=reflect(ray,normal);
vec3 skyColor=pow(heavens(normalize(vec3(bounced.x,abs(bounced.y)*.71,bounced.z))),vec3(2.2));
float facing=visibility*pow(max(0.,dot(bounced,sunVector)),92.);
float rim=pow(1.-clamp(abs(dot(normal,ray)),0.,1.),3.);
vec3 samplePoint=world+bounced*15.;
vec2 facade=vec2(samplePoint.x+samplePoint.z,samplePoint.y);
vec2 frame=abs(fract(facade/vec2(2.96,3.54))-.5);
float pane=(1.-smoothstep(.206,.246,frame.x))*(1.-smoothstep(.305,.362,frame.y));
float skyline=.26+.26*noiseAt(facade*.067)+.1*noiseAt(facade*.74);
float trees=noiseAt(facade*.36)+noiseAt(facade*1.86)*.17;
vec3 buildings=mix(vec3(.28,.183,.105),vec3(.024,.043,.049),pane);
buildings=mix(buildings,vec3(.036,.054,.023),smoothstep(.46,.59,trees));
vec3 env=mix(buildings,skyColor*1.36,smoothstep(skyline-.055,skyline+.055,bounced.y));
env=mix(vec3(.046,.036,.031),env,smoothstep(-.28,.058,bounced.y));
env+=vec3(1.,.56,.18)*facing*1.29;`
const body =
  reflectedStreet +
  `
float coat=step(.16,vVertexColor.a);
float enamel=step(.78,vVertexColor.a);
float spray=(1.-smoothstep(.19,.72,vLocal.y))*(.31+.69*noiseAt(vLocal.xz*17.+vLocal.y));
float height=smoothstep(.03,2.38,vLocal.y);
float streetShade=mix(.74,1.14,height);
float roadSide=1.-smoothstep(-.16,.22,bounced.y);
float band=exp(-abs(bounced.y-.19)*7.);
vec3 skim=mix(vec3(.16,.145,.154),vec3(.59,.325,.144),visibility);
color*=mix(1.,streetShade*(1.-.18*spray),enamel);
color+=litArgs_albedo*enamel*vec3(.205,.113,.074)*(.61+.39*height);
color+=env*(.009+rim*.30+.045*coat+.032*enamel)*mix(1.,.51,roadSide);
color+=enamel*skim*band*(.37+.72*rim);
color+=enamel*vec3(1.,.54,.21)*(.43+1.6*rim)*facing;
if(enamel>.5 && abs(normal.y)<.42 && abs(vLocal.x)>1.19){
  bool front=vLocal.z<0.;
  float activePane=front?reflectionOn.x:reflectionOn.y;
  if(activePane>.5){
    vec4 samplePos=vec4(world+bounced*.046,1.);
    vec2 uv=getGrabScreenPos((front?reflectFrontVP:reflectTailVP)*samplePos);
    float edge=smoothstep(0.,.065,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
    vec3 street=front?texture2D(reflectFront,uv).rgb:texture2D(reflectTail,uv).rgb;
    color+=min(street,vec3(1.7))*(.034+.142*rim)*edge*(1.-.58*spray);
  }
}
if(vVertexColor.a>.46&&vVertexColor.a<.62)color+=litArgs_albedo*(.51+brakeLights*step(litArgs_albedo.g,.08)*1.45);
if(vVertexColor.a>.63&&vVertexColor.a<.75)color+=litArgs_albedo*3.1;
if(abs(vVertexColor.a-.319)<.012){
 vec2 p=vec2(dot(vLocal,vec3(.95,0.,.313)),dot(vLocal,vec3(.146,.885,-.441)));
 vec2 distanceToSymbol=abs(vec2(abs(p.x)-.013,p.y));
 float lamp=p.x<0.?doorState.x:doorState.y;
 if(distanceToSymbol.x<.011&&distanceToSymbol.y<.018){
  bool edge=distanceToSymbol.x>.007||distanceToSymbol.y>.014;
  color=lamp>2.||(lamp>1.&&edge)?vec3(.107,1.67,.689):lamp>0.&&abs(p.y)<.007?vec3(2.16,.83,.07):vec3(.018,.021,.027);
 }
}
if(abs(vVertexColor.a-.38)<.012)color=vec3(.186,.074,.006)+vec3(2.93,1.38,.128)*doorState.z;
`
const glass =
  reflectedStreet +
  `
vec2 street=facade*vec2(.4,.292);
vec2 unit=abs(fract(street)-.5);
float paneEdge=smoothstep(.006,.035,abs(unit.x-.244));
float shadowLine=mix(.38,1.,smoothstep(.0,.194,bounced.y+.132));
float sill=1.-smoothstep(.035,.066,abs(unit.y-.318));
float gap=step(.51,noiseAt(vec2(floor(street.x*.26),1.)));
float foliage=noiseAt(facade*1.713)+.48*noiseAt(facade*6.45);
vec3 bank=mix(vec3(.012,.036,.048),vec3(.397,.262,.111),smoothstep(.67,.97,foliage));
float crown=smoothstep(.425,.565,trees+.125*foliage);
bank+=vec3(.624,.36,.15)*smoothstep(1.05,1.42,foliage)*max(0.,bounced.y+.45);
vec3 reflectedWall=(mix(vec3(.402,.251,.153),vec3(.043,.093,.132),pane)+vec3(.16,.103,.071)*sill)*(.58+.42*paneEdge);
reflectedWall=mix(reflectedWall,bank,crown);
float cut=smoothstep(.083,.136,bounced.y+.156*gap-.12*noiseAt(facade*.184));
vec3 lightField=mix(reflectedWall,skyColor*1.68,cut*(1.-crown*(1.-smoothstep(.11,.47,bounced.y))));
lightField*=.694+.388*smoothstep(-.23,.16,bounced.y);
color=mix(vec3(.005,.023,.042),lightField*shadowLine,.56+.42*rim)+vec3(1.,.51,.24)*facing*2.7;
color*=.69+.38*smoothstep(-.49,.18,bounced.y);
vec4 pointOnGlass=vec4(world+bounced*.046,1.);
vec3 streetLight;
float activeGlass;
if(vVertexColor.a<.25){
 activeGlass=reflectionOn.z;
 streetLight=texture2D(reflectEnd,getGrabScreenPos(reflectEndVP*pointOnGlass)).rgb;
}else if(vVertexColor.a<.725){
 activeGlass=reflectionOn.y;
 streetLight=texture2D(reflectTail,getGrabScreenPos(reflectTailVP*pointOnGlass)).rgb;
}else{
 activeGlass=reflectionOn.x;
 streetLight=texture2D(reflectFront,getGrabScreenPos(reflectFrontVP*pointOnGlass)).rgb;
}
vec3 coating=vec3(.003,.011,.024)+streetLight*vec3(.206,.299,.332)*(.58+rim*.83);
coating+=vec3(.17,.089,.02)*facing;
color=mix(color,coating,activeGlass*.87);
if(reflectionOn.w>.5 && vVertexColor.a>.25){
  color=vec3(.008,.015,.022)+color*(.14+.46*rim);
}
`

export function sunlight(
  app: Application,
  camera: Entity,
  sky: Texture,
  maps: CityMaps,
  shared: Surfaces,
  layer: number,
  rear: number,
  baked: ReturnType<typeof volumes>,
) {
  const sun = new Entity('Pétrusse · sun')
  const box = new BoundingBox(new Vec3(), new Vec3(94, 57, 94))
  sun.addComponent('light', {
    type: 'directional',
    intensity: 3.88,
    color: new Color(1, 0.795, 0.599),
    shadowBounds: box,
    castShadows: true,
    normalOffsetBias: 0.035,
    shadowBias: 0.18,
  })
  sun.setEulerAngles(-90 + (altitude * 180) / Math.PI, (-azimuth * 180) / Math.PI, 0)
  if (sun.light) sun.light.layers = [LAYERID_WORLD, layer, rear]
  app.root.addChild(sun)
  const dome = new Entity('Luxembourg · morning')
  const cloud = new ShaderMaterial({
    uniqueName: 'PetrusseDawn',
    attributes: { aPosition: SEMANTIC_POSITION },
    vertexGLSL,
    fragmentGLSL: `
 varying vec3 ray;
 ${skyFunctions}
 ${output}
 void main(){
  vec3 d=normalize(ray);
  float r=length(d-sunVector);
  vec3 sampleDir=normalize(vec3(d.x,d.y+max(0.,d.y-sunVector.y)*1.56,d.z));
  vec3 c=heavens(sampleDir);
  vec3 color=pow(c,vec3(2.23))*vec3(.85,.89,1.04)*(.74+1.75*pow(c.r,7.));
  color+=vec3(1.,.56,.23)*(.19*exp(-r*4.8)+1.91*exp(-r*26.)+.25*rays(d));
  color+=vec3(1.,.56,.31)*.39*exp(-abs(r-.081)*186.);
  color+=vec3(14.,11.,6.)*(1.-smoothstep(.017,.021,r));
  gl_FragColor=vec4(displayLight(color),1.);
 }`,
  })
  cloud.cull = CULLFACE_FRONT
  cloud.depthWrite = false
  cloud.setParameter('dawnMap', sky)
  cloud.setParameter('sunVector', sunVector)
  cloud.update()
  dome.addComponent('render', { type: 'sphere', material: cloud, castShadows: false })
  dome.setLocalScale(1700, 1700, 1700)
  app.root.addChild(dome)
  motes(app, sunVector, true, layer, output)
  const dir = ShaderChunks.get(app.graphicsDevice, SHADERLANGUAGE_GLSL).get('lightFunctionLightPS')
  if (!dir?.includes('dAtten *= shadow;')) throw new Error('Unsupported lighting chunks')
  const lights = dir.replace('dAtten *= shadow;', 'visibility=shadow; dAtten *= shadow;')
  const pivot = new Float32Array(4),
    tail = new Float32Array(2)
  const bakery = new Float32Array(3)
  const shelter = new Float32Array(3),
    shelterAxis = new Float32Array(2)
  const platforms = stops.map(({ kerb, height }) => {
    const p = offset(kerb, 3.015, 3.54)
    return { origin: [p.x, elevation(p.x, p.z) + height, p.z], axis: [Math.cos(p.h), Math.sin(p.h)] } as const
  })
  const materials: StandardMaterial[] = []
  function material(name: string, finish = '', linear = false, interior = false) {
    const mat = new StandardMaterial()
    mat.name = name
    mat.diffuse.set(1, 1, 1)
    mat.diffuseVertexColor = true
    mat.vertexColorGamma = !linear
    mat.cull = CULLFACE_NONE
    mat.twoSidedLighting = true
    mat.gloss = 0.25
    projectFromEye(mat)
    const chunks = mat.getShaderChunks(SHADERLANGUAGE_GLSL)
    chunks.set('litUserDeclarationVS', 'varying vec3 vLocal;')
    chunks.set('litUserMainStartVS', 'vLocal=vertex_position.xyz;')
    chunks.set(
      'litUserDeclarationPS',
      declarations +
        `
  varying vec3 vLocal;
  uniform sampler2D reflectFront;
  uniform sampler2D reflectTail;
  uniform sampler2D reflectEnd;
  uniform mat4 reflectFrontVP;
  uniform mat4 reflectTailVP;
  uniform mat4 reflectEndVP;
  uniform vec4 reflectionOn;
  uniform float luxMist;
  uniform float archStone;
  uniform float brakeLights;
  uniform vec3 doorState;
  uniform vec3 bakery;
  uniform sampler2D turf;
  uniform sampler2D masonry;
  uniform sampler2D tarmac;
  uniform sampler2D slopeMap;
  float visibility=1.;
  ${finish === stone || finish === pavement ? shopLight : ''}
  ${interior && enabled('saloon') ? cabin : ''}`,
    )
    chunks.set(
      'ambientPS',
      enabled('indirect')
        ? indirect
        : `
   void addAmbient(vec3 n){
    float sky=.5+.5*n.y;
    dDiffuseLight+=mix(vec3(.157,.11,.087),vec3(.362,.445,.618),sky)+vec3(.028,.029,.035);
   }`,
    )
    chunks.set('lightFunctionLightPS', lights)
    chunks.set(
      'endPS',
      `
   vec3 color=combineColor(litArgs_albedo,litArgs_sheen_specularity,litArgs_clearcoat_specularity)+litArgs_emission;
   vec3 world=vPositionW;
   vec3 normal=litArgs_worldNormal;
   vec3 ray=normalize(world-view_position);
   float rangeToEye=length(world-view_position);
   float sunward=max(0.,dot(ray,sunVector));
   ${interior && enabled('saloon') ? 'lightCabin(color,world,normal,litArgs_albedo);' : ''}
   ${finish}
   ${atmosphere}
   gl_FragColor.rgb=gammaCorrectOutput(toneMap(color));`,
    )
    mat.setParameter('streetLightMap', baked.street)
    mat.setParameter('bakery', bakery)
    mat.setParameter('shelter', shelter)
    mat.setParameter('shelterAxis', shelterAxis)
    if (interior) mat.setParameter('saloonMap', baked.seats)
    mat.setParameter('sunVector', sunVector)
    mat.setParameter('dawnMap', sky)
    mat.setParameter('masonry', maps.limestone)
    mat.setParameter('archStone', 0)
    mat.setParameter('busPivot', pivot)
    mat.setParameter('tailDirection', tail)
    materials.push(mat)
    return mat
  }
  const masonry = material('Luxembourg stone', stone)
  masonry.getShaderChunks(SHADERLANGUAGE_GLSL).set(
    'normalMapPS',
    `
 void getNormal(){
 vec3 n=normalize(dVertexNormalW);
 vec2 direction=normalize(vec2(n.z,-n.x)+.0001);
 vec2 p=vec2(dot(vPositionW.xz,direction),vPositionW.y);
 vec2 slope=texture2D(slopeMap,p*.238).rg-.5;
 float nearWall=1.-smoothstep(14.,75.,distance(vPositionW,view_position));
 dNormalW=normalize(n+vec3(direction.x*slope.x,slope.y,direction.y*slope.x)*nearWall*.49);
 }`,
  )
  masonry.setParameter('slopeMap', maps['limestone-normal'])
  const sidewalk = material('Paving slabs', pavement)
  const asphalt = material('Asphalt', road)
  for (const m of [asphalt, sidewalk]) {
    m.diffuseMap = m === asphalt ? maps.asphalt : maps.limestone
    m.getShaderChunks(SHADERLANGUAGE_GLSL).set('diffusePS', 'void getAlbedo(){dAlbedo=vVertexColor.rgb;}')
  }
  asphalt.setParameter('tarmac', maps.asphalt)
  asphalt.setParameter('slopeMap', maps['asphalt-normal'])
  asphalt.getShaderChunks(SHADERLANGUAGE_GLSL).set(
    'normalMapPS',
    `
 void getNormal(){
  vec2 slope=texture2D(slopeMap,vPositionW.xz*.34,-.44).rg-.5;
  float fade=1.-smoothstep(12.,56.,distance(vPositionW,view_position));
  dNormalW=normalize(dVertexNormalW+vec3(slope.x,0.,slope.y)*fade*.51);
 }`,
  )
  const gardens = material(
    'Gardens',
    `
 vec2 p=world.xz*.19;
 vec3 grass=texture2D(turf,p).rgb;
 float worn=noiseAt(p*.87);
 float closeToEye=1.-smoothstep(54.,174.,rangeToEye);
 color*=mix(vec3(.83,.879,.79),mix(grass*2.7,grass*1.95,worn),closeToEye);
 color*=.69+.38*noiseAt(p*.49);
 `,
  )
  gardens.setParameter('turf', shared.turf)
  const foliage = material('Lime canopy', leaves)
  foliage.opacityMap = foliage.diffuseMap = shared.foliage.diffuseMap
  foliage.opacityMapChannel = 'a'
  foliage.alphaTest = 0.5
  foliage.alphaToCoverage = true
  foliage.twoSidedLighting = false
  const bark = material('City bark', 'if(rangeToEye<3.25) discard;')
  bark.diffuseMap = shared.bark.diffuseMap
  const bus = material('317 enamel', body, true, true)
  bus.gloss = 0.58
  const panes = material('317 saloon windows', glass, true)
  const windshield = material('317 windscreen', glass, true)
  for (const m of [panes, windshield]) {
    m.blendType = BLEND_NORMAL
    m.depthWrite = false
    m.opacity = m === panes ? 0.744 : 0.152
  }
  const operator = material(
    'Morning shift',
    `
 float rim=pow(1.-clamp(abs(dot(ray,normal)),0.,1.),2.);
 float fibre=.88+.16*noiseAt(vLocal.xy*156.);
 color*=fibre;
 color+=vec3(.087,.057,.032)*rim+.083*litArgs_albedo;
 `,
    true,
    true,
  )
  const joint = material('Bellows', `color*=.93; color+=.07*litArgs_albedo;`, true)
  const traffic = material(
    'Morning service',
    reflectedStreet +
      `
  vec3 pigment=vVertexColor.rgb;
  if(pigment.b>.049&&pigment.b>pigment.r*3.1&&pigment.g>.026&&pigment.r<.025){
    color=env*(.323+rim*.621)+vec3(.014,.029,.042);
  }else if(pigment.r>.827&&pigment.g>.246&&pigment.b<.57){
    color+=pigment*2.186;
  }else{
    color+=env*(.047+rim*.29);
    color+=pigment*rim*.14;
  }
 `,
  )
  const paint = material(
    'Thermoplastic road paint',
    `
 vec2 p=world.xz*.196;
 float stone=texture2D(tarmac,p,-.3).g;
 float closeToEye=1.-smoothstep(11.,52.,rangeToEye);
 float specks=noiseAt(p*94.);
 color*=mix(.96,.61+stone+.284*specks,closeToEye);
 if(closeToEye>.1&&stone>.338&&specks<.31)discard;
 vec2 delta=world.xz-busPivot.xy;
 float shadow=max(contact(delta,busPivot.zw,10.48),contact(delta,tailDirection,7.59));
 color*=1.-.974*shadow;
 `,
  )
  paint.setParameter('tarmac', maps.asphalt)
  const passengers = material('Passengers', '', false, true)
  const solid = material('Street furniture', 'if(vVertexColor.a<.5) color+=litArgs_albedo*6.37;')
  for (const m of materials) m.update()
  const mist = app.graphicsDevice.scope.resolve('luxMist')
  const lamps = new Float32Array(3)
  bus.setParameter('doorState', lamps)
  const brake = app.graphicsDevice.scope.resolve('brakeLights')
  const time = app.graphicsDevice.scope.resolve('dawnTime')
  let high = false
  const event = app.scene.on('prerender:layer', (view: CameraComponent) =>
    mist.setValue(high && view === camera.camera ? 1 : 0),
  )
  app.on('destroy', () => {
    event.off()
    for (const mat of materials) mat.destroy()
    cloud.destroy()
  })
  function update(run: BusView, q: Quality) {
    high = q === 'high'
    const b = run.body
    const p = camera.getPosition()
    dome.setPosition(p)
    if (sun.light) {
      sun.light.shadowResolution = q === 'high' ? 3072 : q === 'medium' ? 2048 : 1024
      box.center.set(Math.round(p.x / 12) * 12, Math.round(p.y / 8) * 8, Math.round(p.z / 12) * 12)
      sun.light.shadowBounds = box
    }
    let nearest = Infinity
    for (const platform of platforms) {
      const distance = (platform.origin[0] - p.x) ** 2 + (platform.origin[2] - p.z) ** 2
      if (distance < nearest) {
        nearest = distance
        shelter.set(platform.origin)
        shelterAxis.set(platform.axis)
      }
    }
    pivot[0] = run.x
    pivot[1] = run.z
    pivot[2] = Math.sin(b.h)
    pivot[3] = -Math.cos(b.h)
    tail[0] = -Math.sin(b.tail)
    tail[1] = Math.cos(b.tail)
    for (let i = 0; i < 2; i++) {
      const bit = 1 << i
      lamps[i] = run.doors & bit && run.door > 0.2 ? 3 : run.eligible & bit ? 2 : run.aligned & bit ? 1 : 0
    }
    lamps[2] = run.kneel
    brake.setValue(Number(b.braking || run.service !== 'driving'))
    time.setValue(run.ticks / 120)
  }
  return {
    sun,
    bakery,
    passengers,
    operator,
    paint,
    traffic,
    asphalt,
    masonry,
    sidewalk,
    solid,
    gardens,
    foliage,
    bark,
    bus,
    panes,
    windshield,
    joint,
    update,
  }
}
export type CityLight = ReturnType<typeof sunlight>
