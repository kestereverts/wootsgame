import { type Application, type CameraFrame, CameraFrameEffect, COMPOSESLOT_SCENE } from 'playcanvas'
import type { RideView } from '../simulation/bangkok.ts'
import { shelter } from '../simulation/water.ts'

const glsl = `
uniform vec4 visorWater;
vec3 beadSeed(vec2 cell){
  vec3 p=fract(cell.xyx*vec3(.11369,.13787,.12813));
  p+=dot(p,p.yzx+19.19);
  return fract((p.xxy+p.yxx)*p.zyx);
}
vec4 wetLens(vec2 p,float clock,float speed){
  vec2 id=floor(p);
  vec3 seed=beadSeed(id);
  float t=clock*(.69+.36*seed.z)+seed.x;
  vec3 rand=beadSeed(id+floor(t)*5.84);
  float age=fract(t);
  float slip=smoothstep(.22,.96,age);
  vec2 trail=vec2(sign(p.x)*speed*.377+visorWater.z*.183,mix(-.42,.29,speed))-vec2(0.,.034);
  vec2 q=fract(p)-.5-(rand.xy-.5)*.394-trail*(slip-.34);
  float radius=(.038+.094*rand.z*rand.z);
  vec2 normal=q/radius;
  normal.x*=.76+.56*seed.y;
  normal.y*=1.-.24*rand.x;
  normal+=vec2(.09,.127)*sin(normal.yx*3.1+3.*seed.z);
  normal-=trail*dot(trail,normal)*smoothstep(.21,.89,age)*1.23;
  float r=length(normal);
  float life=smoothstep(0.,.054,age)*(1.-smoothstep(.56,.98,age));
  float mask=(1.-smoothstep(.47,1.26,r))*life*step(.553,seed.y);
  float shine=pow(max(0.,dot(normal,vec2(.383,.74))),2.)*smoothstep(.13,.74,r);
  return vec4(mask*normal,mask,shine*mask);
}
vec4 applyVisor(vec4 scene,vec2 uv){
  if(visorWater.w<.001)return scene;
  float aspect=sceneTextureSize.x/sceneTextureSize.y;
  vec2 p=(uv-.5)*vec2(aspect,1.);
  float periphery=smoothstep(.138,.52,length(p*vec2(.781,1.23)));
  if(periphery<.01)return scene;
  float speed=visorWater.y;
  vec4 drop=wetLens(p*12.7+vec2(.0,.319),visorWater.x,speed);
  drop+=wetLens(p*34.8+vec2(.121,.216),visorWater.x*.67+13.,speed)*.65;
  float strength=periphery*visorWater.w;
  vec2 shift=drop.xy*vec2(.024/aspect,.027);
  float crown=min(1.,drop.z);
  if(crown>.006){
    vec2 sampleUv=uv+shift;
    vec3 refracted=texture2D(sceneTexture,sampleUv).rgb*.51;
    refracted+=texture2D(sceneTexture,sampleUv+sceneTextureSize.zw*2.).rgb*.29;
    refracted+=texture2D(sceneTexture,sampleUv-sceneTextureSize.zw*2.).rgb*.2;
    vec3 glint=min(refracted+vec3(.11,.154,.212),vec3(1.74))*drop.w;
    scene.rgb=mix(scene.rgb,refracted*.91,crown*strength*.78)+glint*.68*strength;
  }
  float shade=dot(p,p)*.117;
  scene.rgb*=max(.779,1.-shade);
  return scene;
}`

export function visor(app: Application, frame: CameraFrame | null) {
  const water = new Float32Array(4)
  if (frame) {
    const mask = new CameraFrameEffect(app.graphicsDevice, 'visor', { slot: COMPOSESLOT_SCENE, glsl })
    mask.enabled = false
    mask.setUniform('visorWater', water)
    frame.addEffect(mask)
    app.on('destroy', () => mask.destroy())
  }
  return (run: RideView, inside: boolean, seconds: number) => {
    water[0] = seconds * 0.691 + run.s * 0.032
    water[1] = Math.min(1, run.bike.speed / 37)
    water[2] = run.bike.lean
    water[3] = inside ? 1 - 0.91 * shelter(run.s) : 0
  }
}
