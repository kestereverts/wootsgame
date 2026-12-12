import {
  ADDRESS_REPEAT,
  type Application,
  PIXELFORMAT_RGBA8,
  SHADERLANGUAGE_GLSL,
  type StandardMaterial,
  Texture,
} from 'playcanvas'
import { campaignSeed, stream } from '../simulation/random.ts'
import { declarations, vehicleAmbient } from './daylight.ts'
import { enabled } from './exposure.ts'

function weathering(app: Application) {
  const size = 512
  const texture = new Texture(app.graphicsDevice, {
    name: 'Dust, streaks and mottling',
    width: size,
    height: size,
    format: PIXELFORMAT_RGBA8,
    mipmaps: true,
    addressU: ADDRESS_REPEAT,
    addressV: ADDRESS_REPEAT,
  })
  const bytes = texture.lock() as Uint8Array
  const random = stream(campaignSeed, 'deposits')
  const noise = Float32Array.from({ length: size * size }, () => random() - 0.5)
  function sample(x: number, y: number, n: number) {
    const u = (x * n) / size,
      v = (y * n) / size
    const a = Math.floor(u),
      b = Math.floor(v)
    const fx = u - a,
      fy = v - b
    const dx = fx * fx * (3 - 2 * fx),
      dy = fy * fy * (3 - 2 * fy)
    const i = b * n,
      j = ((b + 1) % n) * n,
      r = (a + 1) % n
    return (
      ((noise[i + a] ?? 0) * (1 - dx) + (noise[i + r] ?? 0) * dx) * (1 - dy) +
      ((noise[j + a] ?? 0) * (1 - dx) + (noise[j + r] ?? 0) * dx) * dy
    )
  }
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let total = 0
      for (let n = 4; n < size; n *= 2) total += sample(x, y, n) * (2 / Math.sqrt(n))
      const offset = 4 * (y * size + x)
      bytes[offset] = Math.min(255, Math.max(0, 128 + total * 144))
      bytes[offset + 1] = Math.min(255, Math.max(0, 128 + 166 * sample(x, y, 128) + 94 * sample(x, y, 256)))
      bytes[offset + 2] = random() * 255
      bytes[offset + 3] = 255
    }
  texture.unlock()
  app.on('destroy', () => texture.destroy())
  return texture
}

function mould(app: Application) {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 64
  const c = canvas.getContext('2d')
  if (!c) throw new Error('Missing tyre mould')
  c.fillStyle = 'white'
  c.font = '900 41px sans-serif'
  c.textBaseline = 'middle'
  c.textAlign = 'center'
  c.fillText('G U T L A N D    •    A G R I   6 8', 256, 32)
  c.fillText('R A D I A L    /    W G   1 0', 768, 32)
  const texture = new Texture(app.graphicsDevice, {
    name: 'Moulded rubber',
    width: 1024,
    height: 64,
    mipmaps: true,
  })
  texture.setSource(canvas)
  app.on('destroy', () => texture.destroy())
  return texture
}

const workshop = `
varying vec3 vWorkshop;
uniform sampler2D deposits;
uniform sampler2D horizonMap;
uniform sampler2D mouldMap;
uniform float wheelRadius;
vec2 panel;
vec3 variation, fleck, streak;
float dust, wear, surfaceGloss, steel, noise;
vec2 surfaceCoords(vec3 p) {
  vec3 projection=abs(cross(dFdx(p),dFdy(p)));
  if(projection.y>max(projection.x,projection.z))return p.xz;
  return vec2(projection.z>projection.x?p.x:p.z,p.y);
}
`

function patina(wheel: boolean, glazing: boolean, cloth: boolean) {
  return `
void getNormal(){
  panel=surfaceCoords(vWorkshop);
  variation=texture2D(deposits,panel*.71).rgb;
  fleck=texture2D(deposits,panel*1.6).rgb;
  streak=texture2D(deposits,panel*vec2(2.4,.225)).rgb;
  noise=variation.b-.5;
  float up=max(0.,dVertexNormalW.y);
  float exposed=smoothstep(.018,.28,fwidth(dVertexNormalW.x)+fwidth(dVertexNormalW.z));
  float dark=1.-smoothstep(.043,.13,litArgs_albedo.r);
  float runoff=smoothstep(.61,.91,streak.g*.63+variation.g*.37);
  float spray=1.-smoothstep(.39,1.96,vPositionW.y);
  float pocket=1.-smoothstep(.04,.31,variation.r);
  dust=clamp(.17+.49*variation.r+.36*streak.g+noise*.22-fleck.r*.19,0.,1.);
  wear=smoothstep(.63,.91,variation.r*.62+fleck.g*.31+noise*.25);
  float chips=wear*(.016+.63*exposed);
  float residue=dust*(.023+.18*spray+.19*up+.15*pocket+.083*runoff);
  float polish=.41+.28*smoothstep(.06,.3,litArgs_albedo.r)+.09*exposed;
  steel=clamp(.095+.48*dark+chips,0.,.77);
  ${
    wheel
      ? `
    float radius=length(vWorkshop.yz);
    float lug=smoothstep(.57,.84,radius);
    if(wheelRadius>0.){
      float t=radius/wheelRadius;
      float arc=atan(vWorkshop.z*sign(vWorkshop.x),vWorkshop.y)*.15915494;
      vec2 uv=vec2(.25-arc,1.-(t-.63)*7.6);
      float sidewall=step(.63,t)*step(t,.76)*step(.39,abs(vWorkshop.x));
      float relief=texture2D(mouldMap,uv).a;
      float edge=texture2D(mouldMap,uv+vec2(.001,.043)).a;
      litArgs_albedo+=vec3(.039,.035,.027)*sidewall*max(0.,1.61*relief-edge);
    }
    float tooth=step(vWorkshop.z,-3.84)*step(.15,litArgs_albedo.r);
    residue=dark*(.053+.26*lug)*dust*dust;
    polish=mix(.69,.21+.16*lug,dark);
    steel=.49*(1.-dark)+.38*tooth;
    polish+=.2*tooth;
    chips=0.;`
      : glazing
        ? `
    residue=.032*runoff;
    polish=.93;
    steel=.06;
    chips=0.;`
        : cloth
          ? `
    residue=0.;
    steel=0.;
    polish=.18;
    chips=0.;`
          : `
    vec3 part=vWorkshop;
    float back=step(5.2,part.z)*step(1.63,part.y)*step(part.y,3.54)*step(abs(part.x),1.71);
    float seam=1.-smoothstep(.002,.021,abs(abs(part.x)-1.256));
    float louvre=1.-smoothstep(.98,1.065,abs(part.x));
    float inset=step(2.07,part.y)*step(part.y,3.218)*louvre;
    float grille=back*inset*(1.-smoothstep(.073,.135,part.z-5.599+(part.y-1.689)*.178));
    litArgs_albedo*=1.-back*.4*seam;
    litArgs_albedo*=1.-.71*grille;
    residue+=back*(runoff*.094+.075*seam);
    polish=mix(polish,.21,grille);
    steel*=1.-grille;
    float pane=step(litArgs_albedo.r*1.72,litArgs_albedo.b)*step(.039,litArgs_albedo.b);
    polish=mix(polish,.912,pane);
    residue*=1.-pane;`
  }
  surfaceGloss=clamp(polish-.57*residue+.069*(fleck.g-.5)+.086*chips,.11,.95);
  litArgs_albedo*=.937+.11*variation.r+.16*noise+.074*(streak.g-.5);
  litArgs_albedo=mix(litArgs_albedo,vec3(.39,.335,.261),chips);
  litArgs_albedo=mix(litArgs_albedo,vec3(.366,.217,.087),residue);
  vec3 rough=vec3(fleck.g-.5,variation.g-.5,streak.g-.5);
  dNormalW=normalize(dVertexNormalW+rough*(.018+.12*residue+.13*chips));
}
`
}

const preparation = `
  vec3 local=vWorkshop;
  float rim=pow(1.-clamp(abs(dot(normal,rayToPoint)),0.,1.),4.);
`
const paint = `
  float lacquer=smoothstep(.12,.47,litArgs_albedo.r-litArgs_albedo.b);
  float facing=max(0.,dot(normal,sunVector))*sunlight;
  color*=1.-.39*lacquer*facing;
  color.b*=1.-.39*lacquer*facing;
  color+=lacquer*vec3(.093,.037,.006)*(.52+.48*normal.y);
`
const environment = `
  vec3 reflected=reflect(rayToPoint,normal);
  float blur=1.-surfaceGloss;
  vec3 dir=normalize(vec3(reflected.x,max(.095,reflected.y),reflected.z));
  vec3 sky=pow(heavens(dir),vec3(2.2));
  sky=mix(sky,vec3(.36,.469,.645),smoothstep(.18,.8,blur));
  float roll=.028+.46*blur*blur;
  vec2 uv=vec2(atan(reflected.x,reflected.z)*.15915494+.5,(reflected.y+.1)*2.);
  vec4 horizon=texture2DLod(horizonMap,uv,blur*5.7);
  vec3 ridge=horizon.rgb;
  vec3 field=surroundings(world.xz+reflected.xz*(1.+max(0.,world.y)*1.25),1.+blur*3.);
  vec3 lower=mix(field*.84,ridge,smoothstep(-.2-roll,.04+roll,reflected.y));
  vec3 reflectedLight=mix(lower,sky*1.69,(1.-horizon.a)*smoothstep(-.16,.11,reflected.y));
  reflectedLight*=.45+.55*smoothstep(-.21,1.74,world.y);
  float gloss=surfaceGloss*surfaceGloss;
  vec3 glaze=reflectedLight*(.029+.19*steel+.69*rim)*(.26+1.19*gloss);
  float horizonEdge=1.-smoothstep(.0,.083+blur*.135,abs(reflected.y-.16));
  glaze+=lacquer*horizonEdge*vec3(.39,.28,.145)*gloss;
  color+=glaze;
`
const metal = `
  if(litArgs_albedo.b>litArgs_albedo.r*1.72&&litArgs_albedo.b>.039){
    color=mix(color,reflectedLight*(.46+.33*rim),.72);
    color+=vec3(.005,.031,.038);
  }
`
const glass = `
  color=mix(color,reflectedLight,.42+.45*rim);
`
const cereal = `
   vec2 axis=local.xz+local.y*.33;
   float scatter=texture2D(deposits,axis*.53).g;
   float kernel=texture2D(deposits,axis*.22).b;
   color=color*(.63+.42*scatter+.28*kernel+.31*noise);
   color+=vec3(.46,.228,.05)*smoothstep(.59,.86,scatter+.36*noise);
`
const fabric = `
  float skin=smoothstep(.04,.16,litArgs_albedo.r-litArgs_albedo.b);
  float hair=skin*(1.-smoothstep(.044,.144,litArgs_albedo.g));
  vec2 weave=sin(panel*188.);
  float check=weave.x*weave.y;
  float seam=1.-smoothstep(.03,.14,min(abs(weave.x),abs(weave.y)));
  float clothing=(1.-skin)*smoothstep(2.49,2.66,local.y)*(1.-smoothstep(3.022,3.09,local.y));
  color*=.86+noise*.23+.14*variation.g;
  color*=1.-.22*skin-.13*hair;
  color*=1.+hair*(.62*(streak.g-.5)+.46*(fleck.b-.5));
  color+=clothing*vec3(.034,.043,.039)*(.35+.36*check+.65*seam);
  color+=vec3(.086,.045,.02)*rim;
  ${
    enabled('reflections')
      ? `if(litArgs_albedo.b>litArgs_albedo.r*1.6 && litArgs_albedo.b<.041){
    vec3 lens=reflect(rayToPoint,normal);
    color+=pow(heavens(lens),vec3(2.2))*(.08+.28*rim)*smoothstep(-.1,.19,lens.y);
  }`
      : ''
  }
`

export function finishes(app: Application, sky: Texture, crop: Texture, horizon: Texture) {
  const dirt = weathering(app)
  const letters = mould(app)
  return (material: StandardMaterial) => {
    const finish =
      material.name === 'Grain'
        ? cereal
        : material.name === 'Tinted glass'
          ? glass
          : material.name === 'Rubber and steel'
            ? ''
            : material.name === 'Driver fabric'
              ? fabric
              : ['Enamel', 'Bodywork', 'Hardware'].includes(material.name)
                ? metal
                : null
    if (finish === null) return ''
    const chunks = material.getShaderChunks(SHADERLANGUAGE_GLSL)
    chunks.set('litUserDeclarationVS', 'varying vec3 vWorkshop;')
    chunks.set('litUserMainStartVS', 'vWorkshop=vertex_position.xyz;')
    chunks.set('litUserDeclarationPS', declarations + workshop)
    chunks.set('ambientPS', vehicleAmbient)

    if (material.name === 'Rubber and steel') {
      material.setParameter('wheelRadius', 0)
      material.setParameter('mouldMap', letters)
    }
    material.setParameter('horizonMap', horizon)
    chunks.set(
      'normalMapPS',
      patina(material.name === 'Rubber and steel', finish === glass, finish === fabric || finish === cereal),
    )
    chunks.set('glossPS', 'void getGlossiness(){dGlossiness=surfaceGloss;}')
    chunks.set('metalnessPS', 'void getMetalness(){dMetalness=steel;}')
    material.setParameter('cropMap', crop)
    material.setParameter('deposits', dirt)
    material.setParameter('dawnMap', sky)
    const reflective = finish !== fabric && finish !== cereal
    const body = reflective ? paint : ''
    const response =
      enabled('reflections') && reflective
        ? body + environment + finish
        : body + (finish === glass || finish === metal ? '' : finish)
    return preparation + response
  }
}
