import { type Application, type Entity, type StandardMaterial, Texture } from 'playcanvas'
import { length, width } from '../simulation/field.ts'
import { campaignSeed, stream } from '../simulation/random.ts'
import { fieldHeight } from '../simulation/relief.ts'
import type { Surfaces } from './light.ts'
import { Batch, draw, only, type Site } from './mesh.ts'

function blade(ctx: CanvasRenderingContext2D, x: number, y: number, side: number, h: number) {
  const pale = ctx.createLinearGradient(x, y, x + side * 94, y - h * 0.42)
  pale.addColorStop(0, '#996129')
  pale.addColorStop(0.52, '#ecc875')
  pale.addColorStop(1, '#e1aa43')
  ctx.fillStyle = pale
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.bezierCurveTo(x + side * 42, y - h * 0.68, x + side * 63, y - h, x + side * 112, y - h * 0.66)
  ctx.bezierCurveTo(x + side * 73, y - h * 0.72, x + side * 64, y - h * 0.56, x, y + 34)
  ctx.fill()
}

function plant(ctx: CanvasRenderingContext2D, variant: number) {
  const rng = stream(campaignSeed, `ear${variant}`)
  ctx.save()
  ctx.translate(256 * variant + 128, 0)
  const stem = ctx.createLinearGradient(-7, 0, 9, 0)
  stem.addColorStop(0, '#84491f')
  stem.addColorStop(0.46, '#ffde81')
  stem.addColorStop(1, '#a66224')
  ctx.fillStyle = stem
  ctx.fillRect(-6, 116, 12, 910)
  for (const y of [790, 562, 394]) {
    ctx.fillStyle = '#be843b'
    ctx.fillRect(-8, y, 16, 11)
    blade(ctx, 0, y, (y === 562) !== (variant % 2 === 0) ? 1 : -1, 99 + rng() * 153)
  }
  ctx.strokeStyle = '#ffea95'
  ctx.lineWidth = 2.3
  for (let i = 0; i < 13; i++) {
    for (const s of [-1, 1]) {
      const x = s * (7 + rng() * 4),
        y = 254 - i * 12 + s * 2
      const w = (0.72 + 0.24 * Math.sin(i * 0.27)) * (0.85 + 0.22 * rng())
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.quadraticCurveTo(s * 35 * w, y - 43, s * (36 + 27 * rng()) * w, y - 78 - 22 * rng())
      ctx.stroke()
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(0.58 * s)
      const gradient = ctx.createLinearGradient(-11, 0, 11, 0)
      gradient.addColorStop(0, '#974d13')
      gradient.addColorStop(0.34, '#d58c29')
      gradient.addColorStop(0.72, '#ffe79e')
      gradient.addColorStop(1, '#b67a23')
      ctx.fillStyle = gradient
      ctx.beginPath()
      ctx.ellipse(0, 0, 11.8 * w, 25 * w, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
  }
  ctx.restore()
}

function mask(app: Application, mat: StandardMaterial, source: HTMLCanvasElement) {
  const texture = new Texture(app.graphicsDevice, {
    name: mat.name,
    width: source.width,
    height: source.height,
    mipmaps: true,
  })
  texture.anisotropy = 4
  texture.setSource(source)
  mat.opacityMap = texture
  mat.opacityMapChannel = 'a'
  mat.alphaTest = 0.26
  mat.alphaToCoverage = true
  mat.setParameter('ears', texture)
  mat.update()
  app.on('destroy', () => texture.destroy())
}

function fieldTextures(app: Application, m: Surfaces) {
  const texture = document.createElement('canvas'),
    swath = document.createElement('canvas')
  texture.width = 2048
  texture.height = 1024
  swath.width = 2048
  swath.height = 512
  const ctx = texture.getContext('2d'),
    far = swath.getContext('2d')
  if (!ctx || !far) throw new Error('Missing grain surface')
  const rng = stream(campaignSeed, 'sheaves')
  for (let i = 0; i < 8; i++) plant(ctx, i)
  for (let i = 0; i < 8; i++) {
    far.save()
    far.translate(256 * i, 0)
    far.beginPath()
    far.rect(1, 0, 254, 512)
    far.clip()
    for (let j = 0; j < 23; j++) {
      far.save()
      far.translate(7 + 242 * rng(), 520)
      far.rotate((rng() - 0.5) * 0.24)
      const h = 418 + 97 * rng()
      far.drawImage(texture, Math.floor(rng() * 8) * 256, 0, 256, 1024, -48, -h, 96, h + 12)
      far.restore()
    }
    far.restore()
  }
  mask(app, m.grain, texture)
  mask(app, m.cards, swath)
}

function stalks(app: Application, close: boolean) {
  const b = new Batch(),
    uv: number[] = []
  const random = stream(campaignSeed, 'stalks')
  const n = close ? 8 : 1
  for (let i = 0; i < n; i++) {
    const x = close ? ((i % 2) - 0.5) * 0.2 + 0.048 * (random() - 0.5) : 0
    const z = close ? (Math.floor(i * 0.5) - 1.5) * 0.1 + 0.06 * (random() - 0.5) : 0
    const angle = i * 2.4 + 0.31
    const h = close ? 0.91 + random() * 0.23 : 1.04
    const tint = Math.round(150 + random() * 105)
    // The split point, packed as two unsigned bytes, is common to every vertex on a stem.
    const color = (Math.round(128 + x * 255) << 16) | (Math.round(128 + z * 255) << 8) | tint
    const r = close ? 0.147 : 0.307
    const base = b.p.length / 3
    for (const [j, t] of (close ? [0, 0.43, 0.758, 1] : [0, 1]).entries()) {
      for (const s of [-1, 1]) {
        b.point([x + s * r * Math.cos(angle), t * h, z + s * r * Math.sin(angle)], color)
        uv.push((i + 0.5 + s * 0.493) / 8, 1 - t)
      }
      if (j) {
        const k = base + 2 * j
        b.indices.push(k - 2, k - 1, k, k, k - 1, k + 1)
      }
    }
  }
  return b.mesh(app, true, uv)
}

export function crops(app: Application, m: Surfaces, layer: number, rear: number) {
  fieldTextures(app, m)
  const close = stalks(app, true),
    canopy = stalks(app, false)
  const random = stream(campaignSeed, 'placement'),
    clumpRandom = stream(campaignSeed, 'mid distance')
  const tiles: { x: number; z: number; entity: Entity }[] = []
  const clumps: Site[] = []
  for (let x = -width / 2; x < width / 2; x += 8)
    for (let z = -length / 2; z < length / 2; z += 8) {
      const sites: Site[] = []
      for (let i = 0; i < 20; i++)
        for (let j = 0; j < 20; j++) {
          const a = x + 0.4 * (i + 0.5) + 0.043 * (random() - 0.5),
            b = z + 0.4 * (j + 0.5) + 0.052 * (random() - 0.5)
          const y = fieldHeight(a, b)
          const height = 0.96 + 0.129 * random() + 0.055 * Math.sin(0.63 * a + 0.32 * b)
          sites.push([a, y - 0.025, b, 1, height, (random() - 0.5) * 0.46])
          clumps.push([a, y - 0.056, b, 0.87 + 0.29 * clumpRandom(), height, Math.PI * clumpRandom()])
        }
      const entity = draw(app, `Wheat ${x},${z}`, close, m.grain, false, sites)
      if (entity.render) entity.render.layers = [layer]
      tiles.push({ x: x + 4, z: z + 4, entity })
    }
  only(draw(app, 'Wheat canopy', canopy, m.cards, false, clumps), layer)
  const shells = new Batch()
  for (const height of [0.21, 0.51, 0.84]) {
    const step = 2
    for (let z = -length / 2; z <= length / 2; z += step)
      for (let x = -width / 2; x <= width / 2; x += step) {
        const k = shells.point([x, fieldHeight(x, z) + height, z], height > 0.8 ? 0xffc362 : 0xbe842f)
        if (z === -length / 2 || x === -width / 2) continue
        const j = k - width / step - 1
        shells.indices.push(j - 1, k - 1, k, j - 1, k, j)
      }
  }
  only(draw(app, 'Reflected wheat', shells.mesh(app, true), m.reflection, false), rear)
  return (x: number, z: number, detail: number) => {
    const range = detail + 5.7
    for (const tile of tiles) tile.entity.enabled = (tile.x - x) ** 2 + (tile.z - z) ** 2 < range * range
  }
}

export function cerealVertex(near: boolean, transform: string, mask: string) {
  return `${mask}
    uniform vec3 view_position;
    uniform vec4 combinePose;
    uniform float cutting;
    uniform float stalkReach;
    uniform float dawnTime;
    varying vec4 vStem;
    ${transform.replace(
      'return posW;',
      `
      vec2 origin=modelMatrix[3].xz;
      vec2 offset=vertex_color.rg-vec2(128./255.);
      vec2 root=(modelMatrix*vec4(offset.x,0.,offset.y,1.)).xz;
      float far=length(view_position.xz-origin);
      float t=1.-vertex_texCoord0.y;
      float clipped=harvested(root);
      float seed=fract(dot(root,vec2(23.61,88.43)));
      float border=smoothstep(stalkReach-5.,stalkReach,far);
      float wave=sin(dot(root,vec2(.73,.429))-dawnTime*2.39);
      float gust=wave+.55*sin(dot(root,vec2(1.37,-.63))-dawnTime*3.71);
      float twitch=sin(6.28*seed+dawnTime*4.31);
      vec2 wind=vec2(.096,.049)*(.58+gust+.38*twitch)+vec2(.028,-.04)*sin(dawnTime*1.52+root.y*.65);
      vec2 delta=root-combinePose.xy;
      float lateral=dot(delta,combinePose.zw);
      vec2 forward=vec2(combinePose.w,-combinePose.z);
      float ahead=dot(delta,forward);
      float feeding=cutting*(1.-smoothstep(4.79,5.08,abs(lateral)))*(1.-smoothstep(.0,.69,abs(ahead-3.98)));
      vec2 bend=(wind+vec2(.145,-.113)*(seed-.5)-forward*feeding*.28)*t*t;
      posW.xz+=bend;
      posW.xz+=smoothstep(.72,1.,t)*vec2(.077,.025)*(.46+seed*.71+.31*twitch);
      posW.y-=t*(.194*feeding+.5*dot(bend,bend));
      vec2 uv=vertex_texCoord0;
      float lane=abs(abs(mod(root.x+4.8,9.6)-4.8)-1.51);
      float press=(1.-smoothstep(.075,.24,lane))*(1.-clipped);
      posW.y-=.13*press*t;
      float tint=(.7+.35*vertex_color.b+.27*seed)*(.94+.144*gust);
      ${
        near
          ? `
      if(clipped>.5){
        float stub=min(1.,t/.43);
        posW.xz-=bend+smoothstep(.72,1.,t)*vec2(.077,.025)*(.46+seed*.71+.31*twitch);
        posW.y=modelMatrix[3].y+stub*(.122+.085*seed);
        uv.y=1.-stub*.17;
        tint*=1.38;
      }
      posW.y-=1.51*border;
      `
          : `
      uv.x+=floor(seed*8.)*.125;
      posW.y-=1.52*clipped;
      posW.y-=.24*(1.-smoothstep(stalkReach-8.,stalkReach-4.,far));
      `
      }
      vStem=vec4(uv,tint,t);
      return posW;`,
    )}
  `
}

export const grainSurface = `
  void getAlbedo(){
    vec4 texel=texture2D(ears,vStem.xy);
    vec3 husk=mix(vec3(.902,.644,.241),texel.rgb,smoothstep(.57,1.,texel.a));
    float coverage=noiseAt(vPositionW.xz*.53);
    dAlbedo=pow(husk,vec3(1.86))*vec3(1.04,.91,.72)*vStem.z*(.54+.46*coverage);
  }
`
export const grainLight = `
  float lightThrough=smoothstep(.53,.98,vStem.w)*sunlight;
  float tram=abs(abs(mod(world.x+4.8,9.6)-4.8)-1.51);
  float groove=1.-smoothstep(.08,.27,tram);
  color*=mix(.39,1.03,smoothstep(.0,.86,vStem.w))*(1.-.145*groove);
  color+=litArgs_albedo*vec3(1.,.79,.52)*(.09+1.18*pow(sunward,6.))*lightThrough;
  color+=vec3(.32,.167,.029)*pow(sunward,11.)*lightThrough*vStem.z;

`
