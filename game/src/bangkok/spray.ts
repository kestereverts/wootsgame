import { hz } from '../simulation/harvest.ts'
import { projection } from '../world/projection.ts'
import { coverWGSL } from './canopies.ts'
import { volumeWGSL } from './clusters.ts'
import { history, slots } from './wake.ts'

export const particleVaryings = `
varying particle: vec2f;
varying tint: vec4f;
#ifdef RAIN
  varying glints: vec4f;
#elif defined(MIST)
  varying curl: vec2f;
#else
  varying defocus: f32;
#endif
`

export const streaks = `
attribute seed: vec4f;
attribute corner: vec3f;
${projection}
uniform lightGrid: vec4f;
uniform railway: vec4f;
${volumeWGSL}
uniform ridePose: vec4f;
uniform weather: vec4f;
${particleVaryings}
fn expose(view: vec3f, slip: vec2f, width: f32, travel: f32) -> vec4f {
  let speed = length(slip);
  let axis = select(vec2f(0.0,-1.0),slip/max(speed,0.0001),speed>0.0001);
  let strip = vec2f(-axis.y,axis.x)*corner.x*width + axis*corner.y*(travel+width);
  return uniform.matrix_projection*vec4f(view.xy+strip, view.z, 1);
}
`

export const thrown =
  streaks +
  coverWGSL +
  `
var contacts: texture_2d<uff>;
fn backlight(p: vec3f, ray: vec3f, fine: f32) -> vec3f {
  let dz = p.z - 30.0 * floor((p.z + 15.0) / 30.0);
  let toward = vec3f(sign(p.x) * 9.56 - p.x, 8.35 - p.y, -dz);
  let exposed = 1.0 - viaductCover(-p.z);
  let cool = 2.0 * fract(0.5 * floor(-p.z / 30.0 + 0.5)) * exposed;
  let source = mix(vec3f(1.0, 0.675, 0.441), vec3f(0.71, 0.889, 1.0), cool);
  let scatter = pow(max(0.0, dot(normalize(toward), ray)), 5.0);
  let power = (0.26 + 0.54 * scatter) / (1.0 + dot(toward, toward) * 0.0071);
  let q = p.xz - uniform.ridePose.xy;
  let t = dot(q, vec2f(sin(uniform.ridePose.z), -cos(uniform.ridePose.z)));
  let cone = smoothstep(0.71, 2.1, t) * (1.0 - smoothstep(0.15, 0.55, abs(dot(q, vec2f(cos(uniform.ridePose.z), sin(uniform.ridePose.z)))) / (0.71 + abs(t))));
  let white = vec3f(0.63, 0.811, 1.0) * cone / (1.0 + 0.009 * t * t);
  let rear = 1.0 / (1.0 + dot(q, q) * 1.13 + 6.0 * (p.y - 0.89) * (p.y - 0.89));
  let tail = vec3f(1.0, 0.028, 0.009) * rear * (0.18 + uniform.weather.z * 0.67);
  let ambient = vec3f(0.063, 0.086, 0.117);
  return ambient + source * power + tail + white * mix(0.86, 0.43, fine);
}
@vertex
fn vertexMain(input: VertexInput) -> VertexOutput {
  var output: VertexOutput;
  let slot = seed.w;
  let player = slot < 0.5;
  var mist = 0.0;
  #ifdef MIST
    mist = 1.0;
  #endif
  let period = mix(16.0 + seed.y * 23.0, 51.0 + seed.y * 55.0, mist);
  let time = uniform.weather.w + seed.x * period;
  let cycle = floor(time / period);
  let ageTicks = time - period * cycle;
  let age = ageTicks/${hz}.0;
  let phase = ageTicks / period;
  let born = uniform.weather.w - ceil(ageTicks);
  let i = i32(born - ${history}.0 * floor(born / ${history}.0));
  let j = i32(3.0 * slot);
  let patchPose = textureLoad(contacts, vec2i(i, j), 0);
  let water = textureLoad(contacts, vec2i(i, j + 1), 0);
  let wheel = textureLoad(contacts, vec2i(i, j + 2), 0);
  let speed = length(patchPose.zw);
  let rnd = fract(seed.yzx * vec3f(47.94, 71.11, 29.3) + cycle * vec3f(0.75487, 0.56984, 0.46411));
  let a = rnd.x;
  let b = rnd.y;
  let c = rnd.z;
  let front = seed.z > 0.68;
  let signX = select(-1.0, 1.0, a > 0.5);
  let mm = select((select(water.y, water.x, signX < 0.0)), (select(water.w, water.z, signX < 0.0)), front);
  let amount = smoothstep(0.055, 1.18, mm);
  let energy = 0.38 * smoothstep(0.015, 0.205, mm) + 0.62 * sqrt(amount);
  var wet = energy * smoothstep(0.76, 18.0, speed);
  let breakup = smoothstep(3.0, 21.0, speed);
  #ifdef MIST
    wet *= breakup;
  #endif
  output.position = vec4f(2,2,2,1);
  output.particle = corner.xy;
  if (wet < 0.002 || abs(patchPose.y - uniform.view_position.z) > 53.0) {
    return output;
  }
  let f = patchPose.zw / speed;
  let side = vec2f(-f.y, f.x);
  let steering = select(vec4f(speed, 0.0, 0.0, 0.0), textureLoad(contacts, vec2i(i,${3 * slots}), 0), player);
  let spin = select(wheel.z, steering.x, front);
  let lock = select(0.0, steering.z, front);
  let lateral = steering.y + (select(0.0, steering.w, front));
  let heading = f * cos(lock) + side * sin(lock);
  let travel = patchPose.zw + side * lateral;
  let car = wheel.y > 0.01;
  // Nested scalar literals can require FP64 after Firefox translates them to HLSL (wgpu #10925).
  let trafficTyre = select(vec2f(0.236, 0.053), vec2f(0.323, 0.102), car);
  let bikeTyre = select(vec2f(0.318, 0.093), vec2f(0.302, 0.058), front);
  let tyre = select(trafficTyre, bikeTyre, player);
  let radius = tyre.x;
  let width = tyre.y;
  var centre = patchPose.xy + travel * ((ceil(ageTicks) - ageTicks)/${hz}.0);
  centre += side * (signX * wheel.y) + (select(0.0, wheel.x, front)) * f;
  let jet = fract(seed.y * 259.0) < 0.47;
  let theta = select(0.131 + (0.331 + 0.086 * amount) * b * b, 0.041 + 0.146 * b * b, jet);
  let across = signX * width * (select(0.22 + 0.84 * seed.y, 0.93 + seed.x * 0.11, jet));
  let tangent = vec2f(-heading.y, heading.x);
  let start = centre + tangent * across - heading * (radius * sin(theta));
  let offset = radius * (1.0 - cos(theta)) + 0.002;
  let birth = vec3f(start.x, offset, start.y);
  let speedY = spin * sin(theta) * (0.365 + 0.441 * c);
  let outflow = select(0.019 + 0.088 * c * c, 0.058 + 0.221 * c * c, jet);
  var velocity = travel - heading * spin * cos(theta) * (0.94 + 0.072 * b);
  velocity += tangent * (signX * outflow - 0.038 * wheel.w) * spin;
  let initial = vec3f(velocity.x, speedY, velocity.y);
  let drag = mix(2.41 + 8.0 * (1.0 - c), 12.0 + 6.0 * c, mist);
  let response = (1.0 - exp(-drag * age)) / drag;
  let draft = f * speed * (0.079 + mist * (0.32 + 0.17 * a)) + vec2f(-0.9, 0.46);
  let wind = vec3f(draft.x, mist * (0.51 + 1.23 * b), draft.y);
  let gravity = vec3f(0.0, -9.81, 0.0);
  var p = birth + wind * age + (initial - wind) * response + gravity * ((age - response) / drag);
  let vortices = age*mist*(0.27+0.54*speed/47.0)*(1.0+0.55*viaductCover(-birth.z));
  p = vec3f(p.xz + (side * (vortices * (signX * 0.47 + 0.61 * sin(14.0 * age + seed.x * 22.0)))), p.y).xzy;
  p.y += vortices * (0.46 + 0.47 * sin(11.0 * age + 21.0 * b));
  let toDrop = p - uniform.view_position;
  let view = uniform.matrix_view3 * toDrop;
  let distanceToEye = length(toDrop);
  let fade = smoothstep(0.55, 1.84, distanceToEye) * (1.0 - smoothstep(23.0, 49.0, distanceToEye));
  if (fade <= 0.0 || view.z > -0.14) {
    return output;
  }
  let ray = toDrop / distanceToEye;
  var light = backlight(p, ray, mist) + glowAt(p) * (1.7 + 1.9 * abs(ray.z));
  if (!player) {
    let now = centre + f * (age * speed);
    let trans = clamp(dot(ray.xz, f), -1.0, 1.0);
    let beat = 1.0 / (1.0 + dot(p.xz - now, p.xz - now) * 0.18);
    light += mix(vec3f(0.412, 0.517, 0.663), vec3f(0.184, 0.046, 0.026), smoothstep(-0.43, 0.67, trans)) * beat;
  }
  #ifdef MIST
    let scale = mix(0.41, 1.0, breakup);
    let size = min(0.057 * distanceToEye, (0.031 + 0.138 * c + age * (0.88 + 0.996 * c)) * scale);
    if (fade < 0.03 || phase > 0.91) {
      return output;
    }
    var opacity = smoothstep(0.0, 0.028, age) * (1.0 - smoothstep(0.13, 0.96, phase));
    opacity *= wet * (select(select(0.167, 0.253, car), 0.202, player)) * fade;
    if (front) { opacity *= 0.53; }
    let local = corner.xy * vec2f(1.34, 0.944) * size;
    let screen = vec3f(local, 0.0) * uniform.matrix_view3;
    output.position = projectRelative(toDrop + screen);
    let surface = p + screen;
    output.curl = vec2f(surface.x + 0.144 * surface.z, surface.y * 1.23 + 0.085 * surface.z) + vec2f(0.283, -0.41) * uniform.weather.x;
    output.tint = vec4f(light * 0.69, opacity * smoothstep(-0.063, 0.068, p.y + screen.y));
  #else
    var v = wind + (initial - wind) * exp(-drag * age) + gravity * response;
    let carry = vec2f(sin(uniform.ridePose.z), -cos(uniform.ridePose.z)) * uniform.weather.y;
    v = vec3f(v.xz - (carry), v.y).xzy;
    let widthInWorld = 0.00073 + 0.00206 * seed.x * seed.x + 0.00068 * amount;
    let w = max(widthInWorld, distanceToEye * 0.00062);
    let shine = fract(seed.x * 484.0 + seed.y * 277.0);
    let radiance = light * (1.13 + 2.13 * shine * shine + 7.0 * smoothstep(0.93, 1.0, shine));
    var opacity = wet * fade * (widthInWorld / w) * (1.0 - smoothstep(0.29, 0.97, phase));
    opacity *= smoothstep(0.0, 0.026, p.y) * (select(1.88, 1.47, player));
    output.tint = vec4f(radiance, min(0.84, opacity));
    let motion = uniform.matrix_view3 * v;
    let slip = motion.xy - view.xy * (motion.z / view.z);
    let blur = smoothstep(0.947, 1.0, shine) * smoothstep(0.0, 2.0, 4.4 + view.z);
    let spread = w + min(-view.z * 0.016, 0.031 * blur);
    output.defocus = blur;
    output.tint.a *= w / spread;
    let streakLength = max(0.0, length(slip) * (0.00022 + 0.000398 * c) - spread);
    output.position = expose(view, slip, spread, streakLength);
  #endif
  return output;
}
`
