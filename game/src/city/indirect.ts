import {
  ADDRESS_CLAMP_TO_EDGE,
  type Application,
  FILTER_LINEAR,
  PIXELFORMAT_RG8,
  PIXELFORMAT_RGBA8,
  Texture,
} from 'playcanvas'
import { grid } from './daylight.ts'

export function volumes(app: Application, street: ArrayBuffer, seats: ArrayBuffer) {
  function atlas(name: string, width: number, height: number, channels: 2 | 4, bytes: ArrayBuffer) {
    if (bytes.byteLength !== width * height * channels) throw new Error(`Invalid ${name} volume`)
    const texture = new Texture(app.graphicsDevice, {
      name,
      width,
      height,
      format: channels === 2 ? PIXELFORMAT_RG8 : PIXELFORMAT_RGBA8,
      minFilter: FILTER_LINEAR,
      magFilter: FILTER_LINEAR,
      mipmaps: false,
      addressU: ADDRESS_CLAMP_TO_EDGE,
      addressV: ADDRESS_CLAMP_TO_EDGE,
      levels: [new Uint8Array(bytes)],
    })
    app.on('destroy', () => texture.destroy())
    return texture
  }
  return {
    street: atlas('Luxembourg skylight', grid.side, grid.side * grid.layers, 4, street),
    seats: atlas('317 diffusers', 16, 108 * 16, 2, seats),
  }
}

export const indirect = `
uniform sampler2D streetLightMap;
vec4 streetLight(vec3 p){
  vec2 cell=clamp((p.xz-vec2(${grid.x}.,${grid.z}.))/${grid.step}.,vec2(0.),vec2(${grid.side - 1}.));
  float level=clamp((p.y-(${grid.y}.))/${grid.rise}.,0.,${grid.layers - 1}.);
  vec2 uv=(cell+.5)/${grid.side}.;
  uv.y=(uv.y+floor(level))/${grid.layers}.;
  return mix(texture2D(streetLightMap,uv),texture2D(streetLightMap,uv+vec2(0.,1./${grid.layers}.)),fract(level));
}
void addAmbient(vec3 n){
  vec4 light=streetLight(vPositionW+n*1.12);
  float sky=.5+.5*n.y;
  vec3 fill=mix(vec3(.171,.119,.092),vec3(.362,.461,.629),sky);
  float bounced=max(0.,light.g+1.65*dot(n.xz,light.ba-128./255.));
  dDiffuseLight+=fill*(.38+.62*light.r)+vec3(.028,.036,.048)
    +vec3(.254,.132,.052)*bounced*(.74-.19*n.y);
}
`

export const cabin = `
uniform sampler2D saloonMap;
uniform mat4 frontSpace;
uniform mat4 rearSpace;
void lightCabin(inout vec3 color,vec3 world,vec3 normal,vec3 pigment){
  vec3 p=(frontSpace*vec4(world,1.)).xyz;
  if(p.z>0.)p=(rearSpace*vec4(world,1.)).xyz;
  if(abs(p.x)>1.24 || p.z< -10.26 || p.z>7.23 || p.y<-.025 || p.y>2.42)return;
  vec3 cell=clamp((p+vec3(1.333333,0.,10.45))*6.-.5,vec3(0.),vec3(15.,15.,107.));
  vec2 uv=(cell.xz+.5)/vec2(16.,108.);
  uv.y=(uv.y+floor(cell.y))/16.;
  vec2 light=mix(texture2D(saloonMap,uv).rg,texture2D(saloonMap,uv+vec2(0.,1./16.)).rg,fract(cell.y));
  float inside=(1.-smoothstep(1.14,1.24,abs(p.x)))*smoothstep(-.025,0.,p.y)
    *(1.-smoothstep(2.35,2.42,p.y))*smoothstep(-10.26,-10.13,p.z)*(1.-smoothstep(7.10,7.23,p.z));
  float open=light.x;
  float ceiling=smoothstep(2.08,2.39,p.y);
  float across=exp(-abs(abs(p.x)-.91)*3.);
  vec3 warm=vec3(1.,.668,.367)*(light.y*(.51+.50*normal.y)+ceiling*(.079+.42*across));
  color=mix(color,color*(.32+.52*open)+warm*(pigment+.039)*(.35+open),inside);
}
`

export const shopLight = `
uniform vec3 shelter;
uniform vec2 shelterAxis;
float shelterShadow(vec3 world,vec3 normal){
  vec2 rel=world.xz-shelter.xz;
  if(dot(rel,rel)>23. || abs(world.y-shelter.y)>.24 || normal.y<.85)return 1.;
  float x=abs(dot(rel,vec2(-shelterAxis.y,shelterAxis.x)));
  float z=-dot(rel,shelterAxis);
  float post=length(vec2(min(abs(x-.92),abs(x-2.84)),z+.61));
  float seat=length(max(vec2(0.),vec2(x-2.03,abs(z-.05)-.19)));
  return 1.-.61*exp(-post*6.4)-.49*exp(-seat*3.1);
}
vec3 windowLight(vec3 world,vec3 normal){
  vec3 p=world-bakery;
  if(abs(p.z)>7. || abs(p.x)>6. || p.y>3.9 || p.y<-.3)return vec3(0.);
  float row=abs(p.z);
  float bay=min(abs(row-2.248),abs(row-4.354));
  vec3 delta=vec3(1.446-p.x,2.46-p.y,bay);
  float falloff=1./(.65+dot(delta,delta));
  float pool=1.-smoothstep(.42,1.58,bay/(1.+.39*abs(delta.y)));
  float inside=smoothstep(-.44,.24,p.x);
  float fade=(1.-smoothstep(5.52,6.99,row))*(1.-smoothstep(3.,3.9,p.y));
  float spill=exp(-.51*abs(p.x))*(1.-smoothstep(4.,6.,abs(p.x)));
  float light=mix(spill*max(0.,normal.x+normal.y*.74)*.62,falloff*(1.+max(0.,normal.y)),inside);
  return vec3(1.,.452,.121)*light*fade*(.41+1.23*pool);
}
`
