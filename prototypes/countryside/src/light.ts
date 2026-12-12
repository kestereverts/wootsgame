import {
  ADDRESS_REPEAT,
  type Application,
  type Entity as Camera,
  Color,
  CULLFACE_FRONT,
  CULLFACE_NONE,
  Entity,
  FOG_EXP2,
  PIXELFORMAT_RGBA8,
  SEMANTIC_POSITION,
  SHADERLANGUAGE_GLSL,
  ShaderChunks,
  ShaderMaterial,
  StandardMaterial,
  Texture,
} from 'playcanvas'
import { random } from './land.ts'

// Tiled value noise shared by the sky and terrain. Mipmaps filter out distant detail.
function noiseMap(app: Application) {
  const size = 512,
    randomValue = random(22160)
  const texture = new Texture(app.graphicsDevice, {
    name: 'Valley noise',
    width: size,
    height: size,
    format: PIXELFORMAT_RGBA8,
    addressU: ADDRESS_REPEAT,
    addressV: ADDRESS_REPEAT,
    mipmaps: true,
  })
  const pixels = texture.lock() as Uint8Array
  const grid = Float32Array.from({ length: size * size }, () => randomValue())
  for (let i = 0; i < grid.length; i++) {
    const x = i % size,
      y = Math.floor(i / size)
    let sum = 0
    for (let j = 0; j < 6; j++) {
      const n = 8 << j
      const u = (x * n) / size,
        v = (y * n) / size
      const a = Math.floor(u),
        b = Math.floor(v)
      const f = (t: number) => t * t * (3 - 2 * t)
      const dx = f(u - a),
        dy = f(v - b)
      const row = (k: number) =>
        (grid[(k % n) * n + a] ?? 0) * (1 - dx) + (grid[(k % n) * n + ((a + 1) % n)] ?? 0) * dx
      sum += (row(b) * (1 - dy) + row(b + 1) * dy - 0.5) * 0.55 ** j
    }
    pixels.set([Math.min(255, Math.max(0, 128 + sum * 147)), randomValue() * 255, 0, 255], 4 * i)
  }
  texture.unlock()
  return texture
}

export function lighting(app: Application, camera: Camera) {
  const map = noiseMap(app)
  const sun = new Entity('Evening sun')
  sun.addComponent('light', {
    type: 'directional',
    intensity: 1.75,
    color: new Color(1, 0.875, 0.71),
    castShadows: true,
    shadowDistance: 100,
    shadowResolution: 2048,
    numCascades: 3,
    cascadeDistribution: 0.62,
    normalOffsetBias: 0.035,
    shadowBias: 0.22,
  })
  sun.setEulerAngles(-57, 27, 0)
  app.root.addChild(sun)
  app.scene.ambientLight = new Color(0.64, 0.71, 0.83)
  app.scene.fog.type = FOG_EXP2
  app.scene.fog.color = new Color(0.78, 0.83, 0.83)
  app.scene.fog.density = 0.0034

  const sky = new Entity('Drifting clouds')
  const skyMat = new ShaderMaterial({
    uniqueName: 'GutlandSky',
    attributes: { aPosition: SEMANTIC_POSITION },
    vertexGLSL: `
 attribute vec3 aPosition;
 uniform mat4 matrix_model;
 uniform mat4 matrix_viewProjection;
 varying vec3 ray;
 void main(void) {
   ray=aPosition;
   vec4 p=matrix_viewProjection*matrix_model*vec4(aPosition,1.);
   gl_Position=p.xyww;
 }`,
    fragmentGLSL: `
 varying vec3 ray;
 uniform sampler2D clouds;
 uniform float seconds;
 void main(void) {
   vec3 d=normalize(ray);
   vec3 sun=normalize(vec3(-.405,.248,-.92));
   float s=max(0.,dot(d,sun));
   float h=max(.0,d.y);
   vec3 haze=mix(vec3(.81,.855,.86),vec3(1.,.876,.663),pow(s,5.));
   vec3 color=mix(haze,vec3(.195,.49,.78),1.-exp(-h*4.2));
   vec2 p=d.xz/(h+.022)*.045+vec2(.13+seconds*.00056,.43);
   float mass=texture2D(clouds,p).r*.70+texture2D(clouds,p*3.1).r*.21+texture2D(clouds,p*9.).r*.09;
   float coverage=smoothstep(.47,.67,mass)*smoothstep(.025,.20,h);
   float shade=texture2D(clouds,p+vec2(.001,.008)).r;
   color=mix(color,mix(vec3(1.,.975,.925),vec3(.715,.765,.82),smoothstep(.55,.95,shade)),coverage*.94);
   color+=vec3(1.,.64,.27)*(.26*pow(s,18.)+.31*pow(s,210.)+.55*pow(s,1200.));
   color=mix(color,vec3(1.,1.,.93),smoothstep(.99976,.99988,s));
   gl_FragColor=vec4(color,1.);
 }`,
  })
  skyMat.cull = CULLFACE_FRONT
  skyMat.depthWrite = false
  skyMat.setParameter('clouds', map)
  skyMat.update()
  sky.addComponent('render', { type: 'sphere', material: skyMat, castShadows: false })
  sky.setLocalScale(800, 800, 800)
  app.root.addChild(sky)

  const base = ShaderChunks.get(app.graphicsDevice, SHADERLANGUAGE_GLSL)
  function surface(mode: 'solid' | 'ground' | 'grain' | 'cards' | 'foliage' | 'verge') {
    const material = new StandardMaterial()
    const grass = mode === 'grain' || mode === 'cards' || mode === 'verge'
    material.name = mode
    material.diffuse.set(1, 1, 1)
    material.diffuseVertexColor = true
    material.vertexColorGamma = true
    material.shaderChunksVersion = '2.24'
    if (grass || mode === 'foliage') material.cull = CULLFACE_NONE
    if (grass) material.twoSidedLighting = false
    const chunks = material.getShaderChunks(SHADERLANGUAGE_GLSL)
    if (grass || mode === 'foliage') {
      const transform = base.get('transformVS')
      if (!transform?.includes('return posW;')) throw new Error('Unsupported PlayCanvas vertex transform')
      chunks.set(
        'transformVS',
        `uniform float windTime;\nuniform vec3 fieldEye;\nuniform float reach;\nuniform float startCards;\n` +
          transform.replace(
            'return posW;',
            `
       float breeze=sin(dot(posW.xz,vec2(.51,.32))-windTime*2.35)+.49*sin(dot(posW.xz,vec2(1.47,-.67))-windTime*3.75);
       float flex=${grass ? 'pow(max(0.,localPos.y),2.)*.105' : 'max(0.,localPos.y-2.)*.008'};
       posW.xz+=vec2(.84,.34)*flex*(.48+breeze);
       ${
         grass && mode !== 'verge'
           ? `
       // A 10 m patch extends 7.1 m along its diagonal from the centre.
       // Complete the handover before a whole patch can be culled.
       float dist=length(fieldEye-posW.xyz);
       float boundary=max(8.,startCards-7.5);
       ${
         mode === 'cards'
           ? `
        float show=smoothstep(boundary*.36,boundary*.80,dist);
        show*=1.-smoothstep(reach-32.,reach-8.,dist);
        posW.y-=localPos.y*1.25*(1.-show);
       `
           : `
        posW.y-=localPos.y*1.25*smoothstep(boundary*.70,boundary,dist);
       `
       }
       `
           : ''
       }
       return posW;`,
          ),
      )
    }
    const detail = grass
      ? `
     float wave=sin(p.x*.51+p.y*.32-windTime*2.35)+.49*sin(p.x*1.47-p.y*.67-windTime*3.75);
     dAlbedo*=.92+.19*wave+.34*(texture2D(terrainNoise,p*.025).r-.5);
   `
      : mode === 'ground'
        ? `
     float patches=texture2D(terrainNoise,p*.0075).r;
     float ripples=texture2D(terrainNoise,p*.085).r;
     float grit=texture2D(terrainNoise,p*.039).g;
     dAlbedo*=(.58+.58*patches+.28*ripples)*(.81+.38*grit);
     dAlbedo.g*=.89+.22*ripples;
   `
        : mode === 'foliage'
          ? `
     float leaves=texture2D(terrainNoise,p*.25+vPositionW.y*.15).r;
     dAlbedo*=.56+.86*leaves;
   `
          : ''
    if (detail) {
      chunks.set(
        'diffusePS',
        `
      uniform sampler2D terrainNoise;
      uniform float windTime;
      void getAlbedo(){
        vec2 p=vPositionW.xz;
        dAlbedo=vVertexColor.rgb;
        ${detail}
      }`,
      )
      material.setParameter('terrainNoise', map)
    }
    material.update()
    return material
  }
  const ground = surface('ground'),
    solid = surface('solid'),
    grain = surface('grain'),
    cards = surface('cards'),
    verge = surface('verge'),
    foliage = surface('foliage')
  const eye = app.graphicsDevice.scope.resolve('fieldEye')
  const location = new Float32Array(3)
  const timer = app.graphicsDevice.scope.resolve('windTime')
  function update(time: number, wind: number) {
    const p = camera.getPosition()
    location[0] = p.x
    location[1] = p.y
    location[2] = p.z
    eye.setValue(location)
    sky.setPosition(p)
    skyMat.setParameter('seconds', time)
    timer.setValue(wind)
  }
  return { ground, solid, grain, cards, verge, foliage, sun, update }
}
export type Surfaces = ReturnType<typeof lighting>
