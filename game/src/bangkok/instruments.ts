import type { Device } from '../input.ts'
import {
  block,
  bridgeEnd,
  bridgeStart,
  finishLine,
  halfMedian,
  junctionHalf,
  kerb,
  laneWidth,
} from '../simulation/avenue.ts'
import { nightRules, type RideView, railStop } from '../simulation/bangkok.ts'
import { hz } from '../simulation/harvest.ts'
import type { Text } from '../text.ts'

export function guidance(run: RideView, t: Text, watching: boolean, device: Device) {
  const track = run.nextCrossing
  const gap = track ? track.s - run.s - railStop : Infinity
  if (track && gap < 315 && gap >= -0.1 && track.lights) {
    const braking = run.bike.speed ** 2 / 16 + run.bike.speed * 0.52
    if (track.blocked && gap < 18 && run.bike.speed < 4) return t.hold
    return `${gap < braking + 18 ? t.gate : t.crossings} · ${Math.max(0, Math.round(gap))} m`
  }
  if (track && !track.lights && gap < 11 && gap > 0 && run.bike.speed < 5) return t.go
  if (run.x > halfMedian) return t.incoming
  if (watching) return ''
  if (run.bike.speed < -0.5) return t.backing
  if (run.impact && run.ticks - run.impact < 4 * hz) {
    if (run.bike.speed < 1 && run.cause !== 'barrier' && run.cause !== 'train')
      return device === 'pad' ? t.backUpPad : device === 'touch' ? t.backUpTouch : t.backUp
    if (run.ticks - run.impact < hz) return t.collision
  }
  if (run.s > finishLine - 245) return t.chicken
  if (run.ticks < hz * 3) return t.nightStart
  return ''
}

export function radar(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Missing traffic display')
  const road = ctx
  const px = 9.6,
    ahead = 1.72,
    centre = canvas.width / 2,
    bottom = canvas.height - 36
  const edge = kerb * px
  const broken = [10, 12]
  const solid: number[] = []
  return (run: RideView) => {
    road.clearRect(0, 0, canvas.width, canvas.height)
    road.fillStyle = '#21334c'
    road.fillRect(centre - edge, 0, edge * 2, canvas.height)
    road.beginPath()
    for (const dir of [-1, 1]) {
      const x = centre + dir * edge
      road.moveTo(x, 0)
      road.lineTo(x, canvas.height)
    }
    road.lineWidth = 2
    road.strokeStyle = '#657598'
    road.stroke()
    road.setLineDash(broken)
    road.lineDashOffset = -run.s * ahead
    road.beginPath()
    for (let i = -2; i <= 2; i++) {
      if (!i) continue
      const x = centre + Math.sign(i) * px * (halfMedian + laneWidth * Math.abs(i))
      road.moveTo(x, 0)
      road.lineTo(x, canvas.height)
    }
    road.strokeStyle = '#526687'
    road.stroke()
    road.setLineDash(solid)
    road.fillStyle = '#586283'
    for (let i = Math.floor(run.s / block) - 1; i <= Math.floor(run.s / block) + 1; i++) {
      const opening = bottom - (block * (i + 0.5) - run.s) * ahead
      const reach =
        (i + 0.5) * block > bridgeStart && (i + 0.5) * block < bridgeEnd ? -junctionHalf : junctionHalf
      road.fillRect(
        centre - halfMedian * px,
        opening + reach * ahead,
        2 * halfMedian * px,
        (block - junctionHalf - reach) * ahead,
      )
    }
    for (const train of run.crossings) {
      const y = bottom - (train.s - run.s) * ahead
      road.fillStyle = train.lights ? '#ff5362' : '#93afc9'
      road.fillRect(0, y - 3, canvas.width, 6)
    }
    for (const v of run.traffic) {
      const y = bottom - (v.s - run.s) * ahead
      if (y < -10 || y > canvas.height + 10) continue
      road.fillStyle =
        v.direction < 0 ? '#99bddb' : v.brake ? '#ff596a' : v.shape === 'scooter' ? '#ff90d2' : '#ffe6ad'
      road.fillRect(
        centre + (v.x - v.width) * px,
        y - v.half * ahead,
        2 * v.width * px,
        Math.max(7, v.half * 2 * ahead),
      )
    }
    const x = centre + run.x * px
    road.save()
    road.translate(x, bottom)
    if (run.version === nightRules) road.rotate(run.bike.heading)
    road.fillStyle = '#67fff9'
    road.beginPath()
    road.moveTo(0, -19)
    road.lineTo(12, 9)
    road.lineTo(0, 5)
    road.lineTo(-12, 9)
    road.closePath()
    road.lineWidth = 4
    road.strokeStyle = '#09162b'
    road.stroke()
    road.fill()
    road.restore()
  }
}
