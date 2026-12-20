import { type AppBase, type Mesh, SHADERLANGUAGE_GLSL, type StandardMaterial } from 'playcanvas'
import { fenceX, fenceZ, length, width } from '../simulation/field.ts'
import { speedrunSeed, stream } from '../simulation/random.ts'
import { fieldHeight } from '../simulation/relief.ts'
import { roadHalfWidth } from './farm-road.ts'
import type { Surfaces } from './light.ts'
import { draw, type Site } from './mesh.ts'

const plot = `
uniform highp sampler2D cropMap;
float cellAt(vec2 p) {
  vec2 uv = p / vec2(${width}., ${length}.) + 0.5;
  if (any(lessThan(uv,vec2(0.))) || any(greaterThanEqual(uv,vec2(1.)))) return 0.75;
  return texelFetch(cropMap,ivec2(uv * vec2(textureSize(cropMap,0))),0).r;
}`

function soil(ground: StandardMaterial) {
  ground.getShaderChunks(SHADERLANGUAGE_GLSL).set(
    'diffusePS',
    plot +
      `
    uniform sampler2D pasture;
    uniform sampler2D thatch;
    uniform sampler2D tracks;
    uniform sampler2D farmRoad;
    uniform float curvedFarm;
    vec3 painted3(vec3 color) { return clamp(color,0.,1.); }
    void getAlbedo() {
      vec2 p = vPositionW.xz;
      float crop = cellAt(p);
      vec3 grass = painted3(vVertexColor.rgb) * (0.53 + 1.65 * texture2D(pasture, p * 0.21).rgb);
      float straw = texture2D(thatch, p * 0.32).g;
      vec3 cut = vec3(0.61,0.34,0.113) * (0.47 + straw);
      vec3 base = crop < 0.5 ? vec3(0.27,0.116,0.021) : (crop > 0.9 ? cut : grass);
      float lane = texture2D(farmRoad, (p + vec2(32.,76.)) / vec2(80.,180.)).r * 4.;
      float tyre = texture2D(tracks, p / vec2(${2 * fenceX}.,${2 * fenceZ}.) + 0.5).r;
      dAlbedo = mix(base,vec3(0.46,0.32,0.16), curvedFarm * (1.-smoothstep(${roadHalfWidth - 0.25},${roadHalfWidth + 0.25},lane))) * (1.-0.45*tyre);
    }`,
  )
}

// One static set of crossed sheaves serves the chase, cab and mirror cameras.
// Read the simulation texture on the vertex, so cutting and seeking need no instance rebuild.
export function fieldCards(app: AppBase, surfaces: Surfaces, mesh: Mesh, layer: number, rear: number) {
  soil(surfaces.ground)
  const cards = surfaces.cards
  cards.diffuseVertexColor = false
  cards.diffuseMap = cards.opacityMap
  cards.diffuse.set(1, 0.93, 0.81)
  cards.alphaToCoverage = false
  const chunks = cards.getShaderChunks(SHADERLANGUAGE_GLSL)
  chunks.set('litUserDeclarationVS', `${plot}\nuniform float dawnTime;`)
  chunks.set(
    'litUserMainEndVS',
    `
    vec2 root = dModelMatrix[3].xz;
    float seed = fract(dot(root,vec2(13.71,3.83)));
    vUv0.x = (vUv0.x + floor(seed*8.)) * 0.125;
    vPositionW.x += 0.075 * vertex_position.y * sin(dot(root,vec2(0.73,0.41))-2.3*dawnTime);
    gl_Position = cellAt(root) < 0.5 ? matrix_viewProjection * vec4(vPositionW,1.) : vec4(2.,2.,2.,1.);`,
  )
  cards.update()
  const random = stream(speedrunSeed, 'mid distance')
  const sites: Site[] = []
  for (let x = 0; x < width * 2.5; x++) {
    for (let z = 0; z < length * 2.5; z++) {
      const u = (x + 0.35 + random() * 0.3) * 0.4 - width / 2
      const v = (z + 0.35 + random() * 0.3) * 0.4 - length / 2
      sites.push([
        u,
        fieldHeight(u, v) - 0.055,
        v,
        0.87 + random() * 0.25,
        0.98 + random() * 0.16,
        Math.PI * random(),
      ])
    }
  }
  const wheat = draw(app, 'Standing wheat', mesh, cards, false, sites)
  if (wheat.render) wheat.render.layers = [layer, rear]
}
