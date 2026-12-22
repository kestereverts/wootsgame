import {
  type AppBase,
  BUFFERUSAGE_COPY_DST,
  BUFFERUSAGE_COPY_SRC,
  type Camera,
  type CameraComponent,
  Compute,
  type Mesh,
  SHADERLANGUAGE_WGSL,
  Shader,
  StorageBuffer,
  WebgpuGraphicsDevice,
} from 'playcanvas'
import { cells, columns, cropDensity, density, length, rows, width } from '../simulation/field.ts'
import { speedrunSeed, stream } from '../simulation/random.ts'
import { fieldHeight } from '../simulation/relief.ts'
import { graphicsReady } from './assets.ts'
import type { cameras } from './cameras.ts'
import type { Surfaces } from './light.ts'
import { draw, only } from './mesh.ts'
import { cropSelectionWGSL } from './wheat.generated.ts'

const tile = 8
export const patch = 4 / density
export const sheafBit = 1 << Math.ceil(Math.log2(cells))
export const blendingBit = sheafBit << 1
export const quarterBit = sheafBit << 2

// Directly alias PlayCanvas's five-word indexed slots. Only the instance count needs atomics.
const commands = `
struct WheatDraw {
  indexCount: u32,
  instanceCount: atomic<u32>,
  firstIndex: u32,
  baseVertex: i32,
  firstInstance: u32,
}
uniform firstDraw: u32;
var<storage, read_write> wheatDraws: array<WheatDraw>;
`

const reset =
  commands +
  `
uniform indexCounts: vec4u;
@compute @workgroup_size(4)
fn main(@builtin(local_invocation_index) kind: u32) {
  let slot = uniform.firstDraw + kind;
  wheatDraws[slot].indexCount = uniform.indexCounts[kind];
  atomicStore(&wheatDraws[slot].instanceCount, 0u);
  wheatDraws[slot].firstIndex = 0u;
  wheatDraws[slot].baseVertex = 0;
  wheatDraws[slot].firstInstance = 0u;
}
`

// A workgroup covers an 8 m tile. The four lists hold close ears, stems, canopy and cut straw.
// Reserve each occupied run once per tile, then scatter original mask indices, never draw order.
const compact =
  commands +
  cropSelectionWGSL +
  `
uniform planes: array<vec4f, 6>;
uniform eye: vec3f;
uniform wheatRange: vec4f;
uniform starts: vec4u;
var cropMap: texture_2d<f32>;
var<storage, read> wheatSites: array<u32>;
var<storage, read_write> wheatIds: array<u32>;
var<workgroup> totals: array<atomic<u32>, 4>;
var<workgroup> bases: array<u32, 4>;

fn visible(point: vec3f, extent: vec3f) -> bool {
  for (var i = 0u; i < 6u; i++) {
    let plane = uniform.planes[i];
    if (dot(plane.xyz, point) + plane.w < -dot(abs(plane.xyz), extent)) { return false; }
  }
  return true;
}

fn reserve(kind: u32, count: u32) -> u32 {
  if (count == 0u) { return 0u; }
  return atomicAdd(&totals[kind], count);
}

fn rootIndex(first: u32, index: u32) -> u32 {
  return first + (index & 3u) + (index >> 2u) * ${columns}u;
}

fn detailed(first: u32, standing: u32, dist: f32) -> u32 {
  if (dist >= uniform.wheatRange.x) { return 0u; }
  if (dist < 0.8 * uniform.wheatRange.x) { return standing; }
  var bits = standing;
  var result = 0u;
  while (bits != 0u) {
    let index = firstTrailingBit(bits);
    let seed = cropSeed(wheatSites[rootIndex(first, index)]);
    if (dist < leafReach(uniform.wheatRange.x, seed)) { result |= 1u << index; }
    bits &= bits - 1u;
  }
  return result;
}

fn scatter(kind: u32, local: u32, first: u32, flags: u32) {
  var bits = flags;
  var dst = bases[kind] + local;
  while (bits != 0u) {
    let index = firstTrailingBit(bits);
    wheatIds[dst] = rootIndex(first, index);
    bits &= bits - 1u;
    dst++;
  }
}

@compute @workgroup_size(16, 16)
fn main(@builtin(workgroup_id) group: vec3u, @builtin(global_invocation_id) id: vec3u,
        @builtin(local_invocation_index) lane: u32) {
  let field = vec2f(${width / 2}, ${length / 2});
  let tile = (vec2f(group.xy) + 0.5) * ${tile}.0 - field;
  // Include relief, leaning heads, wide cards and the header's pull at the frustum edge.
  if (!visible(vec3f(tile.x, 0.65, tile.y), vec3f(5.2, 2.5, 5.2))) { return; }
  let cell = id.xy * 4u;
  let first = cell.y * ${columns}u + cell.x;
  let centre = first + ${2 * columns + 2}u;
  let xz = (vec2f(id.xy) + 0.5) * ${patch} - field;
  let point = vec3f(xz.x, cropElevation(wheatSites[centre]) + 0.65, xz.y);
  var close = 0u;
  var stems = 0u;
  var canopy = 0u;
  var quarters = 0u;
  var straw = 0u;
  var full = false;
  var bundled = false;
  if (visible(point, vec3f(1.38, 1.04, 1.38))) {
    let masks = cropMasks(cropMap, vec2i(cell));
    let distanceToEye = distance(point, uniform.eye);
    if (distanceToEye < uniform.wheatRange.y) {
      close = detailed(first, masks.x, distanceToEye);
      stems = masks.x ^ close;
    }
    if (distanceToEye < uniform.wheatRange.z) {
      bundled = masks.y == 65535u && distanceToEye > uniform.wheatRange.x - 4.1;
      if (!bundled || distanceToEye < uniform.wheatRange.x) { straw = masks.y; }
    }
    full = masks.x == 65535u;
    if (full) {
      canopy = 1u;
    } else {
      let parts = cropSquares(masks.x);
      canopy = parts.x;
      quarters = parts.y;
    }
  }
  let a = reserve(0u, countOneBits(close));
  let b = reserve(1u, countOneBits(stems));
  let c = reserve(2u, countOneBits(canopy) + countOneBits(quarters));
  let d = reserve(3u, countOneBits(straw) + u32(bundled));
  workgroupBarrier();
  if (lane < 4u) {
    let n = atomicLoad(&totals[lane]);
    if (n != 0u) {
      bases[lane] = uniform.starts[lane] + atomicAdd(&wheatDraws[uniform.firstDraw + lane].instanceCount, n);
    }
  }
  workgroupBarrier();
  scatter(0u, a, first, close);
  scatter(1u, b, first, stems);
  if (full) {
    wheatIds[bases[2] + c] = centre | ${sheafBit}u;
  } else {
    scatter(2u, c, first, canopy);
    scatter(2u, c + countOneBits(canopy), (first + ${columns + 1}u) | ${quarterBit | sheafBit}u, quarters);
  }
  scatter(3u, d, first | select(0u, ${blendingBit}u, bundled), straw);
  if (bundled) {
    wheatIds[bases[3] + d + countOneBits(straw)] = centre | ${sheafBit}u;
  }
}
`

// One immutable word per mask cell: 12 bits of terrain elevation, 8 of growth and 12 of variation.
export function sites() {
  const values = new Uint32Array(cells)
  const random = stream(speedrunSeed, 'placement')
  for (let j = 0; j < rows; j++) {
    const z = (j + 0.5) / density - length / 2
    for (let i = 0; i < columns; i++) {
      const x = (i + 0.5) / density - width / 2
      const scale =
        0.98 + (cropDensity(x, z) - 0.84) * 0.81 + 0.125 * random() + 0.052 * Math.sin(0.63 * x + 0.32 * z)
      const ground = Math.round((fieldHeight(x, z) + 2) * 1024)
      values[j * columns + i] = ground | (Math.round(scale * 192) << 12) | (Math.floor(random() * 4096) << 20)
    }
  }
  return values
}

// The distance test uses patch centres. Bound both axes by the diameter, including one end patch.
export function capacity(radius: number) {
  return 16 * (Math.ceil((2 * radius) / patch) + 1) ** 2
}

export function ranges(out: Float32Array, detail: number) {
  out[0] = 0.7 * detail
  out[1] = detail + 4
  out[2] = detail + 4
  out[3] = detail
}

export async function wheatVisibility(
  app: AppBase,
  light: Surfaces,
  layer: number,
  rear: number,
  views: ReturnType<typeof cameras>,
  meshes: readonly [Mesh, Mesh, Mesh, Mesh],
  maxDetail: number,
) {
  const device = app.graphicsDevice
  if (!(device instanceof WebgpuGraphicsDevice)) {
    const { selectWheat } = await import('./wheat-select.ts')
    return selectWheat(app, light, layer, rear, views, meshes, maxDetail, sites())
  }
  const cancel = new AbortController()
  const shaders = [reset, compact].map(
    (cshader, i) =>
      new Shader(device, {
        name: i === 0 ? 'Wheat draws' : 'Visible wheat',
        shaderLanguage: SHADERLANGUAGE_WGSL,
        cshader,
      }),
  )
  const abort = app.once('destroy', () => cancel.abort())
  let land: Uint32Array
  try {
    const prepared = Promise.all(
      shaders.map(async (shader) => {
        while (!(await device.computePipeline.prepare(shader))) await graphicsReady(app, cancel.signal)
      }),
    )
    land = sites()
    await prepared
    cancel.signal.throwIfAborted()
  } catch (error) {
    for (const shader of shaders) shader.destroy()
    throw error
  } finally {
    abort.off()
  }
  const roots = new StorageBuffer(device, land.byteLength, BUFFERUSAGE_COPY_DST)
  const upload = () => roots.write(0, land)
  const restored = device.on('devicerestored', upload)
  upload()
  const playerRange = new Float32Array(4)
  ranges(playerRange, maxDetail)
  const rearRange = new Float32Array([0, 0, 9, 0])
  const close = capacity(playerRange[0] ?? 0)
  const individual = capacity(maxDetail + 4)
  // In the blend band a fully cut patch can emit both its 16 stems and one straw card.
  const mainSize = close + individual * 2 + cells + close / 16
  const rearSize = cells + capacity(9)
  const ids = new StorageBuffer(
    device,
    4 * (mainSize + views.mirrors.length * rearSize),
    BUFFERUSAGE_COPY_SRC,
  )
  for (const material of [light.grain, light.cards]) {
    material.setParameter('wheatSites', roots)
    material.setParameter('wheatIds', ids)
  }

  function bind(camera: CameraComponent, index: number) {
    const reflected = index > 0
    const base = mainSize + (index - 1) * rearSize
    const starts = reflected
      ? [0, 0, base, base + cells]
      : [0, close, close + individual, close + individual + cells]
    const range = reflected ? rearRange : playerRange
    const names = reflected
      ? ['', '', 'Reflected wheat', 'Reflected stubble']
      : ['Wheat ears', 'Wheat stalks', 'Wheat canopy', 'Stubble']
    const indexCounts = [0, 0, 0, 0]
    const matches = (view: Camera) => view === camera.camera
    const draws = meshes.map((mesh, kind) => {
      const name = names[kind]
      if (!name) return undefined
      const entity = draw(app, name, mesh, kind === 2 ? light.cards : light.grain, false)
      only(entity, reflected ? rear : layer)
      const instance = entity.render?.meshInstances[0]
      if (!instance) throw new Error('Missing wheat mesh')
      instance.setInstancing(true, true)
      instance.isVisibleFunc = matches
      instance.setParameter('wheatBase', starts[kind] ?? 0)
      instance.setParameter('wheatRange', range)
      indexCounts[kind] = instance.getIndirectMetaData()[0] ?? 0
      return instance
    })
    const eye = new Float32Array(3)
    const passes = shaders.map((shader) => new Compute(device, shader, shader.name))
    const [clear, select] = passes
    if (!clear || !select) throw new Error('Missing wheat passes')
    clear.setParameter('indexCounts', indexCounts)
    clear.setupDispatch(1)
    select.setParameter('starts', starts)
    select.setParameter('wheatRange', range)
    select.setParameter('eye', eye)
    select.setParameter('planes[0]', camera.frustum.planeData)
    select.setParameter('cropMap', light.cropMap)
    select.setParameter('wheatSites', roots)
    select.setParameter('wheatIds', ids)
    select.setupDispatch(width / tile, length / tile)
    const active = draws[2]?.node
    const cull = app.scene.on('postcull', (view: CameraComponent | null) => {
      if (view !== camera || !active?.enabled) return
      const p = camera.entity.getPosition()
      eye[0] = p.x
      eye[1] = p.y
      eye[2] = p.z
      const first = device.getIndirectDrawSlot(draws.length)
      const buffer = device.indirectDrawBuffer
      if (!buffer) throw new Error('Missing indirect draw buffer')
      for (let i = 0; i < draws.length; i++) draws[i]?.setIndirect(camera, first + i)
      for (const pass of passes) {
        pass.setParameter('wheatDraws', buffer)
        pass.setParameter('firstDraw', first)
      }
      device.computeDispatch(passes, 'Wheat visibility')
    })
    app.on('destroy', () => {
      cull.off()
      for (const pass of passes) pass.destroy()
    })
  }
  bind(views.player, 0)
  for (const [i, camera] of views.mirrors.entries()) bind(camera, i + 1)
  app.on('destroy', () => {
    restored.off()
    roots.destroy()
    ids.destroy()
    for (const shader of shaders) shader.destroy()
  })
  return (detail: number, _mask: Readonly<Uint8Array>) => ranges(playerRange, detail)
}
