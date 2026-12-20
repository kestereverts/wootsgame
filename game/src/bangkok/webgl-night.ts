import {
  block,
  bridgeEnd,
  bridgeStart,
  finishLine,
  halfMedian,
  junctionHalf,
  kerb,
  laneWidth,
} from '../simulation/avenue.ts'
import { drainageSize, expressway } from '../simulation/water.ts'
import { flexBit } from './crossing.ts'
import * as finish from './finishes.ts'

// Subtract the eye before rotation to preserve the separation between surfaces
// at the far end of the 7.2 km course, including on the instrument panel.
const projection = `
uniform vec3 view_position;
uniform mat3 matrix_view3;
uniform mat4 matrix_projection;
vec3 relativePoint(mat4 model, vec3 point) {
  return (model[3].xyz - view_position) + mat3(model) * point;
}
vec4 projectRelative(vec3 offset) {
  return matrix_projection * vec4(matrix_view3 * offset,1.);
}`

const surface = `
varying vec3 offset;
varying vec3 normal;
varying vec4 paint;
`
const vertex =
  projection +
  surface +
  `
attribute vec3 aPosition;
attribute vec3 aNormal;
attribute vec4 aColor;
`

const night = `
uniform vec3 view_position;
uniform vec4 ridePose;
uniform vec4 weather;
vec3 haze(vec3 c, float d) {
  return mix(c,vec3(0.13,0.19,0.29),smoothstep(27.,310.,d));
}
float beam(vec3 p) {
  vec2 v = p.xz - ridePose.xy;
  vec2 dir = vec2(sin(ridePose.z),-cos(ridePose.z));
  float reach = dot(v,dir);
  float side = abs(dot(v,vec2(dir.y,-dir.x)));
  return smoothstep(1.,4.,reach)*(1.-smoothstep(8.,30.,reach))*
    (1.-smoothstep(0.8,1.9+reach*0.26,side))*(1.-smoothstep(0.95,2.1,p.y));
}
vec3 neon(vec3 p) {
  float side = 0.5+0.5*sin(p.z*0.16+p.x*0.68);
  return mix(vec3(0.23,0.77,1.),vec3(1.,0.19,0.46),side);
}
vec3 lightAt(vec3 p,vec3 n) {
  float pool = max(0.,1.-length(vec2(abs(p.x)-9.56,mod(p.z+15.,30.)-15.))*0.072);
  return vec3(0.31,0.4,0.57)*(0.86+0.31*n.y) + neon(p)*0.19 +
    vec3(0.75,0.54,0.26)*pool*pool + vec3(0.54,0.69,0.78)*beam(p);
}
`

export const sky = {
  vertexGLSL:
    projection +
    `
    attribute vec3 aPosition;
    varying vec3 ray;
    void main() {
      ray = aPosition;
      gl_Position = projectRelative(aPosition).xyww;
    }`,
  fragmentGLSL: `
    varying vec3 ray;
    uniform sampler2D monsoon;
    void main() {
      vec3 d = normalize(ray);
      vec2 uv = vec2(0.5+atan(d.x,-d.z)*0.159155,1.-max(0.,d.y));
      vec3 clouds = texture2D(monsoon,uv).rgb;
      gl_FragColor = vec4(mix(vec3(0.13,0.19,0.29),clouds*vec3(0.45,0.55,0.78),smoothstep(0.,0.28,d.y)),1.);
    }`,
}

export function streets(garden: boolean) {
  return {
    vertexGLSL:
      vertex +
      `
      attribute vec2 aUv;
      uniform mat4 matrix_model;
      varying vec2 uv;
      void main() {
        offset = relativePoint(matrix_model,aPosition);
        normal = mat3(matrix_model)*aNormal;
        paint = vec4(aColor.rgb,mod(floor(aColor.a*255.+0.5),${flexBit}.));
        uv = aUv;
        gl_Position = projectRelative(offset);
      }`,
    fragmentGLSL:
      night +
      surface +
      `
      uniform vec4 railway;
      uniform sampler2D printed;
      uniform sampler2D billboards;
      uniform sampler2D counters;
      uniform sampler2D upstairs;
      ${garden ? 'uniform sampler2D foliage;' : ''}
      varying vec2 uv;
      void main() {
        vec3 p = view_position+offset;
        int k = int(paint.w+0.5);
        vec3 n = normalize(normal);
        vec3 c = paint.rgb * lightAt(p,n);
        ${garden ? 'if (texture2D(foliage,uv).a < 0.38) discard;' : ''}
        if (k==${finish.print} || k==${finish.placard} || k==${finish.roadSign} || k==${finish.enamel} || k==${finish.crossing}) {
          vec3 tex = sqrt(max(vec3(0.),texture2D(printed,uv).rgb));
          c = paint.rgb * tex * (k==${finish.print} ? 1.37 : 1.03);
        } else if (k==${finish.leftLens} || k==${finish.rightLens}) {
          c = railway.w == (k==${finish.rightLens} ? 1. : -1.) ? vec3(1.,0.12,0.015) : vec3(0.19,0.016,0.012);
        } else if (k==${finish.lamp} || k==${finish.tube} || k==${finish.lantern}) {
          c = paint.rgb * (k==${finish.lamp} ? 1.9 : 1.32);
        } else if (k==${finish.shop}) {
          c = texture2D(counters,uv).rgb * paint.rgb * 1.24;
        } else if (k==${finish.home}) {
          c = texture2D(upstairs,uv).rgb * 0.88;
        } else if (k==${finish.poster}) {
          c = texture2D(billboards,uv).rgb * 1.12;
        } else if (k==${finish.windows} || k==${finish.curtain}) {
          vec2 pane = vec2(dot(p.xz,vec2(n.z,-n.x))*0.55,p.y*0.31);
          vec2 f = abs(fract(pane)-0.5);
          float lit = step(0.73,fract(dot(floor(pane),vec2(0.437,0.753))));
          c = c*0.61 + vec3(0.82,0.54,0.27)*lit*(1.-smoothstep(0.29,0.35,max(f.x,f.y)));
        } else if (k==${finish.train} || k==${finish.rail}) {
          c += paint.rgb*0.34;
        }
        gl_FragColor = vec4(haze(c,length(offset)),1.);
      }`,
  }
}

export const train = {
  vertexGLSL:
    projection +
    `
    attribute vec3 p;
    uniform mat4 matrix_model;
    void main() { gl_Position = projectRelative(relativePoint(matrix_model,p)); }`,
  fragmentGLSL: `void main() { gl_FragColor = vec4(0.32,0.62,0.73,0.34); }`,
}

export const bike = {
  vertexGLSL:
    vertex +
    `
    attribute vec4 panel;
    uniform mat4 jointMatrix[32];
    uniform mat4 gripTransform;
    void main() {
      mat4 joint = jointMatrix[int(panel.x+0.5)];
      offset = relativePoint(joint,aPosition);
      normal = mat3(joint)*aNormal;
      if (panel.w == 1. || panel.w == 2.) {
        float grasp = panel.w == 2. ? 1. : smoothstep(0.339,0.655,-aPosition.z);
        offset = mix(offset,relativePoint(gripTransform,aPosition+vec3(0.,0.028,0.782)),grasp);
        normal = mix(normal,mat3(gripTransform)*aNormal,grasp);
      }
      paint = vec4(sqrt(max(aColor.rgb,vec3(0.)))*(0.34+0.66*sqrt(max(aColor.a,0.))),panel.y);
      gl_Position = projectRelative(offset);
    }`,
  fragmentGLSL:
    night +
    surface +
    `
    void main() {
      vec3 p = view_position+offset;
      vec3 n = normalize(normal);
      int k = int(paint.w+0.5);
      float rim = pow(1.-clamp(abs(dot(n,normalize(offset))),0.,1.),3.);
      vec3 c = paint.rgb*(0.27+lightAt(p,n)) + neon(p)*rim*(k==2 ? 0.07 : 0.29);
      if (k==7) c = paint.rgb * (1.28+weather.z*0.88);
      if (k==10) c = paint.rgb * (0.54+weather.z*1.65);
      gl_FragColor = vec4(c,k==6 ? 0.31 : 1.);
    }`,
}

export const traffic = {
  vertexGLSL:
    vertex +
    `
    attribute vec4 site;
    attribute vec4 tint;
    attribute vec2 hub;
    uniform vec4 spindles;
    varying float brake;
    varying vec2 label;
    void main() {
      float c = cos(site.w), s = sin(site.w);
      mat3 turn = mat3(c,0.,s, 0.,1.,0., -s,0.,c);
      vec3 p = aPosition, n = aNormal;
      float tag = floor(aColor.a*255.+0.5);
      float group = floor(tag/32.);
      float k = mod(tag,32.);
      bool closeUp = spindles.w>0.5;
      if (!closeUp) {
        float style = floor(tint.w/32.);
        p.z *= style == 3. ? 0.883 : style >= 4. ? 1.137 : 1.;
        if (k==5. && style!=2.) p = vec3(0.,0.861,0.);
        if (style==5. && (k==2. || k==1.) && p.y>1.) {
          p.z *= 1.53;
          p.y += 0.594;
        } else if (style==4. && p.y>1.) p.y += 0.24;
      } else if (group==1. || group==2.) {
        vec2 axle = vec2(spindles.x,group==1. ? spindles.y : spindles.z);
        float angle = -site.y/axle.x;
        mat2 roll = mat2(cos(angle),sin(angle),-sin(angle),cos(angle));
        p.yz = axle + roll*(p.yz-axle);
        n.yz = roll*n.yz;
      }
      if (group>2.5 && mod(tint.w,32.)<16.) p = vec3(0.,0.61,0.3);
      offset = (vec3(site.x,0.,site.z)-view_position)+turn*p;
      normal = turn*n;
      brake = mod(tint.w,2.);
      label = (clamp(hub,0.018,0.982)+vec2(mod(floor(tint.w/2.),8.),k-13.))*0.125;
      vec3 body = closeUp ? sqrt(max(aColor.rgb,vec3(0.))) : aColor.rgb;
      if (k==1. || k==6.) body = (k==6. && tint.g>tint.r ? vec3(1.,0.73,0.09) : tint.rgb)*(closeUp ? body : vec3(1.));
      paint = vec4(body,k);
      gl_Position = projectRelative(offset);
    }`,
  fragmentGLSL:
    night +
    surface +
    `
    uniform sampler2D graphics;
    varying float brake;
    varying vec2 label;
    void main() {
      vec3 p = view_position+offset;
      vec3 n = normalize(normal);
      float rim = pow(1.-clamp(abs(dot(n,normalize(offset))),0.,1.),3.);
      int k = int(paint.w+0.5);
      vec3 c = paint.rgb * (0.25+lightAt(p,n)) + neon(p)*(0.036+rim*0.27);
      if (k==3 || k==5) c = vec3(0.87,0.98,1.);
      if (k==4) c = vec3(0.78,0.032,0.024)+brake*vec3(0.32,0.16,0.07);
      if (k>=13 && k<=19) c = sqrt(texture2D(graphics,label).rgb);
      gl_FragColor = vec4(haze(c,length(offset)),1.);
    }`,
}
export const road = {
  vertexGLSL:
    projection +
    `
    attribute vec3 aPosition;
    uniform mat4 matrix_model;
    varying vec3 offset;
    void main() {
      offset = relativePoint(matrix_model,aPosition);
      gl_Position = projectRelative(offset);
    }`,
  fragmentGLSL:
    night +
    `
    varying vec3 offset;
    uniform sampler2D grading;
    uniform sampler2D worn;
    float mark(float d, float width, float feather) {
      return 1.-smoothstep(width-feather,width+feather,abs(d));
    }
    float centred(float d,float period) { return mod(d+0.5*period,period)-0.5*period; }
    float depthAt(vec2 q) { return textureLod(grading,(q+0.5)/${drainageSize}.,0.).r; }
    void main() {
      vec3 p = view_position+offset;
      float x = abs(p.x), s = -p.z;
      float lane = centred(x-${halfMedian}-${laneWidth / 2},${laneWidth});
      float junction = s>=${bridgeStart}. && s<=${bridgeEnd}. ? 98. : centred(s-${block / 2}.,${block}.);
      vec2 aa = clamp(fwidth(p.xz)*0.6,vec2(0.002),vec2(0.14,0.41));
      float side = step(x,${kerb});
      float outside = step(${junctionHalf}.,abs(junction));
      float line = mark(abs(lane)-${laneWidth / 2},0.087,aa.x)*step(${(halfMedian + 0.35).toFixed(2)},x)*step(x,${kerb - 0.43});
      line *= step(28.,abs(junction))*max(mark(centred(s,9.),1.79,aa.y),step(abs(junction),41.));
      float edge = max(mark(x-${kerb - 0.28},0.068,aa.x),mark(x-${halfMedian + 0.26},0.075,aa.x))*outside;
      float zebra = mark(abs(junction)-21.,2.8,aa.y)*mark(centred(p.x,1.04),0.308,aa.x);
      float stopLine = mark(junction*sign(p.x)-26.4,0.21,aa.y);
      float flag = mark(s-${finishLine}.,1.02,aa.y)*mod(floor(p.x*2.)+floor(p.z*2.),2.);
      float stripe = max(max(edge,line),side*max(flag,step(1.71,x)*max(zebra,stopLine)));

      float land = depthAt(vec2(p.x*0.41,s*0.117));
      float hollow = depthAt(vec2(p.x*1.35+26.,s*0.69));
      float rut = 1.-smoothstep(0.07,0.39,abs(abs(lane)-0.83));
      float gutter = smoothstep(${kerb - 1.6},${kerb - 0.16},x) + (1.-smoothstep(${halfMedian + 0.08},${halfMedian + 1.12},x))*smoothstep(0.,${halfMedian},x);
      float water = 0.083+0.22*hollow+0.23*rut+0.47*gutter+1.16*smoothstep(0.42,0.825,0.66*land+0.34*hollow);
      ${expressway.map(([a, b]) => `water *= 1.-0.9*smoothstep(${a - 4}.,${a + 2}.,s)*(1.-smoothstep(${b - 2}.,${b + 4}.,s));`).join('\n')}
      vec3 grit = texture2D(worn,p.xz*0.28).rgb;
      vec3 lit = lightAt(p,vec3(0.,1.,0.));
      vec3 tarmac = mix(vec3(0.114,0.128,0.169)+0.29*grit,vec3(0.87,0.91,0.97),stripe);
      vec3 c = tarmac*lit;
      float streak = pow(max(0.,cos(p.x*1.62+grit.r*2.7)),6.);
      c += (0.12+0.36*streak)*min(water,1.25)*neon(p)*(0.48+grit.g);
      c += vec3(0.074,0.102,0.13)*beam(p);
      gl_FragColor = vec4(haze(c,length(offset)),1.);
    }`,
}

export const halos = {
  vertexGLSL:
    projection +
    `
    attribute vec3 p;
    attribute vec4 info;
    attribute vec4 color;
    varying vec4 light;
    varying vec3 uv;
    void main() {
      vec3 v = matrix_view3*(p-view_position);
      uv = info.xyz;
      light = color;
      if (info.z>0.5) {
        float d = length(v);
        v.xy += info.xy*info.w*(info.z==2. ? vec2(1.37,0.64) : vec2(1.));
        v.z += min(0.36,d*0.037);
        light.a *= smoothstep(0.72,1.56,d)*(1.-smoothstep(80.,160.,d));
      }
      gl_Position = matrix_projection*vec4(v,1.);
      if (info.z>=3.) gl_Position = vec4(2.,2.,2.,1.);
    }`,
  fragmentGLSL: `
    varying vec4 light;
    varying vec3 uv;
    void main() {
      float d = dot(uv.xy,uv.xy);
      if (uv.z<0.5) {
        vec2 q = max(vec2(0.),abs(uv.xy)-vec2(0.25,0.39));
        gl_FragColor = vec4(0.,0.,0.,light.a*exp(-dot(q,q)*6.8));
      } else {
        vec3 c = light.rgb*light.a*(0.39*exp(-d*5.)+0.56*exp(-d*38.)+exp(-d*205.));
        gl_FragColor = vec4(c,0.);
      }
    }`,
}

export const rain = {
  vertexGLSL:
    projection +
    `
    attribute vec3 corner;
    attribute vec4 seed;
    uniform vec4 weather;
    varying vec2 uv;
    void main() {
      vec3 v = vec3((seed.x-0.5)*22.,fract(seed.y-weather.x*1.38)*12.-6.,-1.-seed.z*16.);
      uv = corner.xy;
      v.xy += corner.xy*vec2(0.006,0.136)+vec2(corner.y*0.019,0.);
      gl_Position = matrix_projection*vec4(v,1.);
    }`,
  fragmentGLSL: `
    varying vec2 uv;
    void main() {
      float a = 0.17*max(0.,1.-dot(uv,uv));
      gl_FragColor = vec4(0.61,0.84,1.,1.)*a;
    }`,
}

const vertexGLSL = `
attribute vec3 p;
attribute vec2 tex;
uniform mat4 matrix_model;
${projection}
varying vec2 uv;
void main(){
  gl_Position=projectRelative(relativePoint(matrix_model,p));
  uv=tex;
}
`
const panel = `
uniform vec4 gauges;
uniform sampler2D bezel;
varying vec2 uv;
float bar(vec2 p,vec2 a,vec2 b){
  vec2 v=b-a;
  vec2 q=p-a-v*clamp(dot(p-a,v)/dot(v,v),0.,1.);
  return 1.-smoothstep(.043,.085,length(q));
}
float digit(vec2 p,int value){
  if(value<0)return 0.;
  const int bits[10]=int[10](63,6,91,79,102,109,125,7,127,111);
  int mask=bits[value%10];
  float l=0.;
  if((mask&1)>0)l+=bar(p,vec2(.07,1.),vec2(.51,1.));
  if((mask&2)>0)l+=bar(p,vec2(.58,.93),vec2(.58,.57));
  if((mask&4)>0)l+=bar(p,vec2(.58,.43),vec2(.58,.07));
  if((mask&8)>0)l+=bar(p,vec2(.07,0.),vec2(.51,0.));
  if((mask&16)>0)l+=bar(p,vec2(0.,.07),vec2(0.,.43));
  if((mask&32)>0)l+=bar(p,vec2(0.,.57),vec2(0.,.93));
  if((mask&64)>0)l+=bar(p,vec2(.07,.5),vec2(.51,.5));
  return min(1.,l);
}
void main(){
  vec3 c=texture2D(bezel,vec2(uv.x,1.-uv.y)).rgb;
  int speed=int(gauges.x+.5);
  vec2 p=vec2((uv.x-.044)*4.76,(uv.y-.217)*2.23);
  p.x-=p.y*.072;
  float l=digit(p,speed>=100?speed/100:-1)+digit(p-vec2(.83,0.),speed>=10?speed/10:-1)+digit(p-vec2(1.66,0.),speed);
  c+=vec3(.71,1.,1.)*l*1.52;
  vec2 gear=vec2((uv.x-.801)*5.97,(uv.y-.227)*2.522);
  gear.x-=gear.y*.04;
  float neutral=bar(gear,vec2(0.,0.),vec2(0.,1.))+bar(gear,vec2(0.,1.),vec2(.58,0.))+bar(gear,vec2(.58,0.),vec2(.58,1.));
  float reverse=bar(gear,vec2(0.,0.),vec2(0.,1.))+bar(gear,vec2(0.,1.),vec2(.55,1.))
    +bar(gear,vec2(.55,1.),vec2(.55,.53))+bar(gear,vec2(.55,.53),vec2(0.,.53))
    +bar(gear,vec2(.17,.53),vec2(.58,0.));
  c+=vec3(.117,1.,.843)*(gauges.y<0.?reverse:gauges.y<.5?neutral:digit(gear,int(gauges.y)))*1.49;
  if(uv.x>.608&&uv.x<.656&&uv.y>.309&&uv.y<.375)c+=vec3(.71,.15,.043)*gauges.a;
  if(uv.y>.743 && uv.y<.836 && uv.x>.034 && uv.x<.959){
    float r=(uv.x-.034)/.925;
    vec3 glow=mix(vec3(.091,1.,.86),vec3(1.,.017,.088),smoothstep(.62,.86,r));
    c+=glow*step(.14,fract(r*33.))*(r<gauges.z?1.69:.079);
  }
  gl_FragColor=vec4(sqrt(max(c,vec3(0.))),1.);
}
`
const mirror = `
uniform sampler2D traffic;
varying vec2 uv;
void main(){
  vec2 p=abs(vec2(fract(uv.x*2.),uv.y)-.5);
  if(length(max((p-.31)*vec2(1.3,1.),vec2(0.)))>.215)discard;
  vec3 view=texture2D(traffic,vec2(1.-uv.x,1.-uv.y)).rgb;
  gl_FragColor=vec4(sqrt(view*vec3(.71,.91,1.)+.017),1.);
}
`

export const instruments = { vertexGLSL, fragmentGLSL: panel }
export const mirrors = { vertexGLSL, fragmentGLSL: mirror }
