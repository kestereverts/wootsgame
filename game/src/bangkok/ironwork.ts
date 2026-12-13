import { type Application, PIXELFORMAT_R8, Texture } from 'playcanvas'

// Height stamps share a single channel. The road lights the ribs and the film
// between them using the same view and reflection as the surrounding asphalt.
export function ironwork(app: Application) {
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

export const inlays = `
uniform sampler2D drains;
vec4 utility(vec2 road,float x,float d,float junction,float aa){
  vec4 outlay=vec4(0.);
  if(d>57. || abs(junction)<28. || x>12.16)return outlay;
  float shift=road.x<0.?0.:21.7;
  float row=floor((road.y+shift+23.5)/47.);
  float r=hash(vec2(row,shift));
  float lateral=r>.64?8.108:r>.33?5.84:10.91;
  vec2 q=vec2((x-lateral)*sign(road.x),centre(road.y+shift,47.)+r*8.-4.);
  vec2 gutter=vec2(x-11.698,centre(road.y+shift+4.3,17.1));
  float gate=max(abs(gutter.x)*1.51,abs(gutter.y));
  bool grid=gate<.408;
  float edge=grid?gate-.368:length(q)-.392;
  if(edge>.05)return outlay;
  float mask=(1.-smoothstep(-aa,aa,edge))*(1.-smoothstep(23.,56.,d));
  vec2 uv=grid?gutter*vec2(1.94,.639)+vec2(.5,.75):q*vec2(1.23,.615)+vec2(.5,.25);
  float level=clamp(log2(.38*d),.24,5.1);
  vec2 eps=exp2(level)*vec2(.0026,.0013);
  float h=texture2DLod(drains,uv,level).r;
  vec2 gradient=vec2(texture2DLod(drains,uv+vec2(eps.x,0.),level).r,texture2DLod(drains,uv+vec2(0.,eps.y),level).r)-h;
  return vec4(gradient*vec2(grid?-sign(road.x):-1.,1.),h,mask);
}
`
