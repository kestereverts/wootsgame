import { hz } from '../simulation/harvest.ts'
import { projection } from '../world/projection.ts'
import { coverGLSL } from './canopies.ts'
import { history, slots } from './wake.ts'

export const streaks = `
attribute vec4 seed;
attribute vec3 corner;
${projection}
uniform vec4 ridePose;
uniform vec4 weather;
varying vec2 particle;
varying vec4 tint;
void streak(vec3 ray,vec3 vector,float thickness){
  vec3 crosswise=normalize(cross(ray,vector)+vec3(.00001));
  vec3 q=ray+crosswise*corner.x*thickness+corner.y*vector;
  particle=corner.xy;
  gl_Position=projectRelative(q);
}
`

export const thrown =
  streaks +
  coverGLSL +
  `
uniform highp sampler2D contacts;
varying vec2 curl;
uniform float emissionTick;
vec3 backlight(vec3 p,vec3 ray,float fine){
  float dz=mod(p.z+15.,30.)-15.;
  vec3 toward=vec3(sign(p.x)*9.56-p.x,8.35-p.y,-dz);
  float exposed=1.-viaductCover(-p.z);
  float cool=mod(floor(-p.z/30.+.5),2.)*exposed;
  vec3 source=mix(vec3(1.,.675,.441),vec3(.71,.889,1.),cool);
  float scatter=pow(max(0.,dot(normalize(toward),ray)),5.);
  float power=(.26+.54*scatter)/(1.+dot(toward,toward)*.0071);
  vec2 q=p.xz-ridePose.xy;
  float t=dot(q,vec2(sin(ridePose.z),-cos(ridePose.z)));
  float cone=smoothstep(.71,2.1,t)*(1.-smoothstep(.15,.55,abs(dot(q,vec2(cos(ridePose.z),sin(ridePose.z))))/(.71+abs(t))));
  vec3 white=vec3(.63,.811,1.)*cone/(1.+.009*t*t);
  float rear=1./(1.+dot(q,q)*1.13+6.*(p.y-.89)*(p.y-.89));
  vec3 tail=vec3(1.,.028,.009)*rear*(.18+weather.z*.67);
  vec3 ambient=vec3(.063,.086,.117);
  return ambient+source*power+tail+white*mix(.86,.43,fine);
}
void main(){
  float slot=seed.w;
  bool player=slot<.5;
  float mist=0.;
  #ifdef MIST
    mist=1.;
  #endif
  float period=mix(16.+seed.y*23.,51.+seed.y*55.,mist);
  float time=emissionTick+seed.x*period;
  float cycle=floor(time/period);
  float ageTicks=time-period*cycle;
  float age=ageTicks/${hz}.;
  float phase=ageTicks/period;
  int i=int(mod(emissionTick-ceil(ageTicks),${history}.));
  int j=int(3.*slot);
  vec4 patchPose=texelFetch(contacts,ivec2(i,j),0);
  vec4 water=texelFetch(contacts,ivec2(i,j+1),0);
  vec4 wheel=texelFetch(contacts,ivec2(i,j+2),0);
  float speed=length(patchPose.zw);
  vec3 rnd=fract(seed.yzx*vec3(47.94,71.11,29.3)+cycle*vec3(.75487,.56984,.46411));
  float a=rnd.x,b=rnd.y,c=rnd.z;
  bool front=seed.z>.68;
  float signX=a>.5?1.:-1.;
  float mm=front?(signX<0.?water.z:water.w):(signX<0.?water.x:water.y);
  float amount=smoothstep(.055,1.18,mm);
  float energy=.38*smoothstep(.015,.205,mm)+.62*sqrt(amount);
  float wet=energy*smoothstep(.76,18.,speed);
  float breakup=smoothstep(3.,21.,speed);
  #ifdef MIST
    wet*=breakup;
  #endif
  tint=vec4(0.);
  particle=corner.xy;
  curl=vec2(0.);
  if(speed<.76||wet<.002||abs(patchPose.y-view_position.z)>53.){
    gl_Position=vec4(2.,2.,2.,1.);
    return;
  }
  vec2 f=patchPose.zw/speed;
  vec2 side=vec2(-f.y,f.x);
  vec4 steering=player?texelFetch(contacts,ivec2(i,${3 * slots}),0):vec4(speed,.0,.0,.0);
  float spin=front?steering.x:wheel.z;
  float lock=front?steering.z:0.;
  float lateral=steering.y+(front?steering.w:0.);
  vec2 heading=f*cos(lock)+side*sin(lock);
  vec2 travel=patchPose.zw+side*lateral;
  bool car=wheel.y>.01;
  float radius=player?(front?.302:.318):car?.323:.236;
  float width=player?(front?.058:.093):car?.102:.053;
  vec2 centre=patchPose.xy+travel*((ceil(ageTicks)-ageTicks)/${hz}.);
  centre+=side*(signX*wheel.y)+(front?wheel.x:0.)*f;
  bool jet=fract(seed.y*259.)<.47;
  float theta=jet?.041+.146*b*b:.131+(.331+.086*amount)*b*b;
  float across=signX*width*(jet?.93+seed.x*.11:.22+.84*seed.y);
  vec2 tangent=vec2(-heading.y,heading.x);
  vec2 start=centre+tangent*across-heading*(radius*sin(theta));
  float offset=radius*(1.-cos(theta))+.002;
  vec3 birth=vec3(start.x,offset,start.y);
  float speedY=spin*sin(theta)*(.365+.441*c);
  float outflow=jet?.058+.221*c*c:.019+.088*c*c;
  vec2 velocity=travel-heading*spin*cos(theta)*(.94+.072*b);
  velocity+=tangent*(signX*outflow-.038*wheel.w)*spin;
  vec3 initial=vec3(velocity.x,speedY,velocity.y);
  float drag=mix(2.41+8.*(1.-c),12.+6.*c,mist);
  float response=(1.-exp(-drag*age))/drag;
  vec2 draft=f*speed*(.079+mist*(.32+.17*a))+vec2(-.9,.46);
  vec3 wind=vec3(draft.x,mist*(.51+1.23*b),draft.y);
  vec3 gravity=vec3(0.,-9.81,0.);
  vec3 p=birth+wind*age+(initial-wind)*response+gravity*((age-response)/drag);
  float vortices=age*mist*(.27+.54*speed/47.);
  p.xz+=side*(vortices*(signX*.47+.61*sin(14.*age+seed.x*22.)));
  p.y+=vortices*(.46+.47*sin(11.*age+21.*b));
  vec3 toDrop=p-view_position;
  float distanceToEye=length(toDrop);
  vec3 ray=toDrop/max(.01,distanceToEye);
  float fade=smoothstep(.55,1.84,distanceToEye)*(1.-smoothstep(23.,49.,distanceToEye));
  vec3 light=backlight(p,ray,mist);
  if(!player){
    vec2 now=centre+f*(age*speed);
    float trans=clamp(dot(ray.xz,f),-1.,1.);
    float beat=1./(1.+dot(p.xz-now,p.xz-now)*.18);
    light+=mix(vec3(.412,.517,.663),vec3(.184,.046,.026),smoothstep(-.43,.67,trans))*beat;
  }
  #ifdef MIST
    float scale=mix(.41,1.,breakup);
    float size=min(.057*distanceToEye,(.031+.138*c+age*(.88+.996*c))*scale);
    if(fade<.03||phase>.91||(matrix_view3*toDrop).z>-.14){
      gl_Position=vec4(2.,2.,2.,1.);
      return;
    }
    float opacity=smoothstep(.0,.028,age)*(1.-smoothstep(.13,.96,phase));
    opacity*=wet*(player?.202:car?.253:.167)*fade;
    if(front)opacity*=.53;
    vec2 local=corner.xy*vec2(1.34,.944)*size;
    vec3 screen=vec3(local,0.)*matrix_view3;
    gl_Position=projectRelative(toDrop+screen);
    vec3 surface=p+screen;
    curl=vec2(surface.x+.144*surface.z,surface.y*1.23+.085*surface.z)+vec2(.283,-.41)*weather.x;
    tint=vec4(light*.69,opacity*smoothstep(-.063,.068,p.y+screen.y));
  #else
    vec3 v=wind+(initial-wind)*exp(-drag*age)+gravity*response;
    vec2 carry=vec2(sin(ridePose.z),-cos(ridePose.z))*weather.y;
    v.xz-=carry;
    float widthInWorld=.00073+.00206*seed.x*seed.x+.00068*amount;
    float w=max(widthInWorld,distanceToEye*.00062);
    float area=min(1.,widthInWorld/w);
    float shine=fract(seed.x*484.+seed.y*277.);
    vec3 radiance=light*(1.13+2.13*shine*shine+7.*smoothstep(.93,1.,shine));
    float opacity=wet*fade*area*(1.-smoothstep(.29,.97,phase));
    opacity*=smoothstep(.0,.026,p.y)*(player?1.47:1.88);
    tint=vec4(radiance,min(.84,opacity));
    vec3 shutter=v*(.00022+.000398*c);
    if(length(shutter)<w)shutter=normalize(shutter+vec3(.0,.0001,.0))*w;
    streak(toDrop,shutter,w);
  #endif
}
`
