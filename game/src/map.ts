import {
  boom,
  columns,
  fenceX,
  fenceZ,
  headland,
  length,
  meadowCell,
  pipeZ,
  postSpacing,
  railEnd,
  railX,
  rows,
  taper,
  trailerX,
  width,
} from './simulation/field.ts'
import { pipeTime, taperedRules, type View } from './simulation/harvest.ts'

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
  ctx.translate(canvas.width / 2, canvas.height / 2)
  ctx.scale(2.42, 2.42)
  let version = 0,
    previous = -1,
    next = 0
  return (run: View) => {
    if (run.ticks > 0 && run.ticks < next && run.ticks >= next - 6) return
    next = run.ticks + 6
    ctx.clearRect(-48, -71, 96, 142)
    ctx.fillStyle = '#414e37'
    ctx.strokeStyle = '#abaf88'
    ctx.lineWidth = 0.64
    if (run.curved) {
      ctx.beginPath()
      for (let z = -railEnd; z <= railEnd; z += postSpacing) ctx.lineTo(railX(1, z), z)
      for (let z = railEnd; z >= -railEnd; z -= postSpacing) ctx.lineTo(railX(-1, z), z)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
    } else {
      ctx.fillRect(-fenceX, -fenceZ, 2 * fenceX, 2 * fenceZ)
      ctx.strokeRect(-fenceX, -fenceZ, 2 * fenceX, 2 * fenceZ)
    }
    if (run.version === taperedRules) {
      const x = width / 2 + headland,
        z = length / 2 + headland
      ctx.fillStyle = '#665038'
      ctx.beginPath()
      ctx.moveTo(-x, -z)
      ctx.lineTo(x - taper * (0.5 + z / length), -z)
      ctx.lineTo(x + (taper * headland) / length, z)
      ctx.lineTo(-x, z)
      ctx.closePath()
      ctx.fill()
    }
    if (previous !== run.cutCells || version !== run.version) {
      version = run.version
      for (let i = 0; i < run.mask.length; i++) {
        const cell = run.mask[i]
        if (cell === meadowCell) {
          data[4 * i + 3] = 0
          continue
        }
        const cut = cell === 255
        data[4 * i] = cut ? 35 : 255
        data[4 * i + 1] = cut ? 47 : 201
        data[4 * i + 2] = cut ? 36 : 92
        data[4 * i + 3] = 255
      }
      pixels.putImageData(image, 0, 0)
      previous = run.cutCells
    }
    ctx.drawImage(crop, -width / 2, -length / 2, width, length)
    ctx.fillStyle = '#fff7e6'
    ctx.fillRect(trailerX - 2, run.truckZ - 9, 4, 3.8)
    ctx.fillStyle = run.aligned ? '#bce991' : '#f57446'
    ctx.fillRect(trailerX - 2, run.truckZ - 4.5, 4, 9)
    if (run.targetTick) {
      ctx.strokeStyle = run.aligned ? '#bce991' : 'white'
      ctx.lineWidth = 1.1
      ctx.strokeRect(trailerX - 3, run.truckZ - 5.5, 6, 11)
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
