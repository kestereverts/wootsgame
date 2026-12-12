import {
  type Application,
  BoundingBox,
  Color,
  CULLFACE_FRONT,
  CULLFACE_NONE,
  Entity,
  FILTER_NEAREST,
  PIXELFORMAT_R8,
  type RenderComponent,
  SEMANTIC_POSITION,
  SHADERLANGUAGE_GLSL,
  ShaderChunks,
  ShaderMaterial,
  StandardMaterial,
  Texture,
  Vec3,
} from 'playcanvas'
import { motes } from '../../../prototypes/atmosphere/motes.ts'
import { fragmentGLSL, vertexGLSL } from '../../../prototypes/atmosphere/sky.ts'
import { declarations, type Surface, shadeEnd } from '../../../prototypes/atmosphere/surfaces.ts'
import { columns, length, rows, width } from '../simulation/field.ts'
import { headerTime, type View } from '../simulation/harvest.ts'

import type { Maps } from './assets.ts'
import { finishes } from './finishes.ts'
import { grassWind } from './grass.ts'
import { trackSampler } from './tracks.ts'
import { cerealVertex, grainLight, grainSurface } from './wheat.ts'

export const profiles = {
  low: { pixels: 1_000_000, shadow: 1024, grass: 14, detail: 11 },
  medium: { pixels: 1_800_000, shadow: 2048, grass: 21, detail: 15 },
  high: { pixels: 2_700_000, shadow: 3072, grass: 29, detail: 17 },
}
export type Quality = keyof typeof profiles
const azimuth = 0.41,
  altitude = 0.238
const sunVector = new Float32Array([
  Math.sin(azimuth) * Math.cos(altitude),
  Math.sin(altitude),
  -Math.cos(azimuth) * Math.cos(altitude),
])

const cropMap = `
uniform sampler2D cropMap;
float harvested(vec2 p){
  return texture2D(cropMap,p / vec2(${width}.0,${length}.0)+.5).r;
}
`

const fieldSurface = `
${trackSampler}
uniform vec4 combinePose;
uniform sampler2D pasture;
uniform sampler2D earth;
uniform sampler2D thatch;
float contactPad(vec2 d,vec2 size,float fade){
  return smoothstep(0.,fade,length(max(vec2(0.),abs(d)-size)));
}
void getAlbedo(){
  vec2 p=vPositionW.xz;
  vec2 relative=p-combinePose.xy;
  vec2 local=vec2(dot(relative,combinePose.zw),dot(relative,vec2(-combinePose.w,combinePose.z)));
  float shade=contactPad(local-vec2(0.,1.62),vec2(1.48,3.55),1.2);
  float underReel=contactPad(local-vec2(0.,-3.46),vec2(4.76,.49),.78);
  vec2 wheel=vec2(abs(local.x)-1.48,local.y);
  float tyres=min(contactPad(wheel,vec2(.38,.19),.4),contactPad(wheel-vec2(0.,3.57),vec2(.37,.2),.4));
  float trailer=contactPad(p-vec2(-26.,-53.6),vec2(1.04,5.75),1.);
  vec2 second=vec2(p.x*.8-p.y*.6,p.y*.8+p.x*.6);
  vec3 turf=texture2D(pasture,p*.206,-.46).rgb;
  vec3 detail=texture2D(pasture,second*.073,-.38).rgb;
  float patches=noiseAt(p*.174);
  float patches2=noiseAt(p*.63);
  float blades=dot(turf,vec3(.35,.52,.13));
  float moss=smoothstep(.46,.79,blades*.83+patches*.28);
  vec3 base=vVertexColor.rgb*(.53+.47*patches+.28*patches2);
  base*=pow(max(vec3(.12),(turf*.68+detail*.32)*1.98),vec3(2.27));
  base*=mix(vec3(.7,1.025,.59),vec3(.93,1.14,.77),moss);
  float edge=max(abs(p.x)-${width / 2}.,abs(p.y)-${length / 2}.);
  if(edge<.6) {
    vec3 soil=texture2D(earth,p*.189,-.54).rgb;
    vec3 clods=texture2D(earth,second*.073,-.39).rgb;
    float ridge=.5+.5*cos(p.x*31.41593+.47*patches2);
    float furrow=mix(1.,.79+.26*ridge,1.-smoothstep(.2,.48,fwidth(p.x)*5.));
    float bed=(.58+.49*patches+.33*patches2)*furrow;
    vec3 dirt=pow(max(vec3(0.),soil*.76+clods*.24),vec3(2.17))*vec3(1.,.756,.568)*bed;
    vec3 straw=texture2D(thatch,p*vec2(.34,.257)).rgb;
    float chaff=smoothstep(.73,.88,straw.r*.83+patches2*.23)*.38;
    float lip=edge+.31*(noiseAt(p*5.26)-.5)+.22*(patches2-.5);
    float stubble=edge<0.?harvested(p):1.;
    vec3 cut=mix(dirt*.66,dirt+vec3(.29,.146,.039)*chaff,stubble);
    base=mix(cut,base,smoothstep(-.075,.23,lip));
  }
  float mark=trackAt(p);
  base*=mix(vec3(1.),vec3(.62,.49,.33),mark);
  dAlbedo=base*(.24+.76*shade)*(.61+.39*underReel)*(.054+.946*tyres)*(.14+.86*trailer);
}
`
const grassNormal = `
uniform sampler2D turfNormal;
uniform sampler2D soilNormal;
void getNormal(){
  vec2 p=vPositionW.xz;
  bool crop=abs(p.x)<${width / 2}. && abs(p.y)<${length / 2}.;
  vec2 slope=(crop?texture2D(soilNormal,p*.189,-.5):texture2D(turfNormal,p*.206,-.4)).rg-.5;
  float strength=1.-smoothstep(12.,64.,distance(view_position,vPositionW));
  dNormalW=normalize(dVertexNormalW+vec3(slope.x,0.,slope.y)*strength*(crop?1.13:.85));
}
`
export function lighting(app: Application, camera: Entity, map: Texture, maps: Maps) {
  const sun = new Entity('Sunrise')
  sun.addComponent('light', {
    type: 'directional',
    intensity: 3.55,
    color: new Color(1, 0.797, 0.565),
    castShadows: true,
    shadowBounds: new BoundingBox(new Vec3(0, 12, 0), new Vec3(68, 16, 96)),
    normalOffsetBias: 0.035,
    shadowBias: 0.22,
  })
  sun.setEulerAngles(-90 + (altitude * 180) / Math.PI, (-azimuth * 180) / Math.PI, 0)
  app.root.addChild(sun)
  app.scene.ambientLight = new Color(0.61, 0.65, 0.76)
  const sky = new Entity('Golden hour')
  const skyMat = new ShaderMaterial({
    uniqueName: 'GoldenHour',
    attributes: { aPosition: SEMANTIC_POSITION },
    vertexGLSL,
    fragmentGLSL,
  })
  skyMat.cull = CULLFACE_FRONT
  skyMat.depthWrite = false
  skyMat.setParameter('dawnMap', map)
  skyMat.setParameter('sunVector', sunVector)
  skyMat.update()
  sky.addComponent('render', { type: 'sphere', material: skyMat, castShadows: false })
  sky.setLocalScale(400, 400, 400)
  app.root.addChild(sky)
  motes(app, sunVector, false)
  const simMap = new Texture(app.graphicsDevice, {
    name: 'Harvested area',
    format: PIXELFORMAT_R8,
    width: columns,
    height: rows,
    mipmaps: false,
    minFilter: FILTER_NEAREST,
    magFilter: FILTER_NEAREST,
  })
  const base = ShaderChunks.get(app.graphicsDevice, SHADERLANGUAGE_GLSL)
  const pose = new Float32Array(4)
  const time = app.graphicsDevice.scope.resolve('dawnTime')
  const detail = app.graphicsDevice.scope.resolve('stalkReach')
  const transform = base.get('transformVS')
  if (!transform?.includes('return posW;')) throw new Error('Unsupported PlayCanvas transform')
  function surface(name: string) {
    const material = new StandardMaterial()
    material.name = name
    material.diffuse.set(1, 1, 1)
    material.diffuseVertexColor = material.vertexColorGamma = true
    material.shaderChunksVersion = '2.24'
    return material
  }
  const ground = surface('Soil'),
    solid = surface('Wood'),
    stone = surface('Stone'),
    foliage = surface('Foliage'),
    grain = surface('Wheat'),
    cards = surface('Sheaves'),
    verge = surface('Wildflowers'),
    meadow = surface('Pasture'),
    sprigs = surface('Blades')
  ground.getShaderChunks(SHADERLANGUAGE_GLSL).set('diffusePS', cropMap + fieldSurface)
  ground.getShaderChunks(SHADERLANGUAGE_GLSL).set('normalMapPS', grassNormal)
  ground.setParameter('combinePose', pose)
  ground.setParameter('pasture', maps.grass)
  ground.setParameter('earth', maps.earth)
  ground.setParameter('soilNormal', maps['earth-normal'])
  ground.setParameter('thatch', maps.straw)
  ground.setParameter('turfNormal', maps['grass-normal'])
  const bales = surface('Round straw')
  const timber = surface('Timber'),
    bark = surface('Bark')
  timber.diffuseMap = maps.timber
  timber.normalMap = maps['timber-normal']
  timber.bumpiness = 0.78
  timber.gloss = 0.25
  bark.diffuseMap = maps.bark
  bark.normalMap = maps['bark-normal']
  bark.bumpiness = 0.68
  bark.gloss = 0.14
  ground.setParameter('cropMap', simMap)
  for (const mat of [grain, cards, verge]) {
    mat.cull = CULLFACE_NONE
    mat.twoSidedLighting = false
    const chunks = mat.getShaderChunks(SHADERLANGUAGE_GLSL)
    if (mat === verge) {
      chunks.set(
        'transformVS',
        `uniform float dawnTime;\n${transform.replace(
          'return posW;',
          `
        float wave=sin(dot(posW.xz,vec2(.73,.429))-dawnTime*2.39);
        posW.xz+=vec2(.094,.043)*localPos.y*localPos.y*wave;
        return posW;`,
        )}`,
      )
      continue
    }
    chunks.set('transformVS', cerealVertex(mat === grain, transform, cropMap))
    chunks.set('diffusePS', grainSurface)
    chunks.set(
      'opacityPS',
      `
      void getOpacity(){
        dAlpha=texture2D(ears,vStem.xy).a;
      }
    `,
    )
    mat.setParameter('combinePose', pose)
    mat.setParameter('cropMap', simMap)
  }
  const cutting = app.graphicsDevice.scope.resolve('cutting')
  grassWind(meadow, transform, pose)
  sprigs.cull = CULLFACE_NONE
  sprigs.twoSidedLighting = false
  grassWind(sprigs, transform, pose, true)
  const finishPart = finishes(app, map)
  foliage.getShaderChunks(SHADERLANGUAGE_GLSL).set(
    'transformVS',
    'uniform float dawnTime;\n' +
      transform.replace(
        'return posW;',
        `
    float swing=sin(posW.x*.39+posW.z*.28-dawnTime*1.33)+.45*sin(posW.y*1.28+posW.z*.82-dawnTime*2.21);
    posW.xz+=vec2(.011,.005)*max(0.,localPos.y-1.6)*swing;
    return posW;`,
      ),
  )
  const touched = new Set<StandardMaterial>()
  function finish() {
    for (const render of app.root.findComponents('render') as RenderComponent[]) {
      for (const instance of render.meshInstances) {
        const mat = instance.material
        if (!(mat instanceof StandardMaterial) || touched.has(mat) || !mat.useLighting) continue
        touched.add(mat)
        const kind: Surface = mat === verge ? 'grain' : mat === stone ? 'stone' : 'solid'
        const chunks = mat.getShaderChunks(SHADERLANGUAGE_GLSL)
        mat.shaderChunksVersion = '2.24'
        chunks.set('litUserDeclarationPS', declarations)
        let end = finishPart(mat, shadeEnd(kind, false))
        if (mat === grain || mat === cards) {
          chunks.set('litUserDeclarationPS', `${declarations}\nvarying vec4 vStem; uniform sampler2D ears;`)
          end = end.replace('color=atmosphere', grainLight.trimEnd())
        }
        if (mat === stone) {
          mat.setParameter('dawnMap', map)
          mat.setParameter('barnWood', maps.timber)
          chunks.set('litUserDeclarationPS', `${declarations}\nuniform sampler2D barnWood;`)
          end = end.replace(
            'color=atmosphere',
            `
            vec2 facade=vec2(world.x+world.z,world.y);
            float nearWall=1.-smoothstep(42.,163.,distanceToEye);
            vec3 paint=vVertexColor.rgb;
            if(abs(normal.y)>.36&&abs(normal.y)<.96){
              vec2 roof=vec2(world.z*2.85,world.y*5.4);
              roof.x+=floor(roof.y)*.5;
              vec2 seam=abs(fract(roof)-.5);
              float mortar=smoothstep(.4,.495,max(seam.x,seam.y));
              float tile=speckle(floor(roof));
              color*=mix(.85,.76+tile*.36-.26*mortar,nearWall);
            }else if(paint.b>paint.r*1.57&&paint.g<.11){
              vec3 windowSky=heavens(reflect(rayToPoint,normal));
              color+=windowSky*windowSky*vec3(.21,.17,.13)*(.53+.33*noiseAt(facade));
            }else if(paint.r>paint.g*1.43&&paint.g<.28){
              color*=.27+1.6*texture2D(barnWood,facade*.47).rgb;
              color*=1.-.39*smoothstep(.417,.495,abs(fract(facade.x*3.1)-.5))*nearWall;
            }else {
              color*=.82+.18*noiseAt(facade*1.7)+.09*noiseAt(facade*11.);
            }
            color=atmosphere`,
          )
        }
        if (mat === meadow || mat === sprigs)
          end = end.replace(
            'color=atmosphere',
            `
            float cluster=noiseAt(world.xz*.87);
            float light=smoothstep(.08,.98,cluster);
            float leaf=.76+.44*light;
            color*=leaf*vec3(.91,.97,.86);
            color+=vec3(.041,.045,.009)*cluster;
            color+=litArgs_albedo*vec3(.47,.34,.11)*pow(sunward,3.);
            color=atmosphere`,
          )
        if (mat === foliage)
          end = end.replace(
            'color=atmosphere',
            `
           vec2 leavesUV=world.xz+world.y*vec2(.8,-.4);
           float shade=noiseAt(leavesUV*3.1)*.52+noiseAt(leavesUV*8.)*.31+noiseAt(leavesUV*16.)*.17;
           float halo=pow(1.-abs(dot(normal,rayToPoint)),2.);
           color*=vec3(.69,.85,.77)*(.28+shade*1.52);
           color+=vec3(.33,.282,.076)*(.05+.33*halo)*shade*sunward;
           color+=vec3(.16,.27,.078)*smoothstep(.59,.91,shade)*.79;
           color=atmosphere`,
          )
        if (mat === timber || mat === bark)
          end = end.replace(
            'color=atmosphere',
            `
          color+=litArgs_albedo*vec3(.67,.61,.49);
          color*=.85+.22*smoothstep(-.06,.43,world.y);
          color=atmosphere`,
          )
        if (mat === bales) {
          mat.setParameter('driedHay', maps.straw)
          chunks.set('litUserDeclarationVS', 'varying vec3 vBale;')
          chunks.set('litUserMainStartVS', 'vBale=vertex_position.xyz;')
          chunks.set(
            'litUserDeclarationPS',
            `${declarations}\nvarying vec3 vBale; uniform sampler2D driedHay;`,
          )
          end = end.replace(
            'color=atmosphere',
            `
            float r=length(vBale.yz);
            vec2 side=vec2(vBale.x*.83,atan(vBale.y,vBale.z)*.31831);
            bool face=abs(vBale.x)>.82;
            vec3 hay=texture2D(driedHay,face?vBale.yz:side).rgb;
            float twist=sin(104.*r+2.*atan(vBale.z,vBale.y)+hay.r*3.);
            color*=hay*(1.39+(face?.23*twist:0.));
            color+=vec3(.22,.123,.039)*hay;
            color*=.53+.47*smoothstep(-.9,-.35,vBale.y);
            color=atmosphere`,
          )
        }
        chunks.set('endPS', end)
        mat.setParameter('dream', 1)
        mat.setParameter('sunVector', sunVector)
        mat.update()
      }
    }
  }
  let last = -1
  let mask: View['mask'] | undefined
  function update(run: View, elapsed: number, q: Quality) {
    if (run.cutCells !== last || mask !== run.mask) {
      mask = run.mask
      const pixels = simMap.lock() as Uint8Array
      pixels.set(run.mask)
      simMap.unlock()
      last = run.cutCells
    }
    cutting.setValue(run.header / headerTime)
    pose[0] = run.x
    pose[1] = run.z
    pose[2] = Math.cos(run.heading)
    pose[3] = Math.sin(run.heading)
    detail.setValue(profiles[q].detail)
    time.setValue(elapsed)
    sky.setPosition(camera.getPosition())
  }
  app.on('destroy', () => {
    simMap.destroy()
    skyMat.destroy()
    for (const mat of touched) mat.destroy()
  })
  return {
    ground,
    meadow,
    sprigs,
    bales,
    timber,
    bark,
    solid,
    stone,
    foliage,
    grain,
    cards,
    verge,
    sun,
    finish,
    update,
  }
}
export type Surfaces = ReturnType<typeof lighting>
