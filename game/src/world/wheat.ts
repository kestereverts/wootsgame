import { type AppBase, type Entity, PIXELFORMAT_RGBA8, type StandardMaterial } from 'playcanvas'
import { length, width } from '../simulation/field.ts'
import { speedrunSeed, stream } from '../simulation/random.ts'
import { fieldHeight } from '../simulation/relief.ts'
import { sceneAtlas } from './assets.ts'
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
  const rng = stream(speedrunSeed, `ear${variant}`)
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

function mask(app: AppBase, mat: StandardMaterial, source: HTMLCanvasElement) {
  const atlas = sceneAtlas(app, mat.name, source, PIXELFORMAT_RGBA8, 4)
  mat.opacityMap = atlas.texture
  mat.opacityMapChannel = 'a'
  mat.alphaTest = 0.26
  mat.alphaToCoverage = true
  mat.setParameter('ears', atlas.texture)
  mat.update()
  return atlas
}

function fieldTextures(app: AppBase, m: Surfaces) {
  const texture = document.createElement('canvas'),
    swath = document.createElement('canvas')
  texture.width = 2048
  texture.height = 1024
  swath.width = 2048
  swath.height = 512
  const ctx = texture.getContext('2d'),
    far = swath.getContext('2d')
  if (!ctx || !far) throw new Error('Missing grain surface')
  const rng = stream(speedrunSeed, 'sheaves')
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
  return [mask(app, m.grain, texture), mask(app, m.cards, swath)]
}

function stalks(app: AppBase, close: boolean) {
  const b = new Batch(),
    uv: number[] = []
  const random = stream(speedrunSeed, 'stalks')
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

export function crops(app: AppBase, m: Surfaces, layer: number, rear: number) {
  const atlases = fieldTextures(app, m)
  const close = stalks(app, true),
    canopy = stalks(app, false)
  const random = stream(speedrunSeed, 'placement'),
    clumpRandom = stream(speedrunSeed, 'mid distance')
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
  function update(x: number, z: number, detail: number) {
    const range = detail + 5.7
    for (const tile of tiles) tile.entity.enabled = (tile.x - x) ** 2 + (tile.z - z) ** 2 < range * range
  }
  return { atlases, update }
}

export function cerealVertex(near: boolean, transform: string, mask: string) {
  return `${mask}
    uniform view_position: vec3f;
    uniform combinePose: vec4f;
    uniform cutting: f32;
    uniform stalkReach: f32;
    uniform dawnTime: f32;
    varying vStem: vec4f;
    var<private> stem: vec4f;
${transform.replace(
  'return posW;',
  `
      let origin = modelMatrix[3].xz;
      let offset = vertex_color.rg - vec2f(128.0 / 255.0);
      let root = (modelMatrix * vec4f(offset.x, 0.0, offset.y, 1.0)).xz;
      let far = length(uniform.view_position.xz - origin);
      let t = 1.0 - vertex_texCoord0.y;
      let clipped = harvested(root);
      let seed = fract(dot(root, vec2f(23.61, 88.43)));
      let border = smoothstep(uniform.stalkReach - 5.0, uniform.stalkReach, far);
      let wave = sin(dot(root, vec2f(0.73, 0.429)) - uniform.dawnTime * 2.39);
      let gust = wave + 0.55 * sin(dot(root, vec2f(1.37, -0.63)) - uniform.dawnTime * 3.71);
      let twitch = sin(6.28 * seed + uniform.dawnTime * 4.31);
      let wind = vec2f(0.096, 0.049) * (0.58 + gust + 0.38 * twitch) + vec2f(0.028, -0.04) * sin(uniform.dawnTime * 1.52 + root.y * 0.65);
      let delta = root - uniform.combinePose.xy;
      let lateral = dot(delta, uniform.combinePose.zw);
      let forward = vec2f(uniform.combinePose.w, -uniform.combinePose.z);
      let ahead = dot(delta, forward);
      let feeding = uniform.cutting * (1.0 - smoothstep(4.79, 5.08, abs(lateral))) * (1.0 - smoothstep(0.0, 0.69, abs(ahead - 3.98)));
      let bend = (wind + vec2f(0.145, -0.113) * (seed - 0.5) - forward * feeding * 0.28) * t * t;
      let tip = smoothstep(0.72, 1.0, t) * vec2f(0.077, 0.025) * (0.46 + seed * 0.71 + 0.31 * twitch);
      let sway = vec4f(bend.x + tip.x, 0.0, bend.y + tip.y, 0.0);
      posW += sway;
      posW.y -= t * (0.194 * feeding + 0.5 * dot(bend, bend));
      var uv = vertex_texCoord0;
      let lane = abs(abs(root.x - 9.6 * floor(root.x / 9.6 + 0.5)) - 1.51);
      let press = (1.0 - smoothstep(0.075, 0.24, lane)) * (1.0 - clipped);
      posW.y -= 0.13 * press * t;
      var tint = (0.7 + 0.35 * vertex_color.b + 0.27 * seed) * (0.94 + 0.144 * gust);
${
  near
    ? `
      if (clipped > 0.5) {
        let stub = min(1.0, t / 0.43);
        posW -= sway;
        posW.y = modelMatrix[3].y + stub * (0.122 + 0.085 * seed);
        uv.y = 1.0 - stub * 0.17;
        tint *= 1.38;
      }
      posW.y -= 1.51 * border;
`
    : `
      uv.x += floor(seed * 8.0) * 0.125;
      posW.y -= 1.52 * clipped;
      posW.y -= 0.24 * (1.0 - smoothstep(uniform.stalkReach - 8.0, uniform.stalkReach - 4.0, far));
`
}
      stem = vec4f(uv, tint, t);
      return posW;`,
)}
  `
}

export const grainSurface = `
  fn getAlbedo() {
    let texel = textureSample(ears, earsSampler, vStem.xy);
    let husk = mix(vec3f(0.902, 0.644, 0.241), texel.rgb, smoothstep(0.57, 1.0, texel.a));
    let coverage = noiseAt(vPositionW.xz * 0.53);
    dAlbedo = pow(husk, vec3f(1.86)) * vec3f(1.04, 0.91, 0.72) * vStem.z * (0.54 + 0.46 * coverage);
  }
`
export const grainLight = `
  let lightThrough = smoothstep(0.53, 0.98, vStem.w) * sunlight;
  let tram = abs(abs(world.x - 9.6 * floor(world.x / 9.6 + 0.5)) - 1.51);
  let groove = 1.0 - smoothstep(0.08, 0.27, tram);
  color *= mix(0.39, 1.03, smoothstep(0.0, 0.86, vStem.w)) * (1.0 - 0.145 * groove);
  color += litArgs_albedo * vec3f(1.0, 0.79, 0.52) * (0.09 + 1.18 * pow(sunward, 6.0)) * lightThrough;
  color += vec3f(0.32, 0.167, 0.029) * pow(sunward, 11.0) * lightThrough * vStem.z;

`
