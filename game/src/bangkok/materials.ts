import {
  SEMANTIC_COLOR,
  SEMANTIC_NORMAL,
  SEMANTIC_POSITION,
  SEMANTIC_TEXCOORD0,
  ShaderMaterial,
} from 'playcanvas'
import { projection } from '../world/projection.ts'
import { specular } from './brdf.ts'
import { finish } from './geometry.ts'
import { common, type Lights, withDepth } from './light.ts'
import { vehicleLights } from './moving-lights.ts'
import { hedge } from './planting.ts'
import { parallax } from './reflections.ts'

export const attributes = { aPosition: SEMANTIC_POSITION, aNormal: SEMANTIC_NORMAL, aColor: SEMANTIC_COLOR }

export const varying = `
varying vec3 fromEye;
varying vec3 normal;
varying vec4 paint;
`

const vertex =
  varying +
  `
attribute vec3 aPosition;
attribute vec3 aNormal;
attribute vec4 aColor;
attribute vec2 aUv;
uniform mat4 matrix_model;
${projection}
varying vec2 uv;
varying vec3 objectPoint;
void main(){
  objectPoint=aPosition;
  fromEye=relativePoint(matrix_model,aPosition);
  normal=mat3(matrix_model)*aNormal;
  paint=vec4(aColor.rgb*aColor.rgb,aColor.a*255.);
  uv=aUv;
  gl_Position=projectRelative(fromEye);
}`

const fragment =
  common +
  specular +
  varying +
  `
varying vec2 uv;
varying vec3 objectPoint;
uniform sampler2D printed;
uniform sampler2D counters;
uniform sampler2D upstairs;
uniform sampler2D billboards;
uniform sampler2D foliage;
uniform sampler2D formwork;
uniform sampler2D cementSlope;
uniform sampler2D spalls;

vec3 facadeNormal(vec3 n,vec2 g) {
  vec3 gradient=abs(n.y)>.62?vec3(g.x,0.,g.y):abs(n.x)>.54?vec3(0.,g.y,g.x):vec3(g,0.);
  return normalize(n+gradient);
}

float edgeStain(float v,float size,float width,float limit){
  float t=abs(centre(v,size));
  return 1.-smoothstep(width,width+max(.003,limit),t);
}

// Fade fine scan lines to their mean as they approach two pixels per cycle.
float scanContrast(float phase){
  return 1.-smoothstep(1.571,3.142,fwidth(phase));
}

vec3 facade(vec2 q,float d,vec3 p,vec3 body,vec3 refl){
  vec2 pane=q*vec2(.565,.306);
  vec2 grid=fract(pane);
  vec2 edge=min(grid,1.-grid);
  vec2 aa=min(vec2(.25),fwidth(pane)*.54);
  vec2 frame=smoothstep(vec2(.055,.108)-aa,vec2(.055,.108)+aa,edge);
  float mask=frame.x*frame.y*smoothstep(.15,.16,grid.y);
  vec2 cell=floor(pane)+floor(p.xz*.011)*17.;
  float lit=hash(cell);
  float base=hash(vec2(cell.y,312.));
  float room=step(.57+base*.22,lit);
  bool gold=hash(floor(cell*.5)+.73)>.45;
  vec3 tone=gold?vec3(1.,.562,.276):vec3(.422,.724,.884);
  float shade=smoothstep(.46,.51,hash(cell+73.));
  float blind=mix(.81,1.,smoothstep(.24,.56,fract(grid.y*13.+lit)))*shade;
  float desk=step(.28+.119*hash(vec2(cell.x,floor(grid.x*5.))),grid.y);
  float person=1.-.77*step(.91,hash(cell+14.2))*(1.-smoothstep(.052,.15,length((grid-vec2(.31+base*.3,.39))*vec2(1.,.56))));
  vec3 lamp=room*tone*mix(.112,1.22,hash(cell+7.))
    *(.18+.21*grid.y+.34*smoothstep(.79,.84,grid.y)+blind*.16+.27*desk)*person;
  float mullion=step(.04,abs(grid.x-.5))*.44+.56;
  return mix(body,vec3(.004,.009,.018)+refl*.29+lamp*mullion,mask*.94);
}

void main(){
  vec3 p=view_position+fromEye;
  vec3 n=normalize(normal);
  vec3 ray=fromEye;
  float dist=length(ray);
  ray/=max(.001,dist);
  if(dot(n,ray)>0.)n=-n;
  vec3 reflected=reflect(ray,n);
  int kind=int(paint.w+.5);
  vec3 pigment=paint.rgb;
  vec2 wallUV=abs(n.x)>.54 ? p.zy : p.xy;
  vec2 tex=abs(n.y)>.62?p.xz:wallUV;
  vec3 glow=neon(p);
  vec3 key=pools(p,n);
  vec3 lamp=vec3(.69,.86,1.)*headlight(p);
  float vn=clamp(-dot(n,ray),.0,1.);
  float rim=oneMinus5(vn);
  vec3 skylight=vec3(.063,.116,.193)*(.65+.35*n.y);
  float concrete=float(kind==${finish.cement} || kind==${finish.tile} || kind==${finish.kerb});
  vec3 color=(key+lamp+skylight)*pigment;
  if(concrete>.5){
    float nearDetail=1.-smoothstep(24.,84.,dist);
    vec2 formUV=tex/2.;
    vec3 stone=texture2D(formwork,formUV,-.41).rgb;
    vec2 slope=texture2D(cementSlope,formUV,-.34).rg*2.-1.;
    vec3 wear=texture2D(spalls,tex*.86,-.26).rgb;
    float draining=texture2D(formwork,tex*vec2(.63,.082)).r;
    float grime=1.-smoothstep(.21,.424,draining);
    float damage=clamp(.17+2.7*(.686-wear.g)+.26*grime,0.,1.);
    float face=1.-smoothstep(.14,.86,abs(n.y));
    float pool=1.-smoothstep(.2,2.4,p.y);
    float panel=edgeStain(tex.x,2.,.004,max(.01,fwidth(tex.x)*.35))*.32;
    panel+=edgeStain(tex.y,1.,.003,.009)*.19;
    vec3 groundColor=vec3(.127,.109,.089);
    if(kind==${finish.tile}){
      vec2 e=abs(fract(tex*vec2(1.72,2.29))-.5);
      panel=.64*smoothstep(.464,.497,max(e.x,e.y));
      panel+=.12*hash(floor(tex*vec2(1.72,2.29)));
    }else if(kind==${finish.kerb}){
      panel=edgeStain(tex.x,1.,.006,.017)*.68;
      float flake=smoothstep(.63,.96,damage+grime*.22);
      pigment=mix(pigment,groundColor,flake*.84);
      pigment*=.8;
    }
    vec3 ns=facadeNormal(n,slope*.49);
    float joint=1.-panel*nearDetail;
    float stain=.42*grime*face+.22*pool;
    vec3 stoneColor=clamp((stone-.298)*3.54+.92,.33,1.57);
    vec3 stained=pigment*stoneColor*joint*(1.-.22*damage);
    stained=mix(stained,stained*vec3(.64,.51,.38),stain);
    vec3 bounce=vec3(.072,.086,.117)+glow*.125*face;
    float band=1.-smoothstep(.0,.51,abs(p.y-6.89));
    float deck=1.-smoothstep(2.4,6.1,abs(p.x));
    bounce+=vec3(.13,.41,.62)*band*deck;
    vec3 reflectedSun=lampGlint(p,ns,-ray,vec3(.037),.49-.21*pool);
    vec3 diffuse=skylight+pools(p,ns)+lamp+bounce;
    color=stained*diffuse+reflectedSun*(.29+pool*.37)+sky(reflect(ray,ns))*(.016+.13*rim);
  }else if(kind==${finish.interior}){
    float bar=.76+.12*cos(objectPoint.x*3.1)+.09*sin(objectPoint.z*3.7);
    float seat=smoothstep(.86,2.4,objectPoint.y);
    vec3 tube=vec3(1.,.823,.577)*(.58+.42*seat)*(.79+.49*n.y)*bar;
    color=pigment*(tube+vec3(.132,.157,.228))+.032*key;
  }else if(kind==${finish.rail}){
    vec2 p2=abs(n.y)>.62?objectPoint.xz:objectPoint.xy;
    float smudge=texture2D(formwork,p2*vec2(.27,.53)).r;
    float water=texture2D(formwork,p2*vec2(.774,.093)).g;
    float polish=.68+.48*smudge+.48*water;
    float panels=1.-.33*edgeStain(p2.x,1.46,.004,.014);
    vec3 sweep=vec3(.176,.143,.122)*smoothstep(.76,2.04,p.y);
    vec3 glowOnSteel=key*.56+sky(reflected)*.59;
    vec3 lamps=lampGlint(p,n,-ray,.053+.136*pigment,.287);
    color=pigment*(skylight+key+lamp+sweep)*polish*panels;
    color+=glowOnSteel*(.13+.47*rim)+lamps;
    color*=.25+.75*smoothstep(.18,.98,p.y);
  }else if(kind==${finish.metal}){
    float age=texture2D(formwork,tex*vec2(.41,.168)).r;
    vec3 variation=texture2D(spalls,tex*.91).rgb;
    float grime=1.-smoothstep(.2,.41,age);
    float rough=.256+grime*.23;
    vec3 ns=facadeNormal(n,(variation.rg-.6)*.11);
    vec3 radiance=sky(reflect(ray,ns))+.28*key+glow*.038;
    vec3 glint=lampGlint(p,ns,-ray,mix(.32*pigment,vec3(.26),.31),rough);
    color=.68*color*(.81+.38*variation.r)+glint+radiance*fresnel(.14*pigment,vn)*.74;
  }else if(kind==${finish.glass}){
    vec3 ambient=sky(reflected);
    vec3 flecks=texture2D(formwork,tex*vec2(1.7,.6)).rgb;
    color=.21*color+(ambient+glow*.19)*(.104+.55*rim)*(.87+flecks*.36)+lampGlint(p,n,-ray,vec3(.03),.204);
  }else if(kind==${finish.windows}){
    color=facade(wallUV,dist,p,color,sky(reflected));
  }else if(kind==${finish.lamp}){
    color=pigment*8.6;
  }else if(kind==${finish.tube}){
    color=pigment*2.31;
  }else if(kind==${finish.print} || kind==${finish.roadSign} || kind==${finish.placard}){
    vec3 label=texture2D(printed,uv).rgb;
    float bright=kind==${finish.roadSign}?.815:kind==${finish.print}?2.14:1.43;
    float aged=texture2D(formwork,tex*vec2(.421,.23)).g;
    bright*=.76+.74*aged;
    color=pigment*label*bright + key*.021;
    if(kind==${finish.placard})color*=.93+.07*sin(p.y*68.-weather.x*9.)*scanContrast(p.y*68.);
  }else if(kind==${finish.poster}){
    vec3 artwork=texture2D(billboards,uv).rgb;
    float scan=.92+.08*cos(p.y*49.-weather.x*17.)*scanContrast(p.y*49.);
    color=artwork*artwork*1.23*scan;
  }else if(kind==${finish.lantern}){
    float rib=.89+.11*cos(p.y*64.);
    color=pigment*2.35*rib*(.39+.61*abs(n.z));
    color+=amber*.54*pow(max(0.,-dot(n,ray)),2.);
  }else if(kind==${finish.shrub}){
    vec4 leaf=texture2D(foliage,uv);
    if(leaf.a<.42)discard;
    float height=1.-uv.y;
    vec3 env=skylight*1.58+key+lamp*.88;
    vec3 wax=overhead(p)*pow(max(0.,leaf.g-.33),1.31)*.196;
    color=(leaf.rgb*leaf.rgb*(env*.78+glow*.109)+wax)*(.26+.79*height);
  }else if(kind==${finish.enamel}){
    vec3 label=texture2D(printed,uv).rgb;
    float weathered=texture2D(formwork,tex*.43).r;
    float wet=texture2D(spalls,tex*vec2(.844,.42)).g;
    vec3 faded=mix(label,vec3(.434,.419,.319),smoothstep(.68,.84,wet)*.117);
    vec3 diffuse=key+vec3(.58,.467,.327)*(.69+.52*weathered);
    color=faded*pigment*diffuse+sky(reflected)*(.043+.189*rim)+lampGlint(p,n,-ray,vec3(.04),.413);
  }else if(kind==${finish.canvas}){
    vec2 weave=texture2D(formwork,tex*vec2(.9,.56)).rg;
    float phase=objectPoint.z*13.09;
    float folds=mix(.112,smoothstep(.87,1.,cos(phase)),1.-smoothstep(.26,1.03,fwidth(phase)));
    color=(color+glow*.021)*(.24+1.47*weave.x)*(.711+.19*folds);
    color+=key*.041*folds;
  }else if(kind==${finish.shop}){
    vec3 counter=texture2D(counters,uv).rgb;
    float pool=smoothstep(.17,1.41,p.y);
    vec3 glass=sky(reflected)*(.021+.39*rim);
    color=counter*counter*pigment*(.72+.77*pool)+key*.023+glass;
  }else if(kind==${finish.home}){
    vec3 face=texture2D(upstairs,uv).rgb;
    float recess=.58+.42*smoothstep(.01,.32,fract(p.y*.287));
    color=face*face*(.68+key*1.38)*recess+lamp*face+key*.012;
  }else if(kind==${finish.beacon}){
    color=pigment*(.26+5.*step(.38,fract(weather.x*.83+p.x*.03)));
  }else if(kind==${finish.curtain}){
    vec2 grid=fract(wallUV*vec2(.57,.286));
    vec2 edge=min(grid,1.-grid);
    float frames=smoothstep(.016,.047,min(edge.x,edge.y));
    vec3 offices=facade(wallUV,dist,p,color*.18,sky(reflected));
    color=mix(color*.27,offices*.88+pigment*(.11+.081*grid.y)+glow*.018,frames);
  }else if(kind==${finish.train}){
    color=pigment*(.28+.57*smoothstep(.7,1.6,p.y))+key*.091+glow*rim*.073;
  }
  color*=mix(.48,1.,smoothstep(.04,1.,p.y));
  gl_FragColor=vec4(displayLight(haze(color,p,dist)),1.);
}`

export function cityPaint(lights: Lights) {
  const mat = lights.bind(
    new ShaderMaterial({
      uniqueName: 'Neon on the avenue',
      attributes: { ...attributes, aUv: SEMANTIC_TEXCOORD0 },
      vertexGLSL: vertex,
      fragmentGLSL: withDepth(
        fragment,
        `
        varying vec4 paint;
        varying vec2 uv;
        uniform sampler2D foliage;
        void cutout(){
          if(int(paint.w+.5)==${finish.shrub}&&texture2D(foliage,uv).a<.42)discard;
        }
      `,
      ),
    }),
  )
  mat.setParameter('foliage', hedge(lights.app))
  mat.setParameter('printed', lights.maps.signs)
  mat.setParameter('billboards', lights.maps.posters)
  mat.setParameter('formwork', lights.maps.cement)
  mat.setParameter('cementSlope', lights.maps.cementNormal)
  mat.setParameter('spalls', lights.maps.plaster)
  mat.setParameter('counters', lights.maps.shops)
  mat.setParameter('upstairs', lights.maps.flats)
  return mat
}

export const paintResponse =
  specular +
  vehicleLights +
  parallax +
  `
vec3 bodyLight(vec3 p,vec3 n,vec3 ray,vec3 base,float rough,float metal,float pilot,float visible){
  vec3 reflected=reflect(ray,n);
  float vn=max(.0,dot(-ray,n));
  vec3 f0=mix(vec3(.041),base,metal);
  float shelter=viaductCover(-p.z);
  float contactShade;
  vec3 glitter;
  vec3 passing=movingLight(p,n,-ray,rough,contactShade,glitter);
  vec3 light=pools(p,n);
  vec3 facing=vec3(ridePose.x,.88,ridePose.y)-p;
  float facingBike=max(0.,dot(n,normalize(facing)));
  float dipped=headlight(p)*(1.-pilot);
  light+=ledWhite*dipped*(.07+.91*facingBike);
  light+=passing;
  vec3 environment=surroundings(p,reflected,rough);
  vec3 energy=fresnel(f0,vn)*(1.-.73*rough*rough);
  vec3 gloss=energy*environment*(1.34+.42*pilot);
  vec3 metalFill=mix(vec3(.073,.092,.13),vec3(.18,.205,.251),.5+.5*n.y)*metal;
  vec3 key=lampGlint(p,n,-ray,f0,rough)+glitter*(1.-rough);
  float hemi=.58+.42*n.y;
  vec3 ambient=vec3(.118,.193,.31)*(.56+.44*hemi);
  vec3 shop=surroundings(p,n,.65);
  light+=mix(ambient,vec3(.115,.073,.051),shelter)+shop*.25;
  vec3 headlamp=highlight(n,-ray,normalize(facing),f0,rough,.105)*ledWhite*dipped;
  light+=.17*pilot*mix(vec3(.34,.51,.73),vec3(.81,.8,.94),hemi);
  vec3 diffuse=base*((1.-metal*.8)*light*(1.-energy)+metalFill);
  float bounce=mix(.26,1.,smoothstep(.0,.48,p.y));
  vec3 shaded=diffuse*(.24+.76*visible)+(gloss+key+headlamp)*visible;
  return shaded*bounce;
}

vec3 beadSlope(vec2 q,float radius){
  vec2 id=floor(q);
  vec2 r=vec2(hash(id),hash(id+7.13));
  vec2 p=fract(q)-.5-(r-.5)*.49;
  float mask=step(.51,r.x);
  float cover=mask*(1.-smoothstep(.62*radius,radius,length(p)));
  return vec3(cover*p/radius,cover);
}
vec3 microSurface(vec3 n,vec3 pos,vec2 uv,vec2 slope){
  vec3 x=dFdx(pos),y=dFdy(pos);
  vec2 a=dFdx(uv),b=dFdy(uv);
  vec3 s=cross(y,n),t=cross(n,x);
  vec3 u=s*a.x+t*b.x, v=s*a.y+t*b.y;
  float scale=inversesqrt(max(1.e-16,max(dot(u,u),dot(v,v))));
  return normalize(n+(u*slope.x+v*slope.y)*scale);
}
`
