import type { Page } from 'playwright-core'
import { lines } from '../../src/shaders/filtering.ts'
import { directions, painted, radiance } from '../../src/shaders/numerics.ts'

/** Resolve the #ifndef/#define/#endif guards PlayCanvas's preprocessor applies to chunks. */
export function resolveGuards(code: string) {
  const defined = new Set<string>()
  const skipping: boolean[] = []
  const out: string[] = []
  for (const line of code.split('\n')) {
    const directive = /^\s*#(ifndef|define|endif)\s*(\w*)/.exec(line)
    if (!directive) {
      if (!skipping.includes(true)) out.push(line)
      continue
    }
    const [, kind, name = ''] = directive
    if (kind === 'ifndef') skipping.push(defined.has(name))
    else if (kind === 'endif') skipping.pop()
    else if (!skipping.includes(true)) defined.add(name)
  }
  return out.join('\n')
}

/** Every library function behind one compute entry point, as the gates and GPU tests see it. */
export function libraryModule() {
  return resolveGuards(`${painted}${radiance}${directions}${lines}${lines}
struct Case { a: vec4f, b: vec4f }
@group(0) @binding(0) var<storage, read> cases: array<Case>;
@group(0) @binding(1) var<storage, read_write> results: array<vec4f>;

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x;
  if (i >= arrayLength(&cases)) { return; }
  let c = cases[i];
  let kind = u32(c.b.w);
  var r = vec4f(0.0);
  if (kind == 0u) {
    r.x = lineCoverage(c.a.x, c.a.y, c.a.z);
  } else if (kind == 1u) {
    r.x = gridCoverage(c.a.xy, c.b.xy, c.a.zw);
  } else if (kind == 2u) {
    r = vec4f(painted3(c.a.xyz), painted(c.a.w));
  } else if (kind == 3u) {
    r = vec4f(radiance(c.a.xyz), 0.0);
  } else if (kind == 5u) {
    // The Bangkok bike: painted occlusion feeds sqrt (ducatij.ts).
    let pigment = painted4(c.a);
    r = vec4f(pigment.rgb, 0.085 + 0.915 * sqrt(pigment.a));
  } else {
    r = vec4f(normalizeOr(c.a.xyz, c.b.xyz), 0.0);
  }
  results[i] = r;
}
`)
}

/** The ideal coverage of centred lines of period 1, integrated numerically over a box footprint. */
export function referenceCoverage(x: number, width: number, footprint: number, samples = 4096) {
  const w = Math.min(1, Math.max(0, width))
  const inside = (t: number) => w >= 1 || Math.abs(t - Math.round(t)) < w / 2
  const f = Math.abs(footprint)
  if (f < 1e-6) return Number(inside(x))
  let sum = 0
  for (let i = 0; i < samples; i++) sum += Number(inside(x - f / 2 + ((i + 0.5) / samples) * f))
  return sum / samples
}

/** A blank secure page on the preview origin. Vite would otherwise serve the game for any path. */
export async function openBlank(page: Page, url: string) {
  const blank = `${url}gpu-test-blank.html`
  await page.route(blank, (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>GPU test</title>' }),
  )
  await page.goto(blank)
}
