import { type AppBase, PIXELFORMAT_R8, Texture } from 'playcanvas'

// Height stamps share a single channel. The road lights the ribs and the film
// between them using the same view and reflection as the surrounding asphalt.
export function ironwork(app: AppBase) {
  const size = 384
  const stamp = document.createElement('canvas')
  stamp.width = size
  stamp.height = 2 * size
  const pen = stamp.getContext('2d', { willReadFrequently: true })
  if (!pen) throw new Error('Missing ironwork atlas')
  pen.fillStyle = '#111'
  pen.fillRect(0, 0, size, 2 * size)
  pen.translate(size / 2, size / 2)
  function disk(r: number, tone: string, x = 0, y = 0) {
    if (!pen) return
    pen.beginPath()
    pen.fillStyle = tone
    pen.arc(x, y, r, 0, Math.PI * 2)
    pen.fill()
  }
  disk(188, '#999')
  disk(181, '#565656')
  disk(177, '#b3b3b3')
  disk(168, '#111')
  disk(161, '#868686')
  pen.save()
  pen.clip()
  pen.strokeStyle = '#bbb'
  pen.lineWidth = 5
  for (let i = -9; i <= 9; i++)
    for (let j = -9; j <= 9; j++) {
      const x = i * 22,
        y = j * 22
      pen.beginPath()
      pen.moveTo(x - 7, y + 6)
      pen.lineTo(x, y - 6)
      pen.lineTo(x + 7, y + 6)
      pen.stroke()
    }
  pen.restore()
  disk(72, '#696969')
  disk(68, '#aaa')
  disk(61, '#737373')
  pen.fillStyle = '#c3c3c3'
  pen.textBaseline = 'middle'
  pen.textAlign = 'center'
  pen.font = 'bold 43px Tahoma, Thonburi, sans-serif'
  pen.fillText('กทม', 0, -2, 95)
  pen.font = 'bold 14px sans-serif'
  pen.fillText('B K K', 0, 29)
  for (let i = 0; i < 8; i++) {
    const x = 137 * Math.cos(i * 0.25 * Math.PI),
      y = 137 * Math.sin(i * 0.25 * Math.PI)
    disk(11, '#232323', x, y)
    disk(6, '#a5a5a5', x, y)
  }
  pen.translate(0, size)
  pen.fillStyle = '#999'
  pen.fillRect(-187, -187, 374, 374)
  pen.fillStyle = '#252525'
  pen.fillRect(-176, -176, 352, 352)
  pen.fillStyle = '#818181'
  pen.fillRect(-165, -165, 330, 330)
  for (let i = 0; i < 12; i++) {
    for (let j = 0; j < 2; j++) {
      pen.fillStyle = '#b9b9b9'
      pen.fillRect(j * 157 - 149, i * 26 - 156, 141, 21)
      pen.fillStyle = '#080808'
      pen.fillRect(j * 157 - 149, i * 26 - 152, 141, 18)
    }
  }
  const pixels = pen.getImageData(0, 0, size, 2 * size).data
  const values = new Uint8Array(size * size * 2)
  for (let i = 0; i < values.length; i++) values[i] = pixels[4 * i] ?? 0
  const texture = new Texture(app.graphicsDevice, {
    name: 'Municipal castings',
    format: PIXELFORMAT_R8,
    width: size,
    height: 2 * size,
    levels: [values],
    mipmaps: true,
  })
  app.on('destroy', () => texture.destroy())
  return texture
}

// Position the opening in the kerb and the grate on the asphalt from the same world coordinates.
export const gutters = `
fn gutterShift(x: f32) -> f32 {
  return select(21.7, 0.0, x < 0.0);
}
fn drainZ(road: vec2f) -> f32 {
  return centre(road.y + gutterShift(road.x) + 4.3, 17.1);
}
`

export const inlays =
  gutters +
  `
var drains: texture_2d<f32>;
var drainsSampler: sampler;
fn utility(road: vec2f, x: f32, d: f32, junction: f32, aa: f32) -> vec4f {
  let outlay = vec4f(0.0);
  if (d > 57.0 || abs(junction) < 28.0 || x > 12.16) { return outlay; }
  let shift = gutterShift(road.x);
  let row = floor((road.y + shift + 23.5) / 47.0);
  let r = hash(vec2f(row, shift));
  let lateral = select(select(10.91, 5.84, r > 0.33), 8.108, r > 0.64);
  let q = vec2f((x - lateral) * sign(road.x), centre(road.y + shift, 47.0) + r * 8.0 - 4.0);
  let gutter = vec2f(x - 11.698, drainZ(road));
  let gate = max(abs(gutter.x) * 1.51, abs(gutter.y));
  let grid = gate < 0.408;
  let edge = select(length(q) - 0.392, gate - 0.368, grid);
  if (edge > 0.05) { return outlay; }
  let mask = (1.0 - smoothstep(-aa, aa, edge)) * (1.0 - smoothstep(23.0, 56.0, d));
  var uv = select(q * vec2f(1.23, 0.615) + vec2f(0.5, 0.25), gutter * vec2f(1.94, 0.639) + vec2f(0.5, 0.75), grid);
  let level = clamp(log2(0.38 * d), 0.24, 5.1);
  let eps = exp2(level) * vec2f(0.0026, 0.0013);
  let h = textureSampleLevel(drains, drainsSampler, uv, level).r;
  let gradient = vec2f(textureSampleLevel(drains, drainsSampler, uv + vec2f(eps.x, 0.0), level).r, textureSampleLevel(drains, drainsSampler, uv + vec2f(0.0, eps.y), level).r) - h;
  return vec4f(gradient * vec2f(select(-1.0, -sign(road.x), grid), 1.0), h, mask);
}
`
