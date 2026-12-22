import { type AppBase, FILTER_LINEAR, PIXELFORMAT_RGBA16F, Texture } from 'playcanvas'
import { DataBuffer, wholeRows } from '../data-buffer.ts'
import { rasterPass } from '../raster-pass.ts'
import { fluxWGSL, type LightVolume } from './clusters.ts'
import type { Emitters } from './emitters.ts'
import * as sign from './sign-light.generated.ts'
import * as vehicle from './vehicle-light.generated.ts'

const fragment = `
${fluxWGSL}
@fragment
fn fragmentMain(input: FragmentInput) -> FragmentOutput {
  var output: FragmentOutput;
  let texel = vec2u(pcPosition.xy);
  let image = texel.x / 160u;
  let flux = fluxAt(vec3u(texel.x % 160u, texel.y % 320u, texel.y / 320u), image);
  output.color = select(select(flux.fog, flux.rail, image == 1u), flux.spill, image == 0u);
  return output;
}`

const columns = 16,
  lengths = 64,
  heights = 3
const cellCentre = (i: number, first: number) => i * 4 + first
const firstCell = (edge: number, first: number) => Math.max(0, Math.floor((edge - first) / 4) + 1)
const lastCell = (edge: number, first: number, count: number) =>
  Math.min(count - 1, Math.ceil((edge - first) / 4) - 1)

/** The light lists of the compute version, visiting only the cells near each emitter. */
export function gatherLights(scene: Emitters, cells: Uint32Array) {
  cells.fill(0)
  const { data, grid } = scene
  const north = (grid[0] ?? 0) - 126
  const mark = (x: number, z: number, y: number, word: number, bit: number) => {
    const at = 4 * (x + z * columns + y * columns * lengths) + word
    cells[at] = (cells[at] ?? 0) | bit
  }
  for (let i = 0; i < (grid[1] ?? 0); i++) {
    const at = 4 * vehicle.start + vehicle.floats * i
    const px = data[at + vehicle.placeXIndex] ?? 0,
      pz = data[at + vehicle.placeZIndex] ?? 0,
      hx = data[at + vehicle.placeHeadingXIndex] ?? 0,
      hs = data[at + vehicle.placeHeadingSIndex] ?? 0
    const reachX = 9 * Math.abs(hs) + 27 * Math.abs(hx),
      reachZ = 9 * Math.abs(hx) + 27 * Math.abs(hs)
    for (let z = firstCell(pz - reachZ, north); z <= lastCell(pz + reachZ, north, lengths); z++) {
      const dz = cellCentre(z, north) - pz
      for (let x = firstCell(px - reachX, -30); x <= lastCell(px + reachX, -30, columns); x++) {
        const dx = cellCentre(x, -30) - px
        if (Math.abs(dx * hs + dz * hx) >= 9 || Math.abs(dx * hx - dz * hs) >= 27) continue
        // Only the two lower rows of cells lie under the 9 m limit.
        for (let y = 0; y < 2; y++) mark(x, z, y, i >> 5, 1 << (i & 31))
      }
    }
  }
  for (let i = 0; i < (grid[2] ?? 0); i++) {
    const at = 4 * sign.start + sign.floats * i
    const px = data[at + sign.panelPositionXIndex] ?? 0,
      py = data[at + sign.panelPositionYIndex] ?? 0,
      pz = data[at + sign.panelPositionZIndex] ?? 0
    for (let y = firstCell(py - 13, 2); y <= lastCell(py + 13, 2, heights); y++)
      for (let z = firstCell(pz - 18, north); z <= lastCell(pz + 18, north, lengths); z++)
        for (let x = firstCell(px - 25, -30); x <= lastCell(px + 25, -30, columns); x++)
          mark(x, z, y, 2 + (i >> 5), 1 << (i & 31))
  }
}

export function drawVolume(app: AppBase, scene: Emitters): LightVolume {
  const device = app.graphicsDevice
  const records = new Float32Array(wholeRows(scene.data.length, 4))
  const emitters = new DataBuffer(device, 'Street emitters', 'array<vec4f>', records)
  const lists = new Uint32Array(4 * columns * lengths * heights)
  const cells = new DataBuffer(device, 'Street light clusters', 'array<vec4u>', lists)
  const flux = new Texture(device, {
    name: 'Bangkok light volume',
    width: 480,
    height: 1280,
    format: PIXELFORMAT_RGBA16F,
    mipmaps: false,
    minFilter: FILTER_LINEAR,
    magFilter: FILTER_LINEAR,
  })
  const shade = rasterPass(device, 'Street light volume', flux, { fragment })
  const inputs = {
    emitters: emitters.resource,
    lightCells: cells.resource,
    lightGrid: scene.grid,
    railway: scene.railway,
    armCurve: scene.curve,
  }
  return {
    emitters: emitters.resource,
    cells: cells.resource,
    flux,
    draw() {
      records.set(scene.data)
      emitters.write()
      gatherLights(scene, lists)
      cells.write()
      for (const [name, value] of Object.entries(inputs)) device.scope.resolve(name).setValue(value)
      shade.pass.render()
    },
    destroy() {
      emitters.destroy()
      cells.destroy()
      shade.destroy()
    },
  }
}
