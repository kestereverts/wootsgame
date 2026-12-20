import {
  ADDRESS_CLAMP_TO_EDGE,
  type AppBase,
  BoundingBox,
  type CameraComponent,
  Color,
  CULLFACE_FRONT,
  CULLFACE_NONE,
  Entity,
  FILTER_LINEAR,
  FILTER_LINEAR_MIPMAP_LINEAR,
  FILTER_NEAREST,
  PIXELFORMAT_R8,
  type RenderComponent,
  SEMANTIC_POSITION,
  SHADERLANGUAGE_GLSL,
  SHADERLANGUAGE_WGSL,
  ShaderMaterial,
  StandardMaterial,
  Texture,
  Vec3,
} from 'playcanvas'
import { painted } from '../shaders/numerics.ts'
import { columns, cropEdge, density, headland, length, rows, width } from '../simulation/field.ts'
import { headerTime, taperedRules, type View } from '../simulation/harvest.ts'
import type { Maps } from './assets.ts'
import { cutterEdges } from './bevel.ts'
import { air, ambient, declarations } from './daylight.ts'
import { enabled, output } from './exposure.ts'
import { attenuateShadows, displaceWorldPosition } from './extensions.ts'
import { roadDistance, roadHalfWidth } from './farm-road.ts'
import { finishDetail } from './finish-detail.ts'
import { finishes } from './finishes.ts'
import { grassWind, plotBoundary } from './grass.ts'
import { altitude, azimuth } from './layout.ts'
import { motes } from './motes.ts'
import { dawnGLSL, morningGLSL, skyFunctions, vertexWGSL } from './sky.ts'
import { foliageSwayWGSL, vergeSwayWGSL } from './sway.generated.ts'
import { trackSampler } from './tracks.ts'
import { cerealDeclarations, cerealVertex, grainLight, grainSurface } from './wheat.ts'

export const profiles = {
  low: { pixels: 737_280, shadow: 1024, grass: 14, detail: 11 },
  medium: { pixels: 1_800_000, shadow: 2048, grass: 21, detail: 15 },
  high: { pixels: 2_700_000, shadow: 3072, grass: 29, detail: 17 },
}
export type Quality = keyof typeof profiles

const sunVector = new Float32Array([
  Math.sin(azimuth) * Math.cos(altitude),
  Math.sin(altitude),
  -Math.cos(azimuth) * Math.cos(altitude),
])

const cropMap = `
var cropMap: texture_2d<f32>;
fn harvested(p: vec2f) -> f32 {
  let uv = p / vec2f(${width}.0, ${length}.0) + 0.5;
  let cell = vec2i(uv * vec2f(${columns}.0, ${rows}.0));
  return textureLoad(cropMap, clamp(cell, vec2i(0), vec2i(${columns - 1}, ${rows - 1})), 0).r;
}
`

// Keep the visual boundary independent of the discrete cut cells. The extra
// metre around the plot lets the blend continue past the ends of the wheat.
const marginWidth = width + 2
const marginLength = length + 2
function fieldMargin(app: AppBase) {
  const scale = 8
  const w = marginWidth * scale,
    h = marginLength * scale
  const values = new Uint8Array(w * h)
  for (let j = 0; j < h; j++) {
    const z = (j + 0.5) / scale - marginLength / 2
    const end = Math.abs(z) - length / 2
    const left = cropEdge(-1, z),
      right = cropEdge(1, z)
    for (let i = 0; i < w; i++) {
      const x = (i + 0.5) / scale - marginWidth / 2
      const edge = Math.max(left - x, x - right, end)
      values[j * w + i] = Math.round(127.5 * (1 + Math.max(-1, Math.min(1, edge))))
    }
  }
  return distanceMap(app, 'Field margin', w, h, values)
}

function distanceMap(app: AppBase, name: string, w: number, h: number, values: Uint8Array) {
  return new Texture(app.graphicsDevice, {
    name,
    width: w,
    height: h,
    format: PIXELFORMAT_R8,
    levels: [values],
    addressU: ADDRESS_CLAMP_TO_EDGE,
    addressV: ADDRESS_CLAMP_TO_EDGE,
    minFilter: FILTER_LINEAR,
    magFilter: FILTER_LINEAR,
    mipmaps: false,
  })
}

// Paint the lane on the terrain itself so its shoulders follow the relief in both cameras.
const roadWidth = 80,
  roadLength = 180,
  roadWest = 32,
  roadNorth = 76,
  distanceLimit = 4
function roadMap(app: AppBase) {
  const scale = 5
  const w = roadWidth * scale,
    h = roadLength * scale
  const values = new Uint8Array(w * h)
  for (let j = 0; j < h; j++) {
    const z = (j + 0.5) / scale - roadNorth
    for (let i = 0; i < w; i++) {
      const x = (i + 0.5) / scale - roadWest
      values[j * w + i] = Math.round(255 * Math.min(1, roadDistance(x, z) / distanceLimit))
    }
  }
  return distanceMap(app, 'Farm road', w, h, values)
}

const fieldSurface = `${painted}
${plotBoundary}
${trackSampler}
uniform combinePose: vec4f;
uniform truckZ: f32;
uniform curvedFarm: f32;
var fieldMargin: texture_2d<f32>;
var fieldMarginSampler: sampler;
fn soilEdge(p: vec2f) -> f32 {
  if (uniform.curvedFarm > 0.5) {
    let uv = p / vec2f(${marginWidth}.0, ${marginLength}.0) + 0.5;
    return textureSampleLevel(fieldMargin, fieldMarginSampler, uv, 0.0).r * 2.0 - 1.0;
  }
  let sides = plotSides(p);
  return max(sides.x, sides.y) - uniform.headland;
}
fn grassWeight(p: vec2f, edge: f32) -> f32 {
  let lip = edge + 0.31 * (noiseAt(p * 5.26) - 0.5) + 0.22 * (noiseAt(p * 0.63) - 0.5);
  return smoothstep(-0.075, 0.23, lip);
}
var farmRoad: texture_2d<f32>;
var farmRoadSampler: sampler;
fn laneDistance(p: vec2f) -> f32 {
  let uv = (p + vec2f(${roadWest}.0, ${roadNorth}.0)) / vec2f(${roadWidth}.0, ${roadLength}.0);
  return textureSampleLevel(farmRoad, farmRoadSampler, uv, 0.0).r * ${distanceLimit}.0;
}
fn gravelWeight(p: vec2f, d: f32) -> f32 {
  let shoulder = d - ${roadHalfWidth} + 0.36 * (noiseAt(p * 1.13) - 0.5) + 0.21 * (noiseAt(p * 6.7) - 0.5);
  return uniform.curvedFarm * (1.0 - smoothstep(-0.26, 0.25, shoulder));
}
var pasture: texture_2d<f32>;
var pastureSampler: sampler;
var earth: texture_2d<f32>;
var earthSampler: sampler;
var thatch: texture_2d<f32>;
var thatchSampler: sampler;
fn contactPad(d: vec2f, size: vec2f, fade: f32) -> f32 {
  return smoothstep(0.0, fade, length(max(vec2f(0.0), abs(d) - size)));
}
fn getAlbedo() {
  let p = vPositionW.xz;
  let relative = p - uniform.combinePose.xy;
  let local = vec2f(dot(relative, uniform.combinePose.zw), dot(relative, vec2f(-uniform.combinePose.w, uniform.combinePose.z)));
  let shade = contactPad(local - vec2f(0.0, 1.62), vec2f(1.48, 3.55), 1.2);
  let underReel = contactPad(local - vec2f(0.0, -3.46), vec2f(4.76, 0.49), 0.78);
  let wheel = vec2f(abs(local.x) - 1.48, local.y);
  let tyres = min(contactPad(wheel, vec2f(0.38, 0.19), 0.4), contactPad(wheel - vec2f(0.0, 3.57), vec2f(0.37, 0.2), 0.4));
  let trailer = contactPad(p - vec2f(-26.0, uniform.truckZ - 1.6), vec2f(1.04, 5.75), 1.0);
  let second = vec2f(p.x * 0.8 - p.y * 0.6, p.y * 0.8 + p.x * 0.6);
  let turf = textureSampleBias(pasture, pastureSampler, p * 0.206, -0.46).rgb;
  let detail = textureSampleBias(pasture, pastureSampler, second * 0.073, -0.38).rgb;
  let patches = noiseAt(p * 0.174);
  let patches2 = noiseAt(p * 0.63);
  let blades = dot(turf, vec3f(0.35, 0.52, 0.13));
  let moss = smoothstep(0.46, 0.79, blades * 0.83 + patches * 0.28);
  var base = painted3(vVertexColor.rgb) * (0.53 + 0.47 * patches + 0.28 * patches2);
  base *= pow(max(vec3f(0.12), (turf * 0.68 + detail * 0.32) * 1.98), vec3f(2.27));
  base *= mix(vec3f(0.7, 1.025, 0.59), vec3f(0.93, 1.14, 0.77), moss);
  let sides = plotSides(p);
  let edge = soilEdge(p);
  let crosswise = sides.y > 0.0;
  let row = select(p.x, p.y, crosswise);
  let dx = dpdx(p);
  let dy = dpdy(p);
  let dxClods = dpdx(second) * (0.073 * exp2(-0.39));
  let dyClods = dpdy(second) * (0.073 * exp2(-0.39));
  if (edge < 0.6) {
    let soilScale = 0.189 * exp2(-0.54);
    let soil = textureSampleGrad(earth, earthSampler, p * 0.189, dx * soilScale, dy * soilScale).rgb;
    let clods = textureSampleGrad(earth, earthSampler, second * 0.073, dxClods, dyClods).rgb;
    let ridge = 0.5 + 0.5 * cos(row * 31.41593 + 0.47 * patches2);
    let furrow = mix(1.0, 0.79 + 0.26 * ridge, 1.0 - smoothstep(0.2, 0.48, (abs(dx.x) + abs(dy.x)) * 5.0));
    let bed = (0.58 + 0.49 * patches + 0.33 * patches2) * furrow;
    let dirt = pow(max(vec3f(0.0), soil * 0.76 + clods * 0.24), vec3f(2.17)) * vec3f(1.0, 0.756, 0.568) * bed;
    let strawScale = vec2f(0.34, 0.257);
    let straw = textureSampleGrad(thatch, thatchSampler, p * strawScale, dx * strawScale, dy * strawScale).rgb;
    let chaff = smoothstep(0.73, 0.88, straw.r * 0.83 + patches2 * 0.23) * 0.38;
    let mask = harvested(p);
    let stubble = mix(mask, 1.0, smoothstep(-0.26, -0.07, edge + uniform.headland));
    var cut = mix(dirt * 0.66, dirt + vec3f(0.29, 0.146, 0.039) * chaff, stubble);
    if (mask == 1.0 && edge < 0.0) {
      let pitch = ${density}.0;
      let band = lineCoverage(p.x * pitch - 0.5, 0.29, (abs(dx.x) + abs(dy.x)) * pitch);
      let distant = smoothstep(8.0, 20.0, distance(uniform.view_position, vPositionW));
      let scatter = 0.13 + 0.46 * straw.r + 0.24 * patches2;
      cut += vec3f(0.41, 0.218, 0.056) * scatter * (0.17 + distant * (0.16 + 0.49 * band));
    }
    let strip = max(sides.x, sides.y);
    let wheelLine = 1.0 - smoothstep(0.16, 0.38, abs(abs(strip - 5.0) - 1.5 + 0.14 * (patches - 0.5)));
    let looseStraw = vec3f(0.43, 0.233, 0.075) * (0.14 + 0.4 * chaff + 0.08 * patches2);
    let opened = (cut + looseStraw) * (1.0 - 0.23 * wheelLine);
    base = mix(select(cut, opened, strip > 0.0 && uniform.headland > 0.0), base, grassWeight(p, edge));
  }
  let bay = p - vec2f(-26.0, -54.0);
  let access = smoothstep(-14.0, -10.0, bay.y) * (1.0 - smoothstep(10.0, 15.0, bay.y));
  let rut = abs(abs(bay.x + 0.22 * (patches2 - 0.5)) - 1.02);
  let worn = access * (1.0 - smoothstep(0.24, 0.69, rut + 0.27 * (patches - 0.5)));
  let clay = textureSample(earth, earthSampler, p * 0.19).rgb;
  base = mix(base, clay * clay * vec3f(0.94, 0.661, 0.39), worn);
  let distanceToLane = laneDistance(p);
  let loose = gravelWeight(p, distanceToLane);
  let gritSample = textureSampleBias(earth, earthSampler, second * 0.73, -0.22).rgb;
  let stones = dot(gritSample, vec3f(0.35, 0.5, 0.15));
  let gravel = vec3f(0.52, 0.379, 0.228) * (0.32 + 0.91 * stones + 0.29 * clay.r + 0.16 * patches);
  let wornLine = abs(distanceToLane - 0.92 + 0.11 * (patches2 - 0.5));
  let tyresWorn = 1.0 - smoothstep(0.135, 0.44, wornLine);
  let edgeDirt = smoothstep(1.42, 2.24, distanceToLane);
  let gravelBed = gravel * (1.0 - 0.24 * tyresWorn - 0.32 * edgeDirt);
  base = mix(base, gravelBed, loose);
  let mark = trackAt(p);
  base *= mix(vec3f(1.0), vec3f(0.62, 0.49, 0.33), mark);
  let damp = (1.0 - smoothstep(0.0, 0.44, abs(edge))) * (0.33 + 0.61 * patches2);
  base *= 1.0 - 0.21 * damp;
  dAlbedo = base * (0.24 + 0.76 * shade) * (0.61 + 0.39 * underReel) * (0.054 + 0.946 * tyres) * (0.14 + 0.86 * trailer);
}
`
const grassNormal = `
var turfNormal: texture_2d<f32>;
var turfNormalSampler: sampler;
var soilNormal: texture_2d<f32>;
var soilNormalSampler: sampler;
fn getNormal() {
  let p = vPositionW.xz;
  let grass = grassWeight(p, soilEdge(p)) * (1.0 - gravelWeight(p, laneDistance(p)));
  let turfSlope = textureSampleBias(turfNormal, turfNormalSampler, p * 0.206, -0.4).rg - 0.5;
  let soilSlope = textureSampleBias(soilNormal, soilNormalSampler, p * 0.189, -0.5).rg - 0.5;
  let slope = mix(soilSlope * 1.13, turfSlope * 0.85, grass);
  let strength = 1.0 - smoothstep(12.0, 64.0, distance(uniform.view_position, vPositionW));
  dNormalW = normalize(dVertexNormalW + vec3f(slope.x, 0.0, slope.y) * strength);
}
`
export function lighting(
  app: AppBase,
  camera: Entity,
  map: Texture,
  maps: Maps,
  horizon: Texture,
  clouds: Texture,
  layer: number,
) {
  const sun = new Entity('Sunrise')
  sun.addComponent('light', {
    type: 'directional',
    intensity: 3.07,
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
    ...dawnGLSL,
    vertexWGSL,
    fragmentWGSL: `
    varying ray: vec3f;
${skyFunctions}
    ${output}
    @fragment
    fn fragmentMain(input: FragmentInput) -> FragmentOutput {
      var output: FragmentOutput;
      let d = normalize(ray);
      let r = length(d - uniform.sunVector);
      let cloud = heavens(normalize(vec3f(d.x, d.y + max(d.y - uniform.sunVector.y, 0.0) * 2.44, d.z)));
      var light = pow(cloud, vec3f(2.2)) * (1.02 + 1.85 * pow(cloud.r, 6.0));
      light += vec3f(1.0, 0.61, 0.24) * (0.38 * exp(-r * 6.0) + 0.9 * exp(-r * 23.0));
      light += vec3f(1.0, 0.52, 0.23) * 0.17 * exp(-abs(r - 0.094) * 180.0);
      light += vec3f(14.0, 11.0, 6.0) * (1.0 - smoothstep(0.017, 0.021, r));
      output.color = vec4f(displayLight(light), 1.0);
      return output;
    }`,
  })
  skyMat.cull = CULLFACE_FRONT
  skyMat.depthWrite = false
  skyMat.setParameter('dawnMap', map)
  skyMat.setParameter('sunVector', sunVector)
  skyMat.update()
  sky.addComponent('render', { type: 'sphere', material: skyMat, castShadows: false })
  sky.setLocalScale(400, 400, 400)
  app.root.addChild(sky)
  if (app.graphicsDevice.isWebGPU && enabled('air')) motes(app, sunVector, false, layer, output)
  const simMap = new Texture(app.graphicsDevice, {
    name: 'Harvested area',
    format: PIXELFORMAT_R8,
    addressU: ADDRESS_CLAMP_TO_EDGE,
    addressV: ADDRESS_CLAMP_TO_EDGE,
    width: columns,
    height: rows,
    mipmaps: true,
    minFilter: FILTER_LINEAR_MIPMAP_LINEAR,
    magFilter: FILTER_NEAREST,
  })
  const pose = new Float32Array(4)
  const time = app.graphicsDevice.scope.resolve('dawnTime')
  const cloudClock = app.graphicsDevice.scope.resolve('cloudClock')
  const dusty: StandardMaterial[] = []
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
  ground.getShaderChunks(SHADERLANGUAGE_WGSL).set('diffusePS', cropMap + fieldSurface)
  ground.getShaderChunks(SHADERLANGUAGE_WGSL).set('normalMapPS', grassNormal)
  const road = roadMap(app)
  ground.setParameter('farmRoad', road)
  const boundary = fieldMargin(app)
  ground.setParameter('fieldMargin', boundary)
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
    const chunks = mat.getShaderChunks(SHADERLANGUAGE_WGSL)
    if (mat === verge) {
      displaceWorldPosition(
        mat,
        `uniform dawnTime: f32;\n${vergeSwayWGSL}`,
        'posW += vec4f(vergeSway(posW.xyz, localPos.y, uniform.dawnTime), 0.0);',
      )
      continue
    }
    displaceWorldPosition(mat, cerealDeclarations(mat === grain), cerealVertex(mat === grain))
    chunks.set('litUserMainEndVS', 'output.vStem=stem;')
    chunks.set('diffusePS', grainSurface)
    chunks.set(
      'opacityPS',
      `
      fn getOpacity() {
        grainTexel = textureSample(ears, earsSampler, vStem.xy);
        dAlpha = grainTexel.a;
      }
`,
    )
    mat.setParameter('combinePose', pose)
    mat.setParameter('cropMap', simMap)
  }
  const curved = app.graphicsDevice.scope.resolve('curvedFarm')
  const margin = app.graphicsDevice.scope.resolve('headland')
  const truckZ = app.graphicsDevice.scope.resolve('truckZ')
  const cutting = app.graphicsDevice.scope.resolve('cutting')
  grassWind(meadow, pose)
  sprigs.cull = CULLFACE_NONE
  sprigs.twoSidedLighting = false
  grassWind(sprigs, pose, true)
  const cloudShadow = `let gap = opening(vPositionW);
    sunlight = shadow * mix(0.68 + 0.32 * gap, 0.22 + 0.78 * gap, smoothstep(70.0, 175.0, length(vPositionW.xz)));
    shadowAttenuation = sunlight;`
  const mist = app.graphicsDevice.scope.resolve('mist')
  mist.setValue(0)
  let shafts = false
  const render = app.scene.on('prerender:layer', (view: CameraComponent) =>
    mist.setValue(shafts && view === camera.camera ? 1 : 0),
  )
  const finishMap = finishDetail(app)
  const finishPart = finishes(app, map, simMap, horizon, finishMap)
  displaceWorldPosition(
    foliage,
    `uniform dawnTime: f32;\n${foliageSwayWGSL}`,
    'posW += vec4f(foliageSway(posW.xyz, localPos.y, uniform.dawnTime), 0.0);',
  )
  const touched = new Set<StandardMaterial>()
  function finish() {
    const combine = app.root.findByName('Combine')
    for (const render of app.root.findComponents('render') as RenderComponent[]) {
      for (const instance of render.meshInstances) {
        if (render.entity.name === 'Header' && instance.mesh) cutterEdges(instance.mesh)
        const mat = instance.material
        if (
          !(mat instanceof StandardMaterial) ||
          mat.name === 'Chaff' ||
          touched.has(mat) ||
          !mat.useLighting
        )
          continue
        touched.add(mat)
        const chunks = mat.getShaderChunks(SHADERLANGUAGE_WGSL)
        mat.shaderChunksVersion = '2.24'
        if (app.graphicsDevice.isWebGL2) {
          mat.getShaderChunks(SHADERLANGUAGE_GLSL).set('endPS', morningGLSL)
          mat.update()
          continue
        }
        chunks.set('litUserDeclarationPS', declarations)
        if (ambient) chunks.set('ambientPS', ambient)
        attenuateShadows(mat, cloudShadow)
        let response = finishPart(mat)
        if (response) {
          mat.setParameter('harvestDust', 0)
          if (combine && render.entity.isDescendantOf(combine)) dusty.push(mat)
        }
        if (mat === verge)
          response = `color += vec3f(0.39, 0.21, 0.045) * sunlight * pow(sunward, 6.0) * painted(vVertexColor.r);`
        if (mat === grain || mat === cards) {
          chunks.set(
            'litUserDeclarationPS',
            `${declarations}
varying vStem: vec4f;
var<private> grainTexel: vec4f;
var ears: texture_2d<f32>;
var earsSampler: sampler;`,
          )
          response = grainLight
        }
        if (mat === stone) {
          mat.setParameter('barnWood', maps.timber)
          chunks.set(
            'litUserDeclarationPS',
            `${declarations}
var barnWood: texture_2d<f32>;
var barnWoodSampler: sampler;`,
          )
          response = `
            let facade = vec2f(world.x + world.z, world.y);
            let barnDx = dpdx(facade * 0.47);
            let barnDy = dpdy(facade * 0.47);
            let nearWall = 1.0 - smoothstep(42.0, 163.0, distanceToEye);
            var wall = facade * vec2f(0.92, 2.38);
            wall.x += fract(floor(wall.y) * 0.5);
            let wallSpan = (abs(barnDx) + abs(barnDy)) * vec2f(0.92 / 0.47, 2.38 / 0.47);
            color *= 0.84 + 0.24 * noiseAt(facade * 2.1);
            color *= 1.0 - 0.19 * gridCoverage(wall, vec2f(0.045), wallSpan) * nearWall;
            color *= 0.68 + 0.32 * smoothstep(0.0, 1.4, world.y);
            let paint = painted3(vVertexColor.rgb);
            if (abs(normal.y) > 0.36 && abs(normal.y) < 0.96) {
              var roof = vec2f(world.z * 2.85, world.y * 5.4);
              roof.x += floor(roof.y) * 0.5;
              let seam = abs(fract(roof) - 0.5);
              let mortar = smoothstep(0.4, 0.495, max(seam.x, seam.y));
              let tile = speckle(floor(roof));
              color *= mix(0.85, 0.76 + tile * 0.36 - 0.26 * mortar, nearWall);
            } else if (paint.b>paint.r * 1.57 && paint.g < 0.11) {
${
  enabled('reflections')
    ? `let windowSky = heavens(reflect(rayToPoint, normal));
              color += windowSky * windowSky * vec3f(0.21, 0.17, 0.13) * (0.53 + 0.33 * noiseAt(facade));`
    : ''
}
            } else if (paint.r>paint.g * 1.43 && paint.g < 0.28) {
              color *= 0.27 + 1.6 * textureSampleGrad(barnWood, barnWoodSampler, facade * 0.47, barnDx, barnDy).rgb;
              color *= 1.0 - 0.39 * smoothstep(0.417, 0.495, abs(fract(facade.x * 3.1) - 0.5)) * nearWall;
            } else {
              color *= 0.82 + 0.18 * noiseAt(facade * 1.7) + 0.09 * noiseAt(facade * 11.0);
            }`
        }
        if (mat === meadow || mat === sprigs)
          response = `
            let cluster = noiseAt(world.xz * 0.87);
            var light = smoothstep(0.08, 0.98, cluster);
            let leaf = 0.76 + 0.44 * light;
            color *= leaf * vec3f(0.91, 0.97, 0.86);
            color += vec3f(0.024, 0.033, 0.005) * cluster;
            color += litArgs_albedo * vec3f(0.47, 0.34, 0.11) * pow(sunward, 3.0) * sunlight;`
        if (mat === foliage)
          response = `
           let leavesUV = world.xz + world.y * vec2f(0.8, -0.4);
           let shade = noiseAt(leavesUV * 3.1) * 0.52 + noiseAt(leavesUV * 8.0) * 0.31 + noiseAt(leavesUV * 16.0) * 0.17;
           let halo = pow(1.0 - abs(dot(normal, rayToPoint)), 2.0);
           color *= vec3f(0.57, 0.74, 0.62) * (0.28 + shade * 1.52);
           color += vec3f(0.33, 0.282, 0.076) * (0.036 + 0.64 * halo) * shade * sunward * sunlight;
           color += vec3f(0.105, 0.18, 0.043) * smoothstep(0.59, 0.91, shade) * (0.13 + 0.61 * sunlight);`
        if (mat === timber || mat === bark)
          response = `
          color += litArgs_albedo * vec3f(0.31, 0.28, 0.22);
          color *= 0.85 + 0.22 * smoothstep(-0.06, 0.43, world.y);`
        if (mat === bales) {
          mat.setParameter('driedHay', maps.straw)
          chunks.set('litUserDeclarationVS', 'varying vBale: vec3f;')
          chunks.set('litUserMainEndVS', 'output.vBale=vertex_position.xyz;')
          chunks.set(
            'litUserDeclarationPS',
            `${declarations}
varying vBale: vec3f;
var driedHay: texture_2d<f32>;
var driedHaySampler: sampler;`,
          )
          response = `
            let r = length(vBale.yz);
            let side = vec2f(vBale.x * 0.83, atan2(vBale.y, vBale.z) * 0.31831);
            let face = abs(vBale.x) > 0.82;
            let hay = textureSample(driedHay, driedHaySampler, select(side, vBale.yz, face)).rgb;
            let twist = sin(104.0 * r + 2.0 * atan2(vBale.z, vBale.y) + hay.r * 3.0);
            color *= hay * (1.39 + (select(0.0, 0.23 * twist, face)));
            color += vec3f(0.22, 0.123, 0.039) * hay;
            color *= 0.53 + 0.47 * smoothstep(-0.9, -0.35, vBale.y);`
        }
        chunks.set(
          'endPS',
          `
          var color = combineColor(litArgs_albedo, litArgs_sheen_specularity, litArgs_clearcoat_specularity) + litArgs_emission;
          let world = vPositionW;
          let normal = litArgs_worldNormal;
          let rayToPoint = normalize(world - uniform.view_position);
          let distanceToEye = length(world - uniform.view_position);
          let sunward = max(0.0, dot(rayToPoint, uniform.sunVector));
${response}
          ${air}
          output.color = vec4f(gammaCorrectOutput(toneMap(color)), output.color.a);`,
        )
        mat.setParameter('dawnMap', map)
        mat.setParameter('cloudLight', clouds)
        mat.setParameter('sunVector', sunVector)
        mat.update()
      }
    }
  }
  let version = 0,
    last = -1
  let mask: View['mask'] | undefined
  function update(run: View, elapsed: number, q: Quality, weatherTime: number) {
    if (run.cutCells !== last || mask !== run.mask || version !== run.version) {
      version = run.version
      mask = run.mask
      const pixels = simMap.lock() as Uint8Array
      pixels.set(run.mask)
      simMap.unlock()
      last = run.cutCells
    }
    shafts = q === 'high'
    curved.setValue(run.curved ? 1 : 0)
    margin.setValue(run.version === taperedRules ? headland : 0)
    truckZ.setValue(run.truckZ)
    cutting.setValue(run.header / headerTime)
    pose[0] = run.x
    pose[1] = run.z
    pose[2] = Math.cos(run.heading)
    pose[3] = Math.sin(run.heading)
    time.setValue(elapsed)
    cloudClock.setValue(weatherTime)
    for (const mat of dusty) mat.setParameter('harvestDust', Math.sqrt(run.cutCells / run.area))
    sky.setPosition(camera.getPosition())
  }
  app.on('destroy', () => {
    render.off()
    simMap.destroy()
    boundary.destroy()
    road.destroy()
    skyMat.destroy()
    for (const mat of touched) mat.destroy()
  })
  return {
    sunVector,
    turf: maps.grass,
    finishMap,
    ground,
    cropMap: simMap,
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
