import {
  ADDRESS_REPEAT,
  type Application,
  PIXELFORMAT_RGBA8,
  SHADERLANGUAGE_GLSL,
  type StandardMaterial,
  Texture,
} from 'playcanvas'
import { declarations } from '../../../prototypes/atmosphere/surfaces.ts'
import { campaignSeed, stream } from '../simulation/random.ts'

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

const workshop = `
varying vec3 vWorkshop;
uniform sampler2D deposits;
vec2 surfaceCoords(vec3 p) {
  vec3 projection=abs(cross(dFdx(p),dFdy(p)));
  if(projection.y>max(projection.x,projection.z))return p.xz;
  return vec2(projection.z>projection.x?p.x:p.z,p.y);
}
`
const preparation = `
  vec3 local=vWorkshop;
  vec2 panel=surfaceCoords(local);
  vec3 variation=texture2D(deposits,panel*.71).rgb;
  vec3 fleck=texture2D(deposits,panel*1.6).rgb;
  vec3 streak=texture2D(deposits,panel*vec2(2.4,.225)).rgb;
  float noise=variation.b-.5;
  float wear=smoothstep(.61,.97,variation.r*.62+fleck.g*.31+noise*.25);
  float raised=max(0.,normal.y);
  float rim=pow(1.-clamp(abs(dot(normal,rayToPoint)),0.,1.),3.);
  vec3 reflected=reflect(rayToPoint,normal);
  float facing=dot(reflected,sunVector);
  vec3 reflectSky=pow(heavens(normalize(vec3(reflected.x,abs(reflected.y)*.65,reflected.z))),vec3(2.2));
  vec3 reflectedLight=mix(vec3(.26,.143,.071),reflectSky,smoothstep(-.19,.25,reflected.y));
  float sparkle=pow(max(0.,facing),73.);
  float dust=clamp(.17+variation.r*.65+streak.g*.31+noise*.28-fleck.r*.23,0.,1.);
  vec3 sunTint=vec3(1.,.61,.26);
`
const metal = `
  float dyed=smoothstep(.018,.19,litArgs_albedo.r);
  float sill=1.-smoothstep(.76,2.7,local.y);
  float runoff=smoothstep(.56,.92,streak.g*.6+variation.g*.4);
  float grit=wear*.18+.13*runoff+(.009+.065*sill+.076*raised)*dust*dust;
  color+=litArgs_albedo*vec3(.32,.204,.132)*(.56+.58*smoothstep(.35,3.8,local.y))+vec3(.005,.004,.003);
  color*=.92+.135*variation.r+.22*noise+.104*(streak.g-.5);
  color+=vec3(.50,.314,.144)*grit*(.29+.7*dyed);
  color+=reflectedLight*(.035+rim*.39)*(.68+.32*dyed)*(1.-grit);
  color+=sunTint*(.21*rim+.77*sparkle)*(.1+.9*sunward);
  color+=vec3(.169,.131,.069)*wear*(.55+rim);
  if(litArgs_albedo.b>litArgs_albedo.r*1.72&&litArgs_albedo.b>.039){
    color=mix(color,reflectSky*(.46+.33*rim),.72);
    color+=vec3(.005,.031,.038);
  }
`
const cereal = `
   vec2 axis=local.xz+local.y*.33;
   float scatter=texture2D(deposits,axis*.53).g;
   float kernel=texture2D(deposits,axis*.22).b;
   color=color*(.63+.42*scatter+.28*kernel+.31*noise);
   color+=vec3(.46,.228,.05)*smoothstep(.59,.86,scatter+.36*noise);
`
const tyre = `
  float rubber=1.-smoothstep(.038,.145,litArgs_albedo.r);
  float shoulder=smoothstep(.61,.85,length(local.yz));
  float residue=pow(dust,2.)*(.033+.097*shoulder);
  color+=litArgs_albedo*vec3(.37,.259,.179);
  color+=rubber*(vec3(.01,.008,.006)+residue*vec3(.43,.279,.145));
  color*=.93+noise*.28+.125*fleck.g;
  color+=vec3(.85,.67,.47)*(.015+.17*rim)*(.26+.74*raised);
  color+=sunTint*(sparkle*.23+.09*rim*sunward);
`
const glass = `
  color=mix(color,reflectedLight,.31+.57*rim);
  color+=sunTint*(sparkle*1.3+.06*pow(streak.g,3.));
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
`

export function finishes(app: Application, sky: Texture) {
  const dirt = weathering(app)
  return (material: StandardMaterial, end: string) => {
    const finish =
      material.name === 'Grain'
        ? cereal
        : material.name === 'Tinted glass'
          ? glass
          : material.name === 'Rubber and steel'
            ? tyre
            : material.name === 'Driver fabric'
              ? fabric
              : ['Enamel', 'Bodywork', 'Hardware'].includes(material.name)
                ? metal
                : null
    if (!finish) return end
    const chunks = material.getShaderChunks(SHADERLANGUAGE_GLSL)
    chunks.set('litUserDeclarationVS', 'varying vec3 vWorkshop;')
    chunks.set('litUserMainStartVS', 'vWorkshop=vertex_position.xyz;')
    chunks.set('litUserDeclarationPS', declarations + workshop)
    material.setParameter('deposits', dirt)
    material.setParameter('dawnMap', sky)
    return end.replace('color=atmosphere', `${preparation}${finish}color=atmosphere`)
  }
}
