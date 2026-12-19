import type { Device } from '../input.ts'
import { time } from '../records.ts'
import { approachWidths, avenueParking, stationCoach } from '../simulation/approaches.ts'
import { angle } from '../simulation/articulation.ts'
import {
  type BusView,
  firstLanding,
  firstRearLanding,
  maximumDoorAngle,
  serviceSpeed,
  signalState,
  signalZ,
} from '../simulation/bus.ts'
import {
  approach,
  bay,
  boulevard,
  halfRoad,
  offset,
  pointAt,
  roadDistance,
  roadLength,
  shortWay,
  stopBox,
  stops,
  streets,
} from '../simulation/streets.ts'
import type { Text } from '../text.ts'

const position = { x: 0, z: 0, s: 0, h: 0, street: 0 }
export function metres(bus: BusView) {
  roadDistance(bus.x, bus.z, position)
  const target = bus.target
  const straight = Math.hypot(bus.x - target.x, bus.z - target.z)
  if (bus.missed || straight < 20) return straight
  if (bus.stop < 2 && position.street !== 0) return straight
  let remaining = target.s - position.s
  if (bus.stop >= 2 && position.street !== 3) {
    if (position.street === 0) remaining += roadLength(approach)
    remaining += roadLength(position.street === 2 ? boulevard : shortWay)
  }
  return Math.max(straight, remaining)
}

function cue(bus: BusView, t: Text) {
  const b = bus.body
  if (bus.finished) return ''
  if (bus.service === 'stopping') return t.stopping
  if (bus.service === 'boarding') {
    if (bus.stop === 3) return t.finalQueue
    if (bus.closeQueued) return t.queued
    return bus.passengers.remaining ? t.requestClose : t.depart
  }
  if (bus.service === 'rising') return t.refill
  if (bus.service === 'closing') return t.closing
  if (bus.service === 'opening') return bus.closeQueued ? t.queued : t.opening
  if (bus.service === 'lowered' && !bus.eligible) return t.edgeCloser
  if (bus.service === 'lowered' || bus.service === 'lowering') return bus.openQueued ? t.lowering : t.board
  if (!bus.aligned && bus.impact && bus.ticks - bus.impact < 190) {
    if (bus.redLight) return signalState(bus.ticks) === 'red' ? t.redLight : ''
    if (bus.obstruction) return t[bus.obstruction]
  }
  if (bus.missed) return t.missed
  if (bus.stop === 3 && bus.x > 485 && bus.x < bus.coach.x + (bus.revisedStops ? 2 : 14) && bus.z > 362)
    return t.parked
  if (bus.revisedStops && Math.abs(bus.side) < 11) {
    if (!bus.stop && bus.along < -20) return b.speed ? t.approachStop : t.driveAway
    if (bus.stop === 1 && bus.along > -58 && bus.along < -28) return t.bendExit
    if (bus.stop === 2 && bus.along > -80 && bus.along < -37) return t.passCars
    if (bus.along < firstRearLanding && bus.aligned === 1 && b.speed >= 0 && b.speed <= serviceSpeed)
      return t.rearApproach
  }
  if (Math.abs(bus.along) < 73 && Math.abs(bus.side) < 11 && bus.along < -18 && b.speed > 6)
    return t.approachStop
  if (Math.abs(bus.along) < 25 && Math.abs(bus.side) < 11) {
    if (!bus.aligned) {
      if (bus.along < firstLanding) return t.pullForward
      if (
        Math.abs(angle(b.h - bus.target.h)) > maximumDoorAngle &&
        Math.abs(angle(b.tail - bus.target.h)) > maximumDoorAngle
      )
        return t.straighten
      return t.platform
    }
    if (Math.abs(b.speed) > serviceSpeed || (b.speed && b.throttle)) return t.brakeBus
    if (bus.target.height > 0.18) return t.highStop
    return bus.eligible ? t.board : t.readyBus
  }
  if (bus.horn && bus.ticks - bus.horn < 260 && bus.reply < bus.horn) return t.answer
  if (bus.stop === 2 && bus.x < -37 && bus.z > -198 && bus.z < -151) return t.fork
  if (
    bus.stop === 3 &&
    Math.abs(bus.x - 535) < 14 &&
    bus.z < signalZ &&
    bus.z > signalZ - 64 &&
    signalState(bus.ticks) === 'red'
  )
    return t.redLight
  if (!b.speed && bus.stop > 0) return t.driveAway
  if (b.speed > 10) {
    const noseX = bus.x + Math.sin(b.h) * 8,
      noseZ = bus.z - Math.cos(b.h) * 8
    for (const path of streets)
      for (const p of path) {
        if (Math.abs(p.x - noseX) > 42 || Math.abs(p.z - noseZ) > 42) continue
        const ahead = (p.x - noseX) * Math.sin(b.h) - (p.z - noseZ) * Math.cos(b.h)
        if (
          ahead > 10 &&
          ahead < 38 &&
          Math.cos(p.h - b.h) < 0.83 &&
          Math.hypot(p.x - noseX, p.z - noseZ) < 40
        )
          return t.slow
      }
  }
  return ''
}

export function instruction(bus: BusView, t: Text, device: Device) {
  const tip = cue(bus, t)
  if (!tip || device === 'keyboard') return tip
  return tip.replace(/\b[QERWF]\b/g, (key) => {
    switch (key) {
      case 'Q':
        return device === 'pad' ? 'X' : t.kneel
      case 'E':
        return device === 'pad' ? 'A' : t.doors
      case 'W':
        return device === 'pad' ? 'RT' : '▲'
      case 'F':
        return device === 'pad' ? 'RB' : t.horn
      default:
        return device === 'pad' ? 'LB' : '↺'
    }
  })
}
export function navigation(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Route unavailable')
  const ctx = context
  const roads = new Path2D()
  for (const path of streets) {
    const first = path[0]
    if (first) roads.moveTo(first.x, first.z)
    for (const p of path) roads.lineTo(p.x, p.z)
  }
  const kerb = new Path2D()
  const revised = new Path2D()
  const carriageway = new Path2D()
  for (const path of streets) {
    for (const p of path) {
      const pos = offset(p, approachWidths.get(p) ?? halfRoad)
      if (!p.s) {
        revised.moveTo(pos.x, pos.z)
        carriageway.moveTo(pos.x, pos.z)
      } else {
        revised.lineTo(pos.x, pos.z)
        carriageway.lineTo(pos.x, pos.z)
      }
    }
    for (let i = path.length - 1; i >= 0; i--) {
      const p = path[i]
      if (!p) continue
      const pos = offset(p, -halfRoad)
      carriageway.lineTo(pos.x, pos.z)
    }
    carriageway.closePath()
    for (let i = 0; i < roadLength(path); i += 1) {
      const p = pointAt(path, i)
      const pos = offset(p, halfRoad + bay(p.x, p.z))
      if (!i) kerb.moveTo(pos.x, pos.z)
      else kerb.lineTo(pos.x, pos.z)
    }
  }
  function shape(x: number, z: number, h: number, w: number, l: number, forward: number, color: string) {
    ctx.save()
    ctx.translate(x, z)
    ctx.rotate(h)
    ctx.fillStyle = color
    ctx.fillRect(-w / 2, -forward - l, w, l)
    ctx.restore()
  }
  return (bus: BusView) => {
    const b = bus.body,
      t = bus.target
    const gap = Math.hypot(t.x - bus.x, t.z - bus.z)
    const scale = gap < 28 ? 10.3 : gap < 65 ? 4 : 1.88
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.save()
    ctx.translate(186, 267)
    ctx.scale(scale, scale)
    ctx.rotate(-b.h)
    ctx.translate(-bus.x, -bus.z)
    ctx.strokeStyle = '#4b6466'
    if (bus.revisedStops) {
      ctx.lineWidth = 2.2
      ctx.stroke(carriageway)
      ctx.fillStyle = '#203942'
      ctx.fill(carriageway)
    } else {
      ctx.lineWidth = 15
      ctx.stroke(roads)
      ctx.lineWidth = 12.8
      ctx.strokeStyle = '#203942'
      ctx.stroke(roads)
    }
    ctx.strokeStyle = '#597379'
    ctx.lineWidth = 0.32
    ctx.stroke(bus.revisedStops ? revised : kerb)
    ctx.lineWidth = scale < 3 ? 1.265 : 0.257
    ctx.strokeStyle = '#d3b87c'
    ctx.stroke(roads)
    const coach = bus.coach
    shape(
      coach.x,
      coach.z,
      coach.h,
      2 * stationCoach.width,
      2 * stationCoach.half,
      -stationCoach.half,
      '#adaca0',
    )
    if (bus.revisedStops) {
      for (const car of avenueParking)
        shape(car.x, car.z, car.h, 2 * car.width, 2 * car.half, -car.half, '#adaca0')
    }
    for (const car of bus.traffic)
      shape(car.x, car.z, car.h, car.width * 2, car.half * 2, -car.half, '#d57f5b')
    shape(
      535,
      signalZ,
      0,
      13,
      1,
      0,
      signalState(bus.ticks) === 'red'
        ? '#ff543b'
        : signalState(bus.ticks) === 'green'
          ? '#5dd4ab'
          : '#ffd070',
    )
    for (const p of stops) {
      const active = p.index === bus.stop
      const { width, start, end } = stopBox
      shape(
        p.kerb.x - width * 0.5 * Math.cos(p.h),
        p.kerb.z - width * 0.5 * Math.sin(p.h),
        p.h,
        width,
        end - start,
        start,
        active ? '#e7b45270' : '#a7b3b64c',
      )
      if (active) {
        shape(p.kerb.x, p.kerb.z, p.h, 1, end - start, start, '#ffcb64')
        for (const door of [1, 2])
          shape(
            p.kerb.x,
            p.kerb.z,
            p.h,
            1.66,
            2.8,
            door === 1 ? 7.6 : -4.4,
            bus.eligible & door ? '#74ffd2' : '#ffa446',
          )
      }
    }
    shape(bus.x, bus.z, b.tail, Math.max(2.55, 7 / scale), 7.55, -7.55, '#ff8561')
    shape(bus.x, bus.z, b.h, Math.max(2.55, 7 / scale), 10.45, 0, '#ffefe0')
    if (gap < 28) {
      for (const door of [1, 2]) {
        const front = door === 1
        const heading = front ? b.h : b.tail
        shape(
          bus.x + 1.275 * Math.cos(heading),
          bus.z + 1.275 * Math.sin(heading),
          heading,
          0.624,
          1.895,
          front ? 8.05 : -3.95,
          bus.eligible & door ? '#7bffb5' : bus.aligned & door ? '#ffcb64' : '#f26144',
        )
      }
    }
    ctx.restore()
    ctx.fillStyle = '#ffcb64'
    ctx.beginPath()
    ctx.moveTo(186, 267 - 10 * scale - 15)
    ctx.lineTo(176, 267 - 10 * scale - 1)
    ctx.lineTo(196, 267 - 10 * scale - 1)
    ctx.fill()
    const dx = t.x - bus.x,
      dz = t.z - bus.z
    const tx = 186 + scale * (dx * Math.cos(b.h) + dz * Math.sin(b.h))
    const ty = 267 + scale * (-dx * Math.sin(b.h) + dz * Math.cos(b.h))
    if (gap > 25 && gap < 118) {
      ctx.beginPath()
      ctx.arc(Math.max(19, Math.min(353, tx)), Math.max(19, Math.min(385, ty)), 13, 0, 2 * Math.PI)
      ctx.fill()
    }
    if (bus.stop && bus.ticks - (bus.splitTicks[bus.stop - 1] ?? 0) < 420) {
      ctx.fillStyle = 'white'
      ctx.font = 'bold 23px system-ui'
      ctx.textAlign = 'center'
      ctx.fillText(time(bus.splitTicks[bus.stop - 1] ?? 0), 186, 391)
    }
  }
}
