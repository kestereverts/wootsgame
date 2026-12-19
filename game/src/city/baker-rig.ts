import { type Mat4, Vec3 } from 'playcanvas'
import { angle } from '../simulation/articulation.ts'
import type { BusView } from '../simulation/bus.ts'
import { hz } from '../simulation/harvest.ts'
import { rearDoor } from '../simulation/passengers.ts'
import { elevation, smooth, stops } from '../simulation/streets.ts'
import { BakerSteps, type Footprint, type Rider } from './baker-steps.ts'
import type { Contacts } from './contact.ts'
import type { fleet } from './fleet.ts'

type Rig = Pick<Awaited<ReturnType<typeof fleet>>, 'front' | 'back'>
const clamp = (x: number, limit = 1) => Math.max(-limit, Math.min(limit, x))
const mix = (a: number, b: number, t: number) => a + (b - a) * t

export class Frame {
  readonly origin = new Vec3()
  readonly right = new Vec3()
  readonly up = new Vec3()
  readonly back = new Vec3()

  orient(h: number, pitch = 0, roll = 0) {
    const c = Math.cos(h),
      s = Math.sin(h)
    const p = Math.cos(pitch),
      q = Math.sin(pitch)
    const u = Math.cos(roll),
      v = Math.sin(roll)
    this.right.set(c * u - s * q * v, p * v, s * u + c * q * v)
    this.up.set(-c * v - s * q * u, p * u, -s * v + c * q * u)
    this.back.set(-s * p, -q, c * p)
  }

  point(out: Vec3, x: number, y: number, z: number) {
    return out.copy(this.origin).addScaled(this.right, x).addScaled(this.up, y).addScaled(this.back, z)
  }

  transform(m: Mat4) {
    m.transformPoint(this.origin, this.origin)
    m.transformVector(this.right, this.right)
    m.transformVector(this.up, this.up)
    m.transformVector(this.back, this.back)
  }

  blend(a: Frame, b: Frame, t: number) {
    this.origin.lerp(a.origin, b.origin, t)
    this.up.lerp(a.up, b.up, t).normalize()
    this.back.lerp(a.back, b.back, t)
    this.right.cross(this.up, this.back).normalize()
    this.back.cross(this.right, this.up)
  }
}

class Foot {
  readonly sole = new Frame()
  readonly ankle = new Vec3()
  readonly centre = new Vec3()
  readonly thigh = new Frame()
  readonly calf = new Frame()
  private readonly from = new Frame()
  private readonly to = new Frame()
  private readonly edge = new Frame()
  private readonly tilt = new Vec3()
  heading = 0
  stride = 0
  swing = 0
  floor = 0
  rear = 0
  aboard = 0

  private anchor(out: Frame, mark: Footprint, stop: (typeof stops)[number], rig: Rig) {
    const { x, z, h, support } = mark
    if (support === 'pavement' || support === 'road') {
      const c = Math.cos(stop.h),
        s = Math.sin(stop.h)
      const px = stop.kerb.x + c * x - s * z,
        pz = stop.kerb.z + s * x + c * z
      const tile = Math.min(Math.abs(z + 9), Math.abs(z - 3)) < 1.07
      const pavement = stop.height + (tile && x < 0.68 ? 0.008 : 0)
      const road = tile && x > -0.23 ? 0.026 : 0
      out.origin.set(px, elevation(px, pz) + (support === 'road' ? road : pavement), pz)
      out.orient(stop.h + h)
      return
    }
    const front = rig.front.getWorldTransform(),
      rear = rig.back.getWorldTransform()
    out.orient(h)
    if (Math.abs(z) < 0.8) {
      // The bellows floor spans the two moving end plates, including during a kneel.
      const y = Math.abs(z) < 0.15 ? 0.0095 : 0.002
      out.origin.set(x, y, -0.8)
      out.transform(front)
      this.edge.orient(h)
      this.edge.origin.set(x, y, 0.8)
      this.edge.transform(rear)
      out.blend(out, this.edge, (z + 0.8) / 1.6)
    } else {
      out.origin.set(x, support === 'sill' ? 0.0025 : 0, z)
      out.transform(z < 0 ? front : rear)
    }
  }

  place(path: BakerSteps, side: number, rig: Rig, shadows: Contacts) {
    const t = path.time
    let current: Footprint | undefined, next: Footprint | undefined
    for (const print of path.prints) {
      if (print.side !== side) continue
      if (print.at > t) {
        next = print
        break
      }
      current = print
    }
    if (!current) throw new Error('Missing starting footprint')
    const stop = path.leaving ? stops[1] : stops[0]
    const from = this.from,
      to = this.to
    this.anchor(from, current, stop, rig)
    const target = next && t >= next.lift - 5 ? next : current
    const moving = target !== current
    const f = moving ? Math.max(0, (t - target.lift) / (target.at - target.lift)) : 0
    const u = smooth(f)
    const travel = moving ? (t - target.lift + 5) / (target.at - target.lift + 5) : 0
    const p = mix(travel, smooth(travel), 0.29)
    const arc = Math.sin(f * Math.PI)
    const end = moving ? to : from
    if (moving) this.anchor(to, target, stop, rig)
    const dy = end.origin.y - from.origin.y
    const fall = dy < -0.04 ? smooth((f - 0.64) / 0.36) : dy > 0.04 ? smooth(f / 0.36) : u
    const lift = arc * (0.063 + 0.146 * Math.abs(dy))
    const rock = -0.24 * Math.sin(2 * Math.PI * f)
    const shoe = this.sole
    shoe.blend(from, end, u)
    shoe.origin.y = from.origin.y + dy * fall + lift + 0.141 * Math.abs(Math.sin(rock))
    this.tilt.copy(shoe.up)
    shoe.up.mulScalar(Math.cos(rock)).addScaled(shoe.back, Math.sin(rock))
    shoe.back.mulScalar(Math.cos(rock)).addScaled(this.tilt, -Math.sin(rock))
    shoe.point(this.ankle, 0, 0.084, 0.044)
    this.centre.lerp(from.origin, end.origin, p)
    this.rear = mix(Number(current.z > 0), Number(target.z > 0), p)
    this.aboard = mix(Number(onboard(current)), Number(onboard(target)), p)
    const yaw = Math.atan2(from.right.z, from.right.x)
    this.heading = yaw + angle(Math.atan2(end.right.z, end.right.x) - yaw) * smooth(travel)
    this.floor = mix(from.origin.y, end.origin.y, p)
    this.swing = arc
    this.stride =
      (this.ankle.z - this.centre.z) * Math.cos(this.heading) -
      (this.ankle.x - this.centre.x) * Math.sin(this.heading)

    const beneath = f < 0.5 ? from : end
    const n = beneath.up,
      base = beneath.origin
    const plane = base.y + ((base.x - shoe.origin.x) * n.x + (base.z - shoe.origin.z) * n.z) / n.y
    const height = Math.abs(shoe.origin.y - plane)
    const crossing = current.support !== target.support
    const fade = 1 - smooth(Math.max(height / 0.119, crossing ? arc * 1.68 : 0))
    if (fade > 0)
      shadows.place(
        shoe.origin.x,
        plane + 0.004,
        shoe.origin.z,
        Math.atan2(shoe.right.z, shoe.right.x),
        0.111 + height * 0.32,
        0.208 + height * 0.32,
        fade * 0.84,
        beneath.up,
      )
  }
}

function onboard(p: Footprint) {
  return p.support === 'floor' || p.support === 'sill'
}

class Arm {
  readonly sleeve = new Frame()
  readonly forearm = new Frame()
  readonly palm = new Frame()
  readonly wrist = new Vec3()
  readonly fingers = [new Frame(), new Frame(), new Frame()]
  readonly thumb = new Frame()
}

export const thigh = 0.435,
  shin = 0.415,
  sleeve = 0.298,
  forearm = 0.259

export class BakerRig {
  readonly path = new BakerSteps()
  readonly pelvis = new Frame()
  readonly coat = new Frame()
  readonly head = new Frame()
  readonly apron = new Frame()
  readonly left = new Foot()
  readonly right = new Foot()
  readonly carry = new Arm()
  readonly free = new Arm()
  readonly rail = new Frame()
  private readonly reach = new Vec3()
  private readonly bend = new Vec3()
  private readonly axis = new Vec3()
  private readonly direction = new Vec3()
  private readonly relaxed = new Frame()
  private readonly weight = new Vec3()
  grip = 0
  blink = 0
  sit = 0
  flinch = 0

  // Two links share the same hinge axis. The bend pole chooses the knee or elbow side.
  private solve(upper: Frame, lower: Frame, end: Vec3, a: number, b: number, elbow: boolean) {
    const start = upper.origin
    const d = this.direction.sub2(end, start)
    const length = Math.max(0.001, d.length())
    d.mulScalar(1 / length)
    const x = (length * length + a * a - b * b) / (2 * length)
    const pole = this.axis.cross(d, this.bend).normalize()
    const offset = this.bend.cross(pole, d)
    lower.origin
      .copy(start)
      .addScaled(d, x)
      .addScaled(offset, Math.sqrt(Math.max(0, a * a - x * x)))
    if (elbow) pole.mulScalar(-1)
    upper.right.copy(pole)
    lower.right.copy(pole)
    upper.up.sub2(start, lower.origin).normalize()
    lower.up.sub2(lower.origin, end).normalize()
    upper.back.cross(pole, upper.up)
    lower.back.cross(pole, lower.up)
  }

  private leg(foot: Foot, side: number) {
    this.pelvis.point(foot.thigh.origin, side * 0.094, 0, 0)
    this.bend
      .copy(this.pelvis.back)
      .mulScalar(-1)
      .addScaled(this.pelvis.right, side * 0.137)
    this.solve(foot.thigh, foot.calf, foot.ankle, thigh, shin, false)
  }

  private reachLimit(foot: Foot, side: number) {
    const hip = this.pelvis.point(this.reach, side * 0.094, 0, 0)
    const end = foot.ankle
    const vertical = (thigh + shin - 0.003) ** 2 - (hip.x - end.x) ** 2 - (hip.z - end.z) ** 2
    return end.y + Math.sqrt(Math.max(0, vertical)) - (hip.y - this.pelvis.origin.y)
  }

  private arm(arm: Arm, side: number) {
    this.coat.point(arm.sleeve.origin, side * 0.194, 0.429, 0.003)
    this.bend
      .copy(this.coat.back)
      .mulScalar(0.61)
      .addScaled(this.coat.up, -1.03)
      .addScaled(this.coat.right, side * 0.51)
    this.solve(arm.sleeve, arm.forearm, arm.wrist, sleeve, forearm, true)
  }

  private hands(rig: Rig, yaw: number, swing: number, fold: number, turn: number, tuck: number) {
    const { carry, free, coat, apron, rail, relaxed, grip, sit, flinch } = this
    const lift = 0.038 * fold + 0.051 * flinch + 0.103 * tuck
    coat.point(
      carry.wrist,
      -0.018 + 0.035 * fold - 0.073 * tuck,
      0.18 + lift - 0.063 * sit,
      -0.27 - 0.036 * sit + 0.104 * tuck,
    )
    this.arm(carry, -1)
    carry.palm.orient(yaw + 1.07 + 0.54 * tuck, 0.109 + fold * 0.18 + 0.31 * tuck, -0.17)
    carry.palm.origin.copy(carry.wrist)
    apron.orient(
      yaw + 0.26,
      0.045 + 0.67 * sit - 0.173 * flinch + 0.056 * swing - 0.193 * tuck,
      0.058 - 0.092 * fold,
    )
    apron.origin.lerp(carry.forearm.origin, carry.wrist, 0.58)
    apron.origin.y += 0.054

    const x = mix(0.264 + 0.028 * swing, 0.189, sit)
    coat.point(
      relaxed.origin,
      x,
      mix(-0.109 + 0.025 * Math.abs(swing), 0.098, sit),
      mix(-0.067 - 0.169 * swing, -0.331, sit),
    )
    relaxed.orient(yaw - 0.088, mix(-1.28 + 0.28 * swing, -0.236, sit), 0.08)
    relaxed.origin.addScaled(relaxed.back, -0.084).addScaled(relaxed.right, -0.035)
    // saloon.py, front riser at station 3.690. Grip above the stop button.
    rail.origin.set(-0.49, 1.297, 3.69 - 10.45)
    rail.orient(-0.325 - 1.83 * turn)
    rail.transform(rig.front.getWorldTransform())
    const palm = free.palm
    palm.blend(relaxed, rail, grip)
    palm.origin.addScaled(coat.back, -0.098 * Math.sin(grip * Math.PI))
    palm.point(free.wrist, 0.034, -0.011, 0.085)
    this.arm(free, 1)

    const curl = smooth((grip - 0.66) / 0.34)
    const close = 0.18 + 0.82 * curl - 0.149 * Math.sin(grip * Math.PI)
    const yawHand = Math.atan2(palm.right.z, palm.right.x)
    const pitchHand = Math.asin(clamp(-palm.back.y))
    let start = palm
    for (let i = 0; i < free.fingers.length; i++) {
      const phalanx = free.fingers[i]
      if (!phalanx) continue
      start.point(phalanx.origin, i ? 0 : 0.035, 0, i === 0 ? 0.011 : i === 1 ? -0.035 : -0.025)
      phalanx.orient(yawHand - close * (0.385 + i * 0.932), pitchHand)
      start = phalanx
    }
    palm.point(free.thumb.origin, 0.032, 0.029, 0.052)
    free.thumb.orient(yawHand - 0.47 - close * 0.572, pitchHand + 0.135)
  }

  update(bus: BusView, r: Rider, rig: Rig, seat: Vec3, shadows: Contacts) {
    const { path, left, right, pelvis, coat, head } = this
    path.update(bus, r)
    if (!path.visible) return
    left.place(path, -1, rig, shadows)
    right.place(path, 1, rig, shadows)
    const t = bus.ticks,
      body = bus.body
    const since = t - Math.max(bus.horn, bus.reply) - r.rank * 2
    const look = bus.horn || bus.reply ? smooth(since / 38) * (1 - smooth((since - 187) / 104)) : 0
    const sit = smooth((path.seat - 87) / 98)
    this.sit = sit
    const bend = Math.sin(sit * Math.PI)
    const rear = (left.rear + right.rear) * 0.5
    const section = body.h + angle(body.tail - body.h) * rear
    const inside = (left.aboard + right.aboard) * 0.5
    const roll = mix(body.roll, body.rearRoll, rear)
    const rate = mix(body.rollRate, body.rearRollRate, rear)
    const sideG = mix(body.sideG, body.rearG, rear)
    const sway = clamp(roll * 4.1 + rate * 0.29, 0.215) * inside
    const pitch = clamp(body.pitch * 48 + body.acceleration * 0.011, 0.25) * inside
    const flinch =
      smooth((body.pitchRate * 169 - 0.115) / 0.77) * smooth(body.acceleration) * inside * (1 - sit)
    this.flinch = flinch
    const bracing = smooth((Math.abs(roll) + Math.abs(rate) * 0.035 - 0.002) / 0.008)
    const brake = smooth((-pitch - 0.018) / 0.122)
    const phase = t / hz
    const breathing = Math.sin(phase * 2.43)
    const walk = left.swing + right.swing
    const shift = left.swing - right.swing
    const gait = clamp((right.stride - left.stride) * 3)
    const strideYaw = left.heading + 0.5 * angle(right.heading - left.heading)
    const yaw = strideYaw + angle(section - strideYaw) * sit
    const cross = Math.cos(section - yaw),
      forward = Math.sin(section - yaw)
    const power = pitch + flinch * 0.137
    const lean = power * cross - sway * forward
    const lateral = sway * cross + power * forward
    const lift = 0.923 + 0.011 * walk - 0.058 * flinch - 0.035 * brake - 0.016 * bracing
    const hip = pelvis.origin.lerp(left.centre, right.centre, 0.5)
    hip.y = (left.floor + right.floor) * 0.5 + lift
    pelvis.orient(yaw + 0.053 * gait, 0, 0.038 * shift)
    hip.addScaled(pelvis.back, 0.045 + 0.244 * lean + 0.047 * flinch)
    hip.addScaled(pelvis.right, shift * 0.037 - 0.28 * lateral + 0.004 * breathing)
    const near = path.leaving ? path.standing - t : t - path.standing
    const sidestep = path.leaving || r.door === rearDoor
    const tuck = sidestep ? smooth(-near / 24) * smooth((89 + near) / 26) : 0
    if (tuck) {
      const stepBack = 0.147 * smooth(-near / 37) * smooth((78 + near) / 23)
      hip.x -= Math.sin(section) * stepBack
      hip.z += Math.cos(section) * stepBack
    }
    if (sit) {
      this.weight.set(seat.x + 0.009, seat.y + 0.139, seat.z - 0.013)
      rig.front.getWorldTransform().transformPoint(this.weight, this.weight)
      hip.lerp(hip, this.weight, sit)
    }
    hip.y = Math.min(hip.y, this.reachLimit(left, -1), this.reachLimit(right, 1))
    this.leg(left, -1)
    this.leg(right, 1)

    const facing = smooth((near + 118) / 96)
    const sinceDeparture = bus.splitTicks[0] ? t - bus.splitTicks[0] : 0
    const waiting = path.leaving ? 1 : 1 - smooth((sinceDeparture - 149) / 58)
    const take = sidestep ? smooth((near + 69) / 47) : smooth((near + 135) / 52)
    const interest = Math.max(waiting, bracing, brake, flinch, path.approaching)
    this.grip = r.event < 0 ? 0 : take * interest * (1 - smooth((path.seat - 10) / 66))
    const fold = smooth((near - 5) / 57) * (1 - smooth((near - 87) / 58))
    const nod = Math.sin(phase * 1.15)
    const rollTorso = mix(lateral * 0.93, -clamp(sideG * 0.593, 0.18), sit)
    const flex = -0.031 + breathing * 0.009 - walk * 0.041 - 0.421 * bend + lean * (1 - 0.37 * sit)
    const chest = yaw - 0.081 * gait + 0.089 * this.grip - 0.119 * fold
    coat.origin.copy(hip)
    coat.orient(chest, flex, rollTorso - 0.037 * shift)
    coat.point(head.origin, 0, 0.524 + breathing * 0.003, -0.015)
    const glance = 0.109 * nod + 0.182 * Math.sin(phase * 0.724) - look * 0.826
    const watchStep = r.event < 0 ? 0 : 1 - smooth((Math.abs(t - (path.leaving ? r.end : r.start)) - 19) / 61)
    const turn = 0.432 * angle(right.heading - left.heading) * shift
    head.orient(
      chest + glance + turn - fold * 0.28,
      0.52 * flex - 0.294 * fold - 0.23 * watchStep + 0.025 * nod - flinch * 0.119,
      rollTorso * 0.66 + 0.021 * breathing,
    )
    this.blink = smooth(1 - Math.abs(((t + 123) % 491) - 416) / 11)
    this.hands(rig, chest, gait, fold, sidestep ? 0 : 1 - facing, tuck)
  }
}
