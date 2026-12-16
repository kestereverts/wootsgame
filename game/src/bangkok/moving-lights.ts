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

export const vehicleLights = `struct LightSample { radiance: vec3f, contact: f32, glitter: vec3f }

uniform fleetPosition: array<vec4f,${limit}>;
uniform fleetShape: array<vec4f,${limit}>;
const ledWhite: vec3f = vec3f(0.69, 0.85, 1.0);
const brakeRed: vec3f = vec3f(1.0, 0.017, 0.006);
fn movingLight(p: vec3f, n: vec3f, viewDir: vec3f, rough: f32) -> LightSample {
  var glitter = vec3f(0.0);
  var contactShade = 1.0;
  var radiance = vec3f(0.0);
  for (var i = 0;i<${limit};i++) {
    let a = uniform.fleetPosition[i];
    let b = uniform.fleetShape[i];
    let delta = p.xz - a.xy;
    if (abs(delta.y) > 22.0 || b.w < 0.001) { continue; }
    let f = vec2f(a.z, -a.w);
    let s = dot(delta, f);
    let lateral = dot(delta, vec2f(-f.y, f.x));
    let reach = abs(s) - b.x;
    let across = abs(lateral) - b.y;
    let power = b.w * (select(0.58, 1.0, b.y > 0.1));
    if (p.y < 0.01 && abs(s)<b.x + 1.81) {
      let car = b.y > 0.1;
      let axle = abs(abs(s) - b.x * 0.623);
      let shadowX = max(0.0, abs(lateral) - (select(0.069, 0.625, car)));
      let shadowS = max(0.0, abs(s) - b.x * 0.81);
      let body = exp(-shadowX * shadowX * (select(11.0, 4.8, car)) - shadowS * shadowS * 3.1);
      let tyres = exp(-across * across * (select(83.0, 26.0, car)) - axle * axle * 13.0);
      contactShade *= (1.0 - b.w * body * (select(0.59, 0.81, car))) * (1.0 - b.w * tyres * 0.93);
    }
    if (reach>-0.32) {
      let relative = vec2f(across, reach);
      let height = (select(0.91, 0.69, b.y > 0.1)) - p.y;
      let L = normalize(vec3f(-relative.x * sign(lateral) * a.w, height, relative.y * a.w * sign(s)));
      let NdotL = max(0.0, dot(n, L));
      let range = 1.0 / (1.0 + 0.18 * dot(relative, relative) + 0.41 * height * height);
      let fade = 1.0 - smoothstep(14.0, 21.0, reach);
      if (fade > 0.0 && NdotL > 0.0 && abs(across) < 3.4) {
        let hue = select(brakeRed * (0.314 + 0.83 * b.z), ledWhite, s > 0.0);
        let direct = highlight(n, viewDir, L, vec3f(0.029), clamp(rough, 0.187, 0.417), 0.18 * sqrt(range));
        let cone = 1.0 - smoothstep(1.48, 3.4, abs(across));
        glitter += hue * min(vec3f(2.0), direct * (select(2.61, 4.69, s > 0.0)) * cone * range * fade * power);
      }
      if (s > 0.0) {
        let aperture = 1.0 - smoothstep(0.48, 1.0, abs(across) / (0.68 + 0.46 * reach));
        let cutoff = smoothstep(-0.69, 0.13, height + 0.06 * reach);
        radiance += ledWhite * (fade * power * range * (0.23 + 1.42 * NdotL)) * (0.123 + 3.1 * aperture * cutoff);
      } else {
        radiance += brakeRed * (power * range * b.z * (0.18 + NdotL) * 1.47) * (1.0 - smoothstep(1.0, 6.0, reach));
      }
    }
  }
  return LightSample(radiance, contactShade, glitter);
}
`
