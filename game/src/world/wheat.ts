import { type AppBase, PIXELFORMAT_RGBA8, type StandardMaterial } from 'playcanvas'
import { speedrunSeed, stream } from '../simulation/random.ts'
import { sceneAtlas } from './assets.ts'
import type { cameras } from './cameras.ts'
import type { Surfaces } from './light.ts'
import { Batch, type Point } from './mesh.ts'
import { wheatWindWGSL } from './sway.generated.ts'
import { trackSampler } from './tracks.ts'
import { cropRootWGSL } from './wheat.generated.ts'
import { blendingBit, quarterBit, sheafBit, wheatVisibility } from './wheat-visibility.ts'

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

// Eight short rows share the last column of the existing ear atlas.
function strawRows(ctx: CanvasRenderingContext2D) {
  const rng = stream(speedrunSeed, 'cut rows')
  ctx.save()
  ctx.translate(7 * 256, 0)
  ctx.strokeStyle = '#f2be6d'
  for (let row = 0; row < 8; row++) {
    for (let i = 0; i < 10; i++) {
      const x = 14 + i * 25 + 9 * (rng() - 0.5)
      ctx.lineWidth = 6 + 4 * rng()
      ctx.beginPath()
      ctx.moveTo(x, 126)
      ctx.lineTo(x + 19 * (rng() - 0.5), 10 + 39 * rng())
      ctx.stroke()
    }
    ctx.translate(0, 128)
  }
  ctx.restore()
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
  for (let i = 0; i < 7; i++) plant(ctx, i)
  strawRows(ctx)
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
      far.drawImage(texture, Math.floor(rng() * 7) * 256, 0, 256, 1024, -48, -h, 96, h + 12)
      far.restore()
    }
    far.restore()
  }
  if (app.graphicsDevice.isWebGL2) return [mask(app, m.cards, swath)]
  return [mask(app, m.grain, texture), mask(app, m.cards, swath)]
}

function stalks(app: AppBase, close: boolean) {
  const b = new Batch()
  const uv: number[] = []
  function point(p: Point, paint: number, u: number, v: number) {
    uv.push(u, v)
    return b.point(p, paint)
  }
  for (const t of close ? [0, 0.41, 0.73, 1] : [0, 0.73, 1]) {
    const k = point([-0.145, t, 0], 0x0000ff, 0.007, 1 - t)
    point([0.145, t, 0], 0x0000ff, 0.993, 1 - t)
    if (k) b.indices.push(k - 2, k - 1, k, k, k - 1, k + 1)
  }
  if (close) {
    // The card carries the grains. Flag leaves and fine awns break its plane in silhouette.
    for (const side of [-1, 1]) {
      const t = side === 1 ? 0.61 : 0.43
      const leaf = 0x550000 | (Math.round(255 * t) << 8)
      const k = point([-0.006, t, 0], leaf | 152, 0.49, 0.92)
      point([0.006, t, 0], leaf | 179, 0.51, 0.92)
      point([0.009, t + 0.126, 0.097 * side], leaf | 242, 0.49, 0.92)
      point([0.029, t + 0.115, 0.098 * side], leaf | 194, 0.51, 0.92)
      point([0.048, t + 0.134, 0.181 * side], leaf | 226, 0.49, 0.92)
      point([0.06, t + 0.139, 0.18 * side], leaf | 255, 0.51, 0.92)
      point([0.089, t + 0.055, 0.251 * side], leaf | 206, 0.5, 0.92)
      for (let i = k; i < k + 5; i++) b.indices.push(i, i + 1, i + 2)
      for (let i = 0; i < 3; i++) {
        const y = 0.77 + 0.052 * i + 0.008 * side
        const awn = 0xaa00ff | (Math.round(255 * y) << 8)
        const x = (i - 1) * 0.008
        const a = point([x - 0.0017, y, 0], awn, 0.5, 0.92)
        point([x + 0.0017, y, 0], awn, 0.5, 0.92)
        point([x * 4.7, y + 0.128, side * (0.057 - i * 0.012)], awn, 0.5, 0.92)
        b.indices.push(a, a + 1, a + 2)
      }
    }
  }
  return b.mesh(app, true, uv)
}

function sheaves(app: AppBase) {
  const b = new Batch()
  const uv: number[] = []
  for (const crossed of [false, true]) {
    const k = b.p.length / 3
    for (const t of [0, 1]) {
      for (const s of [-1, 1]) {
        const x = 0.36 * s
        const z = 0.13 * t
        b.point(crossed ? [-z, t, x] : [x, t, z], crossed ? 0x0000ed : 0x0000ff)
        uv.push(0.5 + s * 0.49, 1 - t)
      }
    }
    b.indices.push(k, k + 1, k + 2, k + 2, k + 1, k + 3)
  }
  return b.mesh(app, true, uv)
}

function stubble(app: AppBase) {
  const b = new Batch()
  b.face(0xff00ff, [-0.008, 0, 0], [0.008, 0, 0], [0.012, 0.94, 0.014], [-0.001, 1, 0.014])
  b.face(0xff80ce, [-0.009, 0, -0.018], [-0.009, 0, -0.004], [-0.025, 0.78, -0.008], [-0.024, 0.87, -0.02])
  b.face(0xffffe2, [-0.09, 0.2, 0], [-0.09, 0.2, 0.012], [0.065, 0.17, 0.018], [0.093, 0.17, 0.013])
  const quad = [0, 1, 1, 1, 1, 0, 0, 0]
  return b.mesh(app, true, [...quad, ...quad, ...quad])
}

export async function crops(
  app: AppBase,
  m: Surfaces,
  layer: number,
  rear: number,
  views: ReturnType<typeof cameras>,
  maxDetail: number,
) {
  const atlases = fieldTextures(app, m)
  if (app.graphicsDevice.isWebGL2) {
    const { fieldCards } = await import('./webgl-field.ts')
    fieldCards(app, m, sheaves(app), layer, rear)
    return { atlases, update: () => {} }
  }
  const meshes = [stalks(app, true), stalks(app, false), sheaves(app), stubble(app)] as const
  const update = await wheatVisibility(app, m, layer, rear, views, meshes, maxDetail)
  return { atlases, update }
}

export function cerealDeclarations(individual: boolean) {
  return `
uniform view_position: vec3f;
uniform combinePose: vec4f;
uniform cutting: f32;
uniform dawnTime: f32;
uniform wheatBase: u32;
uniform wheatRange: vec4f;
var<storage, read> wheatIds: array<u32>;
var<storage, read> wheatSites: array<u32>;
varying vStem: vec4f;
var<private> stem: vec4f;
${individual ? trackSampler : ''}
${cropRootWGSL}
${wheatWindWGSL}`
}

const cutStraw = `
  if (vertex_color.r > 0.9) {
    let blend = smoothstep(uniform.wheatRange.x - 3.5, uniform.wheatRange.x - 0.6, far);
    let horizon = uniform.wheatRange.z;
    let fading = 1.0 - smoothstep(horizon * 0.59, horizon - 0.6, far + 1.3 * seed);
    let flattened = trackAt(root);
    let tint = (0.79 + 0.42 * seed) * vertex_color.b * (1.0 - 0.27 * flattened);
    if (sheaf) {
      let row = vertex_color.g - 0.5;
      let shift = rotate * vec2f((uv.x - 0.5) * 0.5, row * 0.34);
      let t = 1.0 - uv.y;
      let height = 0.199 * t * blend * fading * (1.0 - 0.78 * flattened);
      posW = vec4f(root.x + shift.x, plant.y - 0.015 + height, root.y + shift.y, 1.0);
      let variant = floor(fract(seed + row * 0.72) * 8.0);
      stem = vec4f((uv * 0.96 + 0.02 + vec2f(7.0, variant)) * 0.125, tint, -0.02 - t);
      return posW;
    }
    let loose = vertex_color.g > 0.9;
    let fade = fading * select(1.0, 1.0 - blend, (word & ${blendingBit}u) != 0u);
    let size = select(1.0, 0.16 + 1.05 * fract(19.0 * seed), loose);
    let shift = rotate * localPos.xz * size * fade;
    let height = (0.124 + 0.065 * fract(13.0 * seed)) * localPos.y;
    let lay = select(flattened, 0.0, loose);
    let y = plant.y - 0.013 + height * fade * (1.0 - 0.78 * lay);
    posW = vec4f(root.x + shift.x, y, root.y + shift.y - 0.086 * localPos.y * lay * fade, 1.0);
    stem = vec4f(0.0625, 0.92, tint, -0.02 - localPos.y);
    return posW;
  }`

const singleStem = `
  let reach = leafReach(uniform.wheatRange.x, seed);
  let detail = 1.0 - smoothstep(reach - 1.9, reach - 0.55, far);
  let lengthScale = 1.0 - smoothstep(uniform.wheatRange.w - 0.8, uniform.wheatRange.y - 0.6, far);
  let accessory = vertex_color.r > 0.1;
  let fold = select(1.0, detail, accessory);
  let t = mix(vertex_color.g, localPos.y, fold);
  let spread = rotate * localPos.xz * fold * lengthScale;
  let height = plant.w * mix(0.73, 1.0, lengthScale);
  let shade = select(1.0, 1.46, vertex_color.r > 0.5) * vertex_color.b;
  let variant = floor(seed * 7.0);
`

const grouped = `
  let detail = 0.0;
  let t = localPos.y;
  let blend = smoothstep(uniform.wheatRange.w - 5.0, uniform.wheatRange.w + 2.7, far);
  let above = smoothstep(0.35, 0.91, (uniform.view_position.y - plant.y) / max(0.5, far));
  let splay = vec2f(0.0, (t - 0.5) * 0.33 * above);
  let size = select(0.245, 0.96 + 0.19 * seed, sheaf);
  let spread = rotate * (localPos.xz + splay) * select(size, 0.51, quarter);
  let height = plant.w * mix(0.74, 1.055, blend);
  let shade = vertex_color.b;
  let variant = floor(fract(seed + select(0.37, 0.0, shade > 0.98)) * 8.0);
  let span = select(0.29, 1.0, sheaf);
  uv.x = 0.5 + (uv.x - 0.5) * select(span, 0.55, quarter);
`

export function cerealVertex(individual: boolean) {
  return `
  let word = wheatIds[uniform.wheatBase + pcInstanceIndex];
  let sheaf = (word & ${sheafBit}u) != 0u;
  let quarter = (word & ${quarterBit}u) != 0u;
  let centre = word & ${sheafBit - 1}u;
  let split = sheaf && !quarter && vertex_color.r < 0.9;
  let id = select(centre, select(centre - 1u, centre + 1u, vertex_color.b > 0.98), split);
  let site = wheatSites[id];
  let plant = cropRoot(id, site, sheaf);
  let root = plant.xz;
  let far = distance(uniform.view_position, plant.xyz + vec3f(0.0, 0.65, 0.0));
  let seed = cropSeed(site);
  let angle = seed * 6.2831853;
  let axis = vec2f(cos(angle), sin(angle));
  let rotate = mat2x2f(axis, vec2f(-axis.y, axis.x));
  var uv = vertex_texCoord0;
  ${individual ? cutStraw + singleStem : grouped}
  uv.x = (uv.x + variant) * 0.125;
  let breeze = wheatWind(root, seed, uniform.dawnTime);
  let delta = root - uniform.combinePose.xy;
  let lateral = dot(delta, uniform.combinePose.zw);
  let forward = vec2f(uniform.combinePose.w, -uniform.combinePose.z);
  let ahead = dot(delta, forward);
  let feeding = uniform.cutting * (1.0 - smoothstep(4.79, 5.08, abs(lateral))) * (1.0 - smoothstep(0.0, 0.69, abs(ahead - 3.98)));
  let lean = wheatBend(breeze.wind, seed, forward, feeding, 1.0);
  let curve = mix(t * max(t, 0.73), t * t, detail);
  let tip = smoothstep(0.72, 1.0, t) * vec2f(0.068, 0.025) * (0.46 + seed * 0.71 + 0.31 * breeze.twitch);
  let offset = spread + lean * curve + tip;
  let lane = abs(abs(root.x - 9.6 * floor(root.x / 9.6 + 0.5)) - 1.51);
  let press = 1.0 - smoothstep(0.075, 0.24, lane);
  let sag = 0.13 * press + 0.194 * feeding + 0.5 * dot(lean, lean);
  posW = vec4f(root.x + offset.x, plant.y - 0.022 + t * (height - sag), root.y + offset.y, 1.0);
  let tint = (0.86 + 0.37 * fract(53.0 * seed)) * (0.98 + 0.135 * breeze.gust);
  stem = vec4f(uv, tint * shade, t);
`
}

export const grainSurface = `
  fn getAlbedo() {
    let husk = mix(vec3f(0.902, 0.644, 0.241), grainTexel.rgb, smoothstep(0.57, 1.0, grainTexel.a));
    let coverage = noiseAt(vPositionW.xz * 0.53);
    let albedo = pow(husk, vec3f(1.86)) * vec3f(1.04, 0.91, 0.72);
    let straw = mix(vec3f(0.47, 0.193, 0.034), vec3f(0.98, 0.59, 0.158), painted(-vStem.w));
    dAlbedo = select(albedo, straw, vStem.w < 0.0) * max(0.0, vStem.z) * (0.57 + 0.43 * coverage);
  }
`
export const grainLight = `
  let lightThrough = smoothstep(0.55, 0.97, vStem.w) * sunlight;
  let tram = abs(abs(world.x - 9.6 * floor(world.x / 9.6 + 0.5)) - 1.51);
  let groove = 1.0 - smoothstep(0.08, 0.27, tram);
  let shade = mix(0.37, 1.04, smoothstep(0.0, 0.86, vStem.w)) * (1.0 - 0.145 * groove);
  color *= select(shade, 0.69 + 0.64 * painted(-vStem.w), vStem.w < 0.0);
  color += litArgs_albedo * vec3f(1.0, 0.79, 0.52) * (0.09 + 1.26 * pow(sunward, 6.0)) * lightThrough;
  color += vec3f(0.33, 0.179, 0.042) * pow(sunward, 11.0) * lightThrough * max(0.0, vStem.z);
`
