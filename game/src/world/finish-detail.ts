import { ADDRESS_REPEAT, type AppBase, PIXELFORMAT_RGBA8, Texture } from 'playcanvas'
import { speedrunSeed, stream } from '../simulation/random.ts'

// One periodic height field. RG store its slopes, B the relief and A the
// chopped husks caught in recesses. All four channels filter together.
export function finishDetail(app: AppBase) {
  const size = 256
  const mask = size - 1
  const random = stream(speedrunSeed, 'Rolled and moulded finishes')
  const bytes = new Uint8Array(size * size * 4)
  const at = (x: number, y: number) => 4 * ((x & mask) + size * (y & mask))
  const sample = (x: number, y: number) => bytes[at(x, y) + 2] ?? 0
  for (let i = 2; i < bytes.length; i += 4) bytes[i] = random() * 256
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = at(x, y)
      bytes[i] = 128 + (sample(x - 1, y) - sample(x + 1, y)) * 0.49
      bytes[i + 1] = 128 + (sample(x, y - 1) - sample(x, y + 1)) * 0.49
    }
  }
  for (let i = 0; i < 235; i++) {
    const x = random() * size
    const y = random() * size
    const angle = random() * Math.PI
    const dx = Math.cos(angle)
    const dy = Math.sin(angle)
    const length = 2 + random() * 8
    for (let j = 0; j < length; j++) {
      const tone = 136 + 116 * Math.sin((Math.PI * j) / length)
      bytes[at(x + j * dx, y + j * dy) + 3] = tone
      bytes[at(x + j * dx - dy, y + j * dy + dx) + 3] = tone * 0.78
    }
  }
  const texture = new Texture(app.graphicsDevice, {
    name: 'Rolled finishes and chaff',
    width: size,
    height: size,
    format: PIXELFORMAT_RGBA8,
    levels: [bytes],
    mipmaps: true,
    addressU: ADDRESS_REPEAT,
    addressV: ADDRESS_REPEAT,
    anisotropy: 4,
  })
  app.on('destroy', () => texture.destroy())
  return texture
}

// The packed machines have no UVs or tangents. Use the same projection for
// detail and its derivatives, with the sign taken from the target's winding.
export const panelFrame = `
struct PanelFrame {
  uv: vec2f,
  u: vec3f,
  v: vec3f,
}
fn panelFrame(local: vec3f, world: vec3f, n: vec3f) -> PanelFrame {
  let dx = dpdx(local);
  let dy = dpdy(local);
  let face = abs(cross(dx, dy));
  let top = face.y > max(face.x, face.z);
  let end = face.z > face.x;
  let uv = select(select(local.zy, local.xy, end), local.xz, top);
  let du = select(select(dx.zy, dx.xy, end), dx.xz, top);
  let dv = select(select(dy.zy, dy.xy, end), dy.xz, top);
  let x = dpdx(world);
  let y = dpdy(world);
  let a = cross(y, n);
  let b = cross(n, x);
  let u = a * du.x + b * dv.x;
  let v = a * du.y + b * dv.y;
  let scale = sign(dot(x, a)) * inverseSqrt(max(1.e-16, max(dot(u, u), dot(v, v))));
  return PanelFrame(uv, u * scale, v * scale);
}
fn detailNormal(n: vec3f, frame: PanelFrame, slope: vec2f) -> vec3f {
  return normalize(n + frame.u * slope.x + frame.v * slope.y);
}
`
