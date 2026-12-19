import { type Mat4, Vec3 } from 'playcanvas'
import { angle } from '../simulation/articulation.ts'
import type { BusView } from '../simulation/bus.ts'
import { hz } from '../simulation/harvest.ts'
import { rearDoor } from '../simulation/passengers.ts'
import { smooth, type stops } from '../simulation/streets.ts'
import type { Contacts } from './contact.ts'
import type { fleet } from './fleet.ts'
import { heightOf, streetPoint } from './foot-contact.ts'
import type { Footprint, Footprints, Rider } from './footprints.ts'
import { byPost, facing, routeFor } from './rider-steps.ts'
import { dress, type Look } from './shift.ts'

type Rig = Pick<Awaited<ReturnType<typeof fleet>>, 'front' | 'back'>
// Stations of the gold uprights in saloon.py, relative to the hinge.
const forwardPoles = [-6.76, -5.757, -4.132, -2.458, -1.027]
const aftPoles = [0.98, 2.132, 3.865, 5.362]
const ankleHeight = 0.084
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
  walking = 0
  floor = 0
  rear = 0
  aboard = 0

  private anchor(out: Frame, mark: Footprint, stop: (typeof stops)[number], rig: Rig) {
    const { x, z, h, support } = mark
    if (support === 'pavement' || support === 'road') {
      streetPoint(out.origin, mark, stop)
      out.orient(stop.h + h)
      return
    }
    const front = rig.front.getWorldTransform(),
      rear = rig.back.getWorldTransform()
    out.orient(h)
    if (Math.abs(z) < 0.8) {
      // The bellows floor spans the two moving end plates, including during a kneel.
      const y = heightOf(mark)
      out.origin.set(x, y, -0.8)
      out.transform(front)
      this.edge.orient(h)
      this.edge.origin.set(x, y, 0.8)
      this.edge.transform(rear)
      out.blend(out, this.edge, (z + 0.8) / 1.6)
    } else {
      out.origin.set(x, heightOf(mark), z)
      out.transform(z < 0 ? front : rear)
    }
  }

  place(path: Footprints, side: number, rig: Rig, shadows: Contacts) {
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
    const stop = path.stop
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
    shoe.point(this.ankle, 0, ankleHeight, 0.044)
    this.centre.lerp(from.origin, end.origin, p)
    this.rear = mix(Number(current.z > 0), Number(target.z > 0), p)
    this.aboard = mix(Number(onboard(current)), Number(onboard(target)), p)
    const yaw = Math.atan2(from.right.z, from.right.x)
    this.heading = yaw + angle(Math.atan2(end.right.z, end.right.x) - yaw) * smooth(travel)
    this.floor = mix(from.origin.y, end.origin.y, p)
    this.swing = arc
    this.walking = Math.max(next ? smooth((t - next.lift + 18) / 18) : 0, smooth((current.at + 18 - t) / 18))
    this.stride =
      (this.ankle.z - this.centre.z) * Math.cos(this.heading) -
      (this.ankle.x - this.centre.x) * Math.sin(this.heading)

    const beneath = f < 0.5 ? from : end
    const n = beneath.up,
      base = beneath.origin
    const plane = base.y + ((base.x - shoe.origin.x) * n.x + (base.z - shoe.origin.z) * n.z) / n.y
    const height = Math.abs(shoe.origin.y - plane)
    const crossing = current.support !== target.support || Math.abs(dy) > 0.06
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

export class RiderRig {
  readonly path: Footprints
  readonly look: Look
  readonly legScale: number

  constructor(r: Rider) {
    this.path = routeFor(r)
    this.look = dress(r)
    this.legScale = 1 + (this.look.height - 1) * 0.38
  }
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
  private readonly shoulder = new Vec3()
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
    this.solve(foot.thigh, foot.calf, foot.ankle, thigh * this.legScale, shin * this.legScale, false)
  }

  private reachLimit(foot: Foot, side: number) {
    const hip = this.pelvis.point(this.reach, side * 0.094, 0, 0)
    const end = foot.ankle
    const vertical =
      ((thigh + shin) * this.legScale - 0.003) ** 2 - (hip.x - end.x) ** 2 - (hip.z - end.z) ** 2
    return end.y + Math.sqrt(Math.max(0, vertical)) - (hip.y - this.pelvis.origin.y)
  }

  private arm(arm: Arm, side: number) {
    this.coat.point(arm.sleeve.origin, side * 0.194 * this.look.build, 0.429 * this.look.height, 0.003)
    this.bend
      .copy(this.coat.back)
      .mulScalar(0.61)
      .addScaled(this.coat.up, -1.03)
      .addScaled(this.coat.right, side * 0.51)
    this.solve(arm.sleeve, arm.forearm, arm.wrist, sleeve, forearm, true)
  }

  private reachRail(rig: Rig, rear: number, stance: number, force: number) {
    const { look, coat, shoulder, rail } = this
    const aft = rear > 0.5
    const frame = (aft ? rig.back : rig.front).getWorldTransform()
    const hold = look.post !== 0
    if (hold && !stance) return 0
    const poles = aft ? aftPoles : forwardPoles
    coat.point(shoulder, 0.194 * look.build, 0.429 * look.height, 0.003)
    const v = this.reach
    let best = 0,
      x = 0,
      y = 0,
      z = 0,
      across = 0
    for (const station of poles) {
      if (hold && station !== look.post) continue
      for (let sign = 1; sign >= -1; sign -= 2) {
        if (sign < 0 && (hold || (aft && station < 3.55))) continue
        const height = 1.285 + 0.034 * (look.id % 4) + (station > 5.3 ? 0.31 : 0)
        const pole = sign * (aft ? 0.568 : 0.49)
        v.set(pole, height, station)
        frame.transformPoint(v, v)
        v.sub(shoulder)
        const distance = v.length()
        if (distance > 0.63) continue
        const reach = hold
          ? smooth((0.63 - distance) / 0.063)
          : smooth((0.63 - distance) / 0.217) *
            smooth((distance - 0.134) / 0.114) *
            smooth((v.dot(coat.right) + 0.102) / 0.161) *
            smooth((0.216 - v.dot(coat.back)) / 0.228)
        if (reach <= best) continue
        best = reach
        x = pole
        y = height
        z = station
        across = Math.atan2(v.x, -v.z)
      }
    }
    if (!x) return 0
    const m = frame.data
    const angleInFrame = across - Math.atan2(m[2] ?? 0, m[0] ?? 1)
    rail.origin.set(x, y, z)
    rail.orient(angleInFrame)
    rail.transform(frame)
    return best * (hold ? stance * force : 1 - smooth((this.sit - 0.12) / 0.48))
  }

  private luggage(yaw: number, swing: number, settle: number) {
    const { carry, coat, apron, look, sit, flinch } = this
    const item = look.item
    const tuck = 0.048 * flinch + 0.022 * settle
    if (item === 'none') {
      coat.point(carry.wrist, -0.23 + 0.071 * sit, -0.088 + 0.206 * sit, -0.053 + 0.122 * swing - 0.218 * sit)
      carry.palm.orient(yaw + 0.08, -1.23 + 1.074 * sit - 0.2 * swing, 0.083)
    } else if (item === 'satchel' || item === 'bag') {
      coat.point(carry.wrist, -0.143 + 0.047 * sit, 0.167 + 0.105 * sit + tuck, -0.164 - 0.034 * sit)
      carry.palm.orient(yaw + 1.608, 0.652 - 0.293 * sit, 0.49)
    } else {
      const tea = item === 'coffee'
      coat.point(
        carry.wrist,
        tea ? -0.135 : -0.041,
        (tea ? 0.212 : 0.158) + tuck - 0.069 * sit,
        -0.253 - 0.056 * sit,
      )
      carry.palm.orient(yaw + (tea ? 0.523 : 1.178), 0.17 + 0.201 * settle, tea ? 0.44 : 0.253)
    }
    this.arm(carry, -1)
    carry.palm.origin.copy(carry.wrist)
    if (item === 'coffee') {
      carry.palm.point(apron.origin, 0.041, 0.016, -0.072)
      apron.orient(yaw, 0.092 * flinch + 0.017 * swing, 0.036 * swing)
    } else if (item === 'satchel' || item === 'bag') {
      coat.point(apron.origin, -0.19 + 0.13 * sit, -0.022 + 0.196 * sit, -0.106 - 0.175 * sit)
      apron.orient(yaw + 0.578 * (1 - sit), 0.058 * swing + 0.47 * sit, 0.071 - 0.167 * flinch)
    } else {
      apron.origin.lerp(carry.forearm.origin, carry.wrist, 0.55)
      apron.origin.y += item === 'book' ? 0.103 : 0.051
      apron.orient(yaw + 0.286, 0.063 + 0.738 * sit - 0.103 * flinch + 0.052 * swing, 0.066)
    }
  }

  private hands(rig: Rig, yaw: number, swing: number, fold: number, turn: number, tuck: number) {
    const { carry, free, coat, apron, rail, relaxed, grip, sit, flinch } = this
    if (this.look.id !== 0) this.luggage(yaw, swing, fold)
    else {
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
    }
    const x = mix(0.264 + 0.028 * swing, this.look.id ? 0.139 : 0.189, sit)
    coat.point(
      relaxed.origin,
      x,
      mix(-0.109 + 0.025 * Math.abs(swing), 0.098, sit),
      mix(-0.067 - 0.169 * swing, -0.331, sit),
    )
    relaxed.orient(yaw - 0.088, mix(-1.28 + 0.28 * swing, -0.236, sit), 0.08)
    relaxed.origin.addScaled(relaxed.back, -0.084).addScaled(relaxed.right, -0.035)
    // saloon.py, front riser at station 3.690. Grip above the stop button.
    if (!this.look.id) {
      rail.origin.set(-0.49, 1.297, 3.69 - 10.45)
      rail.orient(-0.325 - 1.83 * turn)
      rail.transform(rig.front.getWorldTransform())
    }
    const palm = free.palm
    palm.blend(relaxed, grip > 0 ? rail : relaxed, grip)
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
    const { path, left, right, pelvis, coat, head, look } = this
    const baker = look.id === 0
    path.update(bus, r)
    if (!path.visible) return
    left.place(path, -1, rig, shadows)
    right.place(path, 1, rig, shadows)
    const t = bus.ticks,
      body = bus.body
    const since = t - Math.max(bus.horn, bus.reply) - r.rank * 2
    const response = bus.horn || bus.reply ? smooth(since / 38) * (1 - smooth((since - 187) / 104)) : 0
    const sit = path.sitting
    this.sit = sit
    const bend = Math.sin(sit * Math.PI)
    const rear = (left.rear + right.rear) * 0.5
    const section = body.h + angle(body.tail - body.h) * rear
    const inside = (left.aboard + right.aboard) * 0.5
    const roll = mix(body.roll, body.rearRoll, rear)
    const rate = mix(body.rollRate, body.rearRollRate, rear)
    const sideG = mix(body.sideG, body.rearG, rear)
    const sway = clamp(roll * 4.1 + rate * (0.29 + 0.046 * look.lead), 0.215) * inside * look.balance
    const pitch =
      clamp(body.pitch * 48 + body.acceleration * 0.011 + body.pitchRate * look.lead * 0.53, 0.25) *
      inside *
      look.balance
    const flinch =
      smooth((body.pitchRate * (169 + look.lead * 11) - 0.115) / 0.77) *
      smooth(body.acceleration) *
      inside *
      (1 - sit)
    this.flinch = flinch
    const bracing = smooth((Math.abs(roll) + Math.abs(rate) * 0.035 - 0.002) / 0.008)
    const brake = smooth((-pitch - 0.018) / 0.122)
    const phase = t / hz + look.phase
    const breathing = Math.sin(phase * 2.43)
    const walk = left.swing + right.swing
    const walking = Math.max(left.walking, right.walking)
    const atRest = baker ? 0 : (1 - walking) * (1 - sit)
    const shift = left.swing - right.swing
    const gait = baker
      ? clamp((right.stride - left.stride) * 3)
      : clamp(
          ((right.ankle.z - left.ankle.z) * Math.cos(right.heading) -
            (right.ankle.x - left.ankle.x) * Math.sin(right.heading)) *
            1.56,
        )
    const strideYaw = left.heading + 0.5 * angle(right.heading - left.heading)
    const yaw = strideYaw + angle(section + facing(r.seat) - strideYaw) * sit
    const cross = Math.cos(section - yaw),
      forward = Math.sin(section - yaw)
    const power = pitch + flinch * 0.137
    const recoil = 0.047 * flinch
    const lean = power * cross - sway * forward
    const lateral = sway * cross + power * forward
    const slack = baker ? 0.011 : 0.005 + 0.00045 * look.lead
    const neutral = ankleHeight + (thigh + shin) * this.legScale - slack
    const lift = neutral + 0.011 * walk - 0.058 * flinch - 0.035 * brake - 0.016 * bracing
    const hip = pelvis.origin.lerp(left.centre, right.centre, 0.5)
    hip.y = (left.floor + right.floor) * 0.5 + lift
    pelvis.orient(yaw + 0.053 * gait, 0, 0.038 * shift)
    hip.addScaled(pelvis.back, 0.045 - 0.012 * atRest + 0.244 * lean + recoil * cross)
    hip.addScaled(
      pelvis.right,
      shift * 0.037 - 0.28 * lateral - recoil * forward + 0.004 * breathing + 0.004 * look.lead * atRest,
    )
    const near = path.leaving ? path.standing - t : t - path.standing
    const sidestep = baker && (path.leaving || r.door === rearDoor)
    const tuck = sidestep ? smooth(-near / 24) * smooth((89 + near) / 26) : 0
    if (tuck) {
      const stepBack = 0.147 * smooth(-near / 37) * smooth((78 + near) / 23)
      hip.x -= Math.sin(section) * stepBack
      hip.z += Math.cos(section) * stepBack
    }
    if (byPost(r.seat) && !look.post && inside > 0.98 && sit < 1) {
      // The posts in rows two and four run through the middle of the footwell.
      // Turn the hips behind the post before sliding onto the cushion.
      const m = rig.front.getWorldTransform()
      this.weight.set(Math.sign(seat.x) * 0.49, 0.9, seat.z - 0.412)
      m.transformPoint(this.weight, this.weight)
      const dx = hip.x - this.weight.x,
        dz = hip.z - this.weight.z
      const side = dx * Math.cos(section) + dz * Math.sin(section)
      const aft = dz * Math.cos(section) - dx * Math.sin(section)
      const shift =
        smooth((0.365 - Math.abs(side)) / 0.228) * smooth((aft + 0.29) / 0.28) * Math.max(0, 0.217 - aft)
      hip.x -= Math.sin(section) * shift
      hip.z += Math.cos(section) * shift
    }
    if (sit) {
      this.weight.set(seat.x + 0.009, seat.y + 0.139, seat.z - 0.013)
      const sectionFrame = seat.z > 0 ? rig.back : rig.front
      sectionFrame.getWorldTransform().transformPoint(this.weight, this.weight)
      hip.lerp(hip, this.weight, sit)
    }
    hip.y = Math.min(hip.y, this.reachLimit(left, -1), this.reachLimit(right, 1))
    this.leg(left, -1)
    this.leg(right, 1)

    const finishTurn = smooth((near + 118) / 96)
    const split = bus.splitTicks[r.board] ?? 0
    const sinceDeparture = split ? t - split : 0
    const waiting = path.leaving ? 1 : 1 - smooth((sinceDeparture - 149) / 58)
    const take = sidestep ? smooth((near + 69) / 47) : smooth((near + 135) / 52)
    const interest = Math.max(waiting, bracing, brake, flinch, path.approaching)
    this.grip = r.event < 0 ? 0 : take * interest * (1 - smooth((path.seat - 10) / 66))
    const fold = baker
      ? smooth((near - 5) / 57) * (1 - smooth((near - 87) / 58))
      : 0.4 * (1 + Math.sin(phase * 1.231))
    const nod = Math.sin(phase * 1.15)
    const rollTorso = mix(lateral * 0.93, baker ? -clamp(sideG * 0.593, 0.18) : lateral * 0.768, sit)
    const flex =
      -0.031 +
      breathing * 0.009 -
      (baker ? walk * 0.041 : 0.026 * walking + 0.015 * walk) +
      atRest * 0.004 * look.lead -
      0.421 * bend +
      lean * (1 - 0.37 * sit) +
      0.209 * path.yielding
    const chest = yaw - 0.081 * gait + (baker ? 0.089 * this.grip : 0.037 * nod) - 0.119 * fold
    coat.origin.copy(hip)
    coat.orient(chest, flex, rollTorso - 0.037 * shift)
    if (!baker) {
      const stance = look.post ? smooth((near + 139) / 64) : 0
      const onBoard = inside > 0.99 && r.event >= 0 && sit < 0.6
      this.grip = onBoard ? this.reachRail(rig, rear, stance, interest) : 0
    }
    coat.point(head.origin, 0, 0.524 * look.height + breathing * 0.003, -0.015)
    const glance = 0.109 * nod + 0.182 * Math.sin(phase * 0.724) - response * (facing(r.seat) ? 1.21 : 0.826)
    const watchStep = r.event < 0 ? 0 : 1 - smooth((Math.abs(t - (path.leaving ? r.end : r.start)) - 19) / 61)
    const turn = 0.432 * angle(right.heading - left.heading) * shift
    head.orient(
      chest + glance + turn - fold * 0.28,
      0.52 * flex - (baker ? 0.294 : 0.128) * fold - 0.23 * watchStep + 0.025 * nod - flinch * 0.119,
      rollTorso * 0.66 + 0.021 * breathing,
    )
    this.blink = smooth(1 - Math.abs(((t + 123 + look.id * 87) % (491 + look.id * 3)) - 416) / 11)
    this.hands(rig, chest, gait, fold, sidestep ? 0 : 1 - finishTurn, tuck)
  }
}
