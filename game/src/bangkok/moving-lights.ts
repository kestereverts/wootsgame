import type { ShaderMaterial } from 'playcanvas'
import type { RideView } from '../simulation/bangkok.ts'

const limit = 12

export function movingLights() {
  const ranks = new Float32Array(limit + 1)
  const sources = new Float32Array(limit * 4)
  const shapes = new Float32Array(limit * 4)
  function bind(mat: ShaderMaterial) {
    mat.setParameter('fleetPosition[0]', sources)
    mat.setParameter('fleetShape[0]', shapes)
  }
  function update(run: RideView) {
    ranks.fill(47)
    for (const v of run.traffic) {
      const along = v.s - run.s - 6
      if (Math.abs(along) > 47) continue
      const d = Math.abs(along) + 0.63 * Math.abs(run.x - v.x)
      if (d >= (ranks[limit] ?? 47)) continue
      let i = limit
      while (i > 0 && d < (ranks[i - 1] ?? 0)) {
        ranks[i] = ranks[i - 1] ?? 0
        i--
      }
      ranks[i] = d
      if (i === limit) continue
      const offset = 4 * i
      sources.copyWithin(offset + 4, offset)
      shapes.copyWithin(offset + 4, offset)
      const small = v.shape === 'scooter'
      sources[offset] = v.x
      sources[offset + 1] = -v.s
      sources[offset + 2] = v.h * v.direction
      sources[offset + 3] = v.direction
      shapes[offset] = v.half
      shapes[offset + 1] = small ? 0 : v.width * 0.71
      shapes[offset + 2] = v.brake ? 1 : 0.24
    }
    const cut = ranks[limit] ?? 47
    for (let i = 0; i < limit; i++) shapes[4 * i + 3] = Math.min(1, (cut - (ranks[i] ?? 47)) * 0.18)
  }
  return { bind, update }
}

export const vehicleLights = `
uniform vec4 fleetPosition[${limit}];
uniform vec4 fleetShape[${limit}];
const vec3 ledWhite=vec3(.69,.85,1.);
const vec3 brakeRed=vec3(1.,.017,.006);
vec3 movingLight(vec3 p,vec3 n,vec3 viewDir,float rough,out float contactShade,out vec3 glitter){
  glitter=vec3(0.);
  contactShade=1.;
  vec3 radiance=vec3(0.);
  for(int i=0;i<${limit};i++){
    vec4 a=fleetPosition[i];
    vec4 b=fleetShape[i];
    vec2 delta=p.xz-a.xy;
    if(abs(delta.y)>22. || b.w<.001)continue;
    vec2 f=vec2(a.z,-a.w);
    float s=dot(delta,f);
    float lateral=dot(delta,vec2(-f.y,f.x));
    float reach=abs(s)-b.x;
    float across=abs(lateral)-b.y;
    float power=b.w*(b.y>.1?1.:.58);
    if(p.y<.01&&abs(s)<b.x+1.81){
      bool car=b.y>.1;
      float axle=abs(abs(s)-b.x*.623);
      float shadowX=max(0.,abs(lateral)-(car?.625:.069));
      float shadowS=max(0.,abs(s)-b.x*.81);
      float body=exp(-shadowX*shadowX*(car?4.8:11.)-shadowS*shadowS*3.1);
      float tyres=exp(-across*across*(car?26.:83.)-axle*axle*13.);
      contactShade*=(1.-b.w*body*(car?.81:.59))*(1.-b.w*tyres*.93);
    }
    if(reach>-.32){
      vec2 relative=vec2(across,reach);
      float height=(b.y>.1?.69:.91)-p.y;
      vec3 L=normalize(vec3(-relative.x*sign(lateral)*a.w,height,relative.y*a.w*sign(s)));
      float NdotL=max(0.,dot(n,L));
      float range=1./(1.+.18*dot(relative,relative)+.41*height*height);
      float fade=1.-smoothstep(14.,21.,reach);
      if(fade>.0&&NdotL>.0&&abs(across)<3.4){
        vec3 hue=s>0.?ledWhite:brakeRed*(.314+.83*b.z);
        vec3 direct=highlight(n,viewDir,L,vec3(.029),clamp(rough,.187,.417),.18*sqrt(range));
        float cone=1.-smoothstep(1.48,3.4,abs(across));
        glitter+=hue*min(vec3(2.),direct*(s>0.?4.69:2.61)*cone*range*fade*power);
      }
      if(s>0.){
        float aperture=1.-smoothstep(.48,1.,abs(across)/(.68+.46*reach));
        float cutoff=smoothstep(-.69,.13,height+.06*reach);
        radiance+=ledWhite*(fade*power*range*(.23+1.42*NdotL))*(.123+3.1*aperture*cutoff);
      }else{
        radiance+=brakeRed*(power*range*b.z*(.18+NdotL)*1.47)*(1.-smoothstep(1.,6.,reach));
      }
    }
  }
  return radiance;
}
`
