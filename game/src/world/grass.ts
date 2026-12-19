import { type AppBase, CULLFACE_NONE, type Entity, type StandardMaterial, Texture } from 'playcanvas'
import { cropEdge, length, railEnd, railX, taper, width } from '../simulation/field.ts'
import { speedrunSeed, stream } from '../simulation/random.ts'
import { displaceWorldPosition } from './extensions.ts'
import { roadDistance, roadHalfWidth } from './farm-road.ts'
import { elevation, lane } from './layout.ts'
import { Batch, draw, type Site, shade } from './mesh.ts'
import { grassSwayWGSL } from './sway.generated.ts'
import { trackSampler } from './tracks.ts'

export const plotBoundary = `
uniform headland: f32;
fn plotSides(p: vec2f) -> vec2f {
  let inset = select(0.0, ${taper}.0 * (0.5 - p.y / ${length}.0), uniform.headland > 0.0);
  return vec2f(max(-p.x, p.x + inset) - ${width / 2}.0, abs(p.y) - ${length / 2}.0);
}
`

function grasses(app: AppBase, mat: StandardMaterial) {
  const source = document.createElement('canvas')
  source.width = 1536
  source.height = 256
  const g = source.getContext('2d')
  if (!g) throw new Error('Meadow atlas unavailable')
  const rng = stream(speedrunSeed, 'meadow blades')
  for (let i = 0; i < 4; i++) {
    g.save()
    g.translate(i * 384, 0)
    g.beginPath()
    g.rect(3, 0, 378, 256)
    g.clip()
    for (let j = 0; j < 68; j++) {
      const x = 34 + 316 * rng(),
        span = 2 + 5 * rng(),
        h = 62 + 191 * rng()
      const tilt = (rng() - 0.5) * 140 + (x - 192) * 0.38
      const dry = rng() < 0.13
      const fill = g.createLinearGradient(x, 256, x + tilt, 256 - h)
      fill.addColorStop(0, '#39411c')
      fill.addColorStop(0.52, dry ? '#a38c43' : rng() < 0.5 ? '#708331' : '#65772d')
      fill.addColorStop(1, dry ? '#e7d48e' : rng() < 0.5 ? '#b6b858' : '#8fa948')
      g.fillStyle = fill
      g.beginPath()
      g.moveTo(x - span, 256)
      g.quadraticCurveTo(x + tilt * 0.23 - span, 256 - h * 0.79, x + tilt, 256 - h)
      g.quadraticCurveTo(x + tilt * 0.25 + span * 0.49, 256 - h * 0.64, x + span, 256)
      g.fill()
    }
    g.restore()
  }
  const map = new Texture(app.graphicsDevice, {
    name: 'Meadow blades',
    width: source.width,
    height: source.height,
    mipmaps: true,
  })
  map.anisotropy = 4
  map.setSource(source)
  mat.cull = CULLFACE_NONE
  mat.twoSidedLighting = false
  mat.diffuseMap = mat.opacityMap = map
  mat.opacityMapChannel = 'a'
  mat.alphaTest = 0.37
  mat.alphaToCoverage = true
  mat.update()
  app.on('destroy', () => map.destroy())
}

export function grassWind(mat: StandardMaterial, pose: Float32Array, near = false) {
  displaceWorldPosition(
    mat,
    `uniform dawnTime: f32;
    uniform view_position: vec3f;
    uniform combinePose: vec4f;
    uniform grassReach: f32;
    uniform curvedFarm: f32;
${plotBoundary}
${trackSampler}
${grassSwayWGSL}`,
    `
      let p = modelMatrix[3].xz;
      let t = localPos.y;
      let dist = length(uniform.view_position.xz - p);
      let radius = uniform.grassReach *${near ? '0.57' : '1.0'};
      let sides = plotSides(p);
      let margin = select(smoothstep(-0.15, 0.24, max(sides.x, sides.y) - uniform.headland), 1.0, uniform.curvedFarm > 0.5);
      let fade = margin * (1.0 - smoothstep(radius * 0.64, radius, dist));
      let delta = p - uniform.combinePose.xy;
      let track = abs(dot(delta, uniform.combinePose.zw));
      let along = dot(delta, vec2f(uniform.combinePose.w, -uniform.combinePose.z));
      var press = (1.0 - smoothstep(0.33, 0.79, abs(track - 1.48))) * (1.0 - smoothstep(2.12, 3.8, abs(along + 1.86)));
      press = max(press, 0.84 * trackAt(posW.xz));
      let clumpHeight = 0.82 + 0.17 * sin(p.x * 1.38 + p.y * 0.32) + 0.19 * sin(p.y * 0.93 + p.x * 0.15);
      posW.y = modelMatrix[3].y + (posW.y - modelMatrix[3].y) * clumpHeight * fade * (1.0 - press * 0.91);
      posW += vec4f(grassSway(p, posW.xz, t, fade, uniform.dawnTime), 0.0);
`,
  )
  mat.setParameter('combinePose', pose)
}

function blades(app: AppBase) {
  const b = new Batch(),
    rng = stream(speedrunSeed, 'individual blades')
  for (let i = 0; i < 34; i++) {
    const a = 6.28 * rng(),
      x = (rng() - 0.5) * 0.636,
      z = (rng() - 0.5) * 0.636
    const h = 0.63 + 0.79 * rng(),
      w = 0.008 + 0.011 * rng()
    const dx = Math.sin(a) * w,
      dz = Math.cos(a) * w
    const lean = (rng() - 0.5) * 0.27
    const index = b.point([x - dx, 0, z - dz], 0x526321)
    b.point([x + dx, 0, z + dz], 0x738339)
    b.point(
      [x + Math.cos(a) * lean, h, z - Math.sin(a) * lean],
      shade(i % 6 === 0 ? 0xc7a953 : 0x91aa43, 0.81 + 0.32 * rng()),
    )
    b.indices.push(index, index + 1, index + 2)
  }
  return b.mesh(app, true)
}

export function meadow(app: AppBase, mat: StandardMaterial, sprigs: StandardMaterial, layer: number) {
  grasses(app, mat)
  const b = new Batch(),
    uv: number[] = []
  const random = stream(speedrunSeed, 'grass clumps')
  for (let i = 0; i < 4; i++) {
    const a = 2.4 * i,
      x = 0.148 * Math.cos(a),
      z = 0.148 * Math.sin(a)
    const r = 0.133 + 0.059 * random(),
      h = 0.57 + random() * 0.46
    const base = b.p.length / 3
    for (const t of [0, 1])
      for (const s of [-1, 1]) {
        const lateral = s * r
        const dx = lateral * Math.cos(a + 0.95) + t * x * 0.32
        const dz = lateral * Math.sin(a + 0.95) + t * z * 0.32
        b.point([x + dx, t * h, z + dz], t ? 0xffffe0 : 0xc2be98)
        uv.push((i + 0.5 + s * 0.488) * 0.25, 1 - t)
      }
    b.indices.push(base, base + 1, base + 2, base + 2, base + 1, base + 3)
  }
  const shape = b.mesh(app, true, uv),
    fine = blades(app)
  const tiles: { x: number; z: number; root: Entity; tuft: Entity }[] = []
  for (let x = -64; x < 64; x += 8)
    for (let z = -84; z < 84; z += 8) {
      const sites: Site[] = []
      for (let i = 0; i < 16; i++)
        for (let j = 0; j < 16; j++) {
          const u = x + (i + random()) * 0.5,
            v = z + (j + random()) * 0.5
          const side = u < 0 ? -1 : 1
          const edge = Math.max(side * (u - cropEdge(side, v)), Math.abs(v) - length / 2)
          if (edge < -0.115) continue
          const shoulder = Math.min(
            v < -40 ? Math.abs(u - lane(v)) - 2.86 : 10,
            roadDistance(u, v) - roadHalfWidth,
          )
          if (shoulder < 0 || (Math.abs(u + 35) < 3.1 && Math.abs(v + 71) < 3.4)) continue
          const tuft = 0.68 + random() * 0.59
          const boundary = Math.min(
            Math.abs(edge),
            Math.abs(u - railX(side, v)),
            Math.abs(Math.abs(v) - railEnd),
          )
          const verge = boundary < 0.85 || shoulder < 1.34
          const height = (0.119 + random() * 0.14) * (verge ? 1.54 : 1)
          sites.push([u, elevation(u, v) - 0.028, v, tuft, height, 6.28 * random()])
        }
      if (!sites.length) continue
      const root = draw(app, `Meadow ${x},${z}`, shape, mat, false, sites)
      if (root.render) root.render.layers = [layer]
      const tuft = draw(app, `Blades ${x},${z}`, fine, sprigs, false, sites)
      if (tuft.render) tuft.render.layers = [layer]
      tiles.push({ x: x + 4, z: z + 4, root, tuft })
    }
  const limit = app.graphicsDevice.scope.resolve('grassReach')
  return (x: number, z: number, reach: number) => {
    const range = reach + 5.7
    limit.setValue(reach)
    const detail = reach * 0.57 + 5.7
    for (const tile of tiles) {
      const d = (tile.x - x) ** 2 + (tile.z - z) ** 2
      tile.root.enabled = d < range * range
      tile.tuft.enabled = d < detail * detail
    }
  }
}
