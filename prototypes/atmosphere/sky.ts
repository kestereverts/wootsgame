// The generated panorama covers the upper hemisphere. Give its cloud banks
// more space near the sun and feather the back seam and the pole.
export const skyFunctions = `
uniform sampler2D dawnMap;
uniform vec3 sunVector;
uniform float dawnTime;
vec3 heavens(vec3 dir) {
  vec2 heading = normalize(sunVector.xz);
  float azimuth = atan(dot(dir.xz,vec2(-heading.y, heading.x)), dot(dir.xz,heading));
  float u = .5 + azimuth * (.245 - .0088*azimuth*azimuth);
  float v = .164 + (asin(clamp(dir.y,-1.,1.)) - asin(sunVector.y)) * 0.91;
  float edge = smoothstep(2.5,3.14,abs(azimuth));
  vec3 clouds = texture2D(dawnMap,vec2(u, 1.-clamp(v,.005,.995))).rgb;
  vec3 horizon = mix(vec3(.79,.62,.53),vec3(.99,.74,.46),pow(max(dot(dir,sunVector),0.),6.));
  vec3 zenith = vec3(.16,.29,.45);
  clouds = mix(clouds,zenith,smoothstep(.70,1.15,v));
  clouds = mix(clouds,mix(horizon,zenith,smoothstep(0.,.78,dir.y)),edge);
  return mix(horizon, clouds, smoothstep(-.02,.105,dir.y));
}

// Angular bands through gaps in the clouds. Distinct from the depth haze:
// the rays converge on the same sun as the sky and the directional light.
float rays(vec3 dir) {
  float side = dot(dir.xz,normalize(vec2(-sunVector.z,sunVector.x)));
  float theta=atan(side, sunVector.y-dir.y);
  float phase=theta+.023*sin(dawnTime*.12);
  float bands=.52+.19*sin(phase*17.)+.13*cos(phase*31.)+.10*sin(phase*47.)+.06*sin(phase*103.);
  return smoothstep(.18,1.,bands)*smoothstep(.72,.99,dot(dir,sunVector))
       * (1.-smoothstep(sunVector.y-.08,sunVector.y+.05,dir.y));
}
`

export const vertexGLSL = `
attribute vec3 aPosition;
uniform mat4 matrix_model;
uniform mat4 matrix_viewProjection;
varying vec3 ray;
void main(){
  ray=aPosition;
  vec4 p=matrix_viewProjection*matrix_model*vec4(aPosition,1.);
  gl_Position=p.xyww;
}`

export const fragmentGLSL = `
varying vec3 ray;
${skyFunctions}
void main() {
  vec3 d=normalize(ray);
  float dist=length(d-sunVector);
  vec3 color=heavens(d);
  color+=vec3(1.,.82,.54)*(.26*exp(-dist*6.)+.065*rays(d));
  color+=vec3(.064,.037,.014)*exp(-abs(dist-.098)*220.);
  color=mix(color,vec3(1.,1.,.91),1.-smoothstep(.019,.023,dist));
  gl_FragColor=vec4(color,1.);
}`
