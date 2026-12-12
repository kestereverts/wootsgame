import {
  boom,
  columns,
  fenceX,
  fenceZ,
  length,
  pipeZ,
  rows,
  trailerX,
  trailerZ,
  width,
} from './simulation/field.ts'
import { pipeTime, type View } from './simulation/harvest.ts'

export function fieldMap(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Missing map')
  const crop = document.createElement('canvas')
  crop.width = columns
  crop.height = rows
  const pixels = crop.getContext('2d')
  if (!pixels) throw new Error('Missing map texture')
  const image = pixels.createImageData(columns, rows)
  const data = image.data
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 255
    data[i + 1] = 201
    data[i + 2] = 92
    data[i + 3] = 255
  }
  ctx.translate(canvas.width / 2, canvas.height / 2)
  ctx.scale(2.42, 2.42)
  let previous = -1,
    next = 0
  return (run: View) => {
    if (run.ticks > 0 && run.ticks < next && run.ticks >= next - 6) return
    next = run.ticks + 6
    ctx.clearRect(-48, -71, 96, 142)
    ctx.fillStyle = '#414e37'
    ctx.strokeStyle = '#abaf88'
    ctx.lineWidth = 0.64
    ctx.fillRect(-fenceX, -fenceZ, 2 * fenceX, 2 * fenceZ)
    ctx.strokeRect(-fenceX, -fenceZ, 2 * fenceX, 2 * fenceZ)
    ctx.fillStyle = '#232f24'
    ctx.fillRect(-width / 2, -length / 2, width, length)
    if (previous !== run.cutCells) {
      for (let i = 0; i < run.mask.length; i++) data[4 * i + 3] = run.mask[i] ? 0 : 255
      pixels.putImageData(image, 0, 0)
      previous = run.cutCells
    }
    ctx.drawImage(crop, -width / 2, -length / 2, width, length)
    ctx.fillStyle = '#fff7e6'
    ctx.fillRect(trailerX - 2, trailerZ - 9, 4, 3.8)
    ctx.fillStyle = run.aligned ? '#bce991' : '#f57446'
    ctx.fillRect(trailerX - 2, trailerZ - 4.5, 4, 9)
    if (run.targetTick) {
      ctx.strokeStyle = run.aligned ? '#bce991' : 'white'
      ctx.lineWidth = 1.1
      ctx.strokeRect(trailerX - 3, trailerZ - 5.5, 6, 11)
    }
    ctx.save()
    ctx.translate(run.x, run.z)
    ctx.rotate(run.heading)
    ctx.fillStyle = '#15231f'
    ctx.fillRect(-3, -3, 6, 9)
    ctx.fillStyle = '#fff'
    ctx.fillRect(-2, -2.5, 4, 7)
    ctx.fillStyle = run.headerDown ? '#9aeac4' : '#fff'
    ctx.fillRect(-5, -4.5, 10, 1.9)
    ctx.beginPath()
    ctx.moveTo(0, -10)
    ctx.lineTo(-2.2, -6.1)
    ctx.lineTo(2.2, -6.1)
    ctx.fill()
    if (run.pipeOut || run.targetTick) {
      ctx.strokeStyle = run.aligned ? '#bce991' : '#fff'
      ctx.lineWidth = 1.2
      ctx.beginPath()
      ctx.moveTo(-1.39, pipeZ)
      const angle = ((run.pipe / pipeTime) * Math.PI) / 2
      ctx.lineTo(-1.39 - 5.41 * Math.sin(angle), pipeZ + 5.41 * Math.cos(angle))
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(-boom, pipeZ, 1.7, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.restore()
  }
}
