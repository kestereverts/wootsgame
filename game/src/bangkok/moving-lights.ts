import * as vehicle from './vehicle-light.generated.ts'

export const vehicleLights = `struct LightSample { radiance: vec3f, contact: f32, glitter: vec3f }

const ledWhite: vec3f = vec3f(0.69, 0.85, 1.0);
const brakeRed: vec3f = vec3f(1.0, 0.017, 0.006);
fn movingLight(p: vec3f, n: vec3f, viewDir: vec3f, rough: f32) -> LightSample {
  var glitter = vec3f(0.0);
  var contactShade = 1.0;
  var radiance = vec3f(0.0);
  let mask = cellLights(p).xy;
  let yFade = 1.0-smoothstep(4.0,8.0,p.y);
  for (var k = 0u; k < 2u; k++) {
    var bits = mask[k];
    while (bits != 0u) {
      let i = ${vehicle.start}u + ${vehicle.stride}u * (32u*k + firstTrailingBit(bits));
      bits &= bits - 1u;
      let b = emitters[i+${vehicle.lamps}u];
      if (b.${vehicle.lampsPower} < 0.001) { continue; }
      let a = emitters[i+${vehicle.place}u];
      let delta = p.xz - a.${vehicle.placeX}${vehicle.placeZ};
      let f = vec2f(a.${vehicle.placeHeadingX}, -a.${vehicle.placeHeadingS});
      let side = vec2f(a.${vehicle.placeHeadingS}, a.${vehicle.placeHeadingX});
      let s = dot(delta, f);
      let lateral = dot(delta, side);
      let reach = abs(s) - b.${vehicle.lampsHalfLength};
      let across = abs(lateral) - b.${vehicle.lampsOffset};
      if (across >= 5.1 || reach >= 21.0) { continue; }
      let car = b.${vehicle.lampsOffset} > 0.1;
      if (p.y < 0.01 && reach < 1.81 && across < 2.2) {
        let axle = abs(abs(s) - b.${vehicle.lampsHalfLength} * 0.623);
        let shadowX = max(0.0, abs(lateral) - select(0.069, 0.625, car));
        let shadowS = max(0.0, abs(s) - b.${vehicle.lampsHalfLength} * 0.81);
        let body = exp(-shadowX * shadowX * select(11.0, 4.8, car) - shadowS * shadowS * 3.1);
        let tyres = exp(-across * across * select(83.0, 26.0, car) - axle * axle * 13.0);
        contactShade *= (1.0 - b.${vehicle.lampsPower} * body * select(0.59, 0.81, car)) * (1.0 - b.${vehicle.lampsPower} * tyres * 0.93);
      }
      let power = b.${vehicle.lampsPower} * select(0.58, 1.0, car) * (1.0-smoothstep(3.4,5.1,abs(across))) * yFade;
      if (car && across < 4.1 && reach < 3.9 && p.y < 3.6) {
        let body = emitters[i+${vehicle.body}u];
        let flank = abs(lateral)-body.${vehicle.bodyWidth};
        if (flank > 0.03) {
          let edge = -flank*sign(lateral)*side - max(reach,0.0)*sign(s)*f;
          let card = vec3f(edge.x,0.87-p.y,edge.y);
          let range = dot(card,card);
          let wrap = dot(n,card);
          if (range < 13.0 && wrap > 0.0) {
            let attenuation = smoothstep(0.03,0.49,flank)*(1.0-smoothstep(3.0,13.0,range));
            let paint = unpack4x8unorm(u32(body.${vehicle.bodyPaint})).zyx;
            let incident = glowAt(p+card) + 0.27*overhead(p+card);
            radiance += incident*paint*paint*(0.54*wrap*inverseSqrt(0.32 + range)*attenuation*power/(1.0+0.46*range));
          }
        }
      }
      if (reach > -0.32 && (s > 0.0 || reach < 6.0 || abs(across) < 3.4)) {
        let relative = vec2f(across, reach);
        let height = select(0.91, 0.69, car) - p.y;
        let offset = -across * sign(lateral) * side - reach * sign(s) * f;
        let L = normalize(vec3f(offset.x,height,offset.y));
        let NdotL = max(0.0, dot(n, L));
        let range = 1.0 / (1.0 + 0.18 * dot(relative, relative) + 0.41 * height * height);
        let fade = 1.0 - smoothstep(14.0, 21.0, reach);
        if (NdotL > 0.0 && abs(across) < 3.4) {
          let hue = select(brakeRed * (0.314 + 0.83 * b.${vehicle.lampsBrake}), ledWhite, s > 0.0);
          let direct = highlight(n, viewDir, L, vec3f(0.029), clamp(rough, 0.187, 0.417), 0.18 * sqrt(range));
          let cone = 1.0 - smoothstep(1.48, 3.4, abs(across));
          glitter += hue * min(vec3f(2.0), direct * select(2.61, 4.69, s > 0.0) * cone * range * fade * power);
        }
        if (s > 0.0) {
          let aperture = 1.0 - smoothstep(0.48, 1.0, abs(across) / (0.68 + 0.46 * reach));
          let cutoff = smoothstep(-0.69, 0.13, height + 0.06 * reach);
          radiance += ledWhite * (fade * power * range * (0.23 + 1.42 * NdotL)) * (0.123 + 3.1 * aperture * cutoff);
        } else if (reach < 6.0) {
          radiance += brakeRed * (power * range * b.${vehicle.lampsBrake} * (0.18 + NdotL) * 1.47) * (1.0 - smoothstep(1.0, 6.0, reach));
        }
      }
    }
  }
  return LightSample(radiance, contactShade, glitter);
}
`
