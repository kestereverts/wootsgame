import { divided } from './avenue.ts'
import { axleSpan, type Chassis, frontRadius, rearRadius } from './motorcycle.ts'

// Project a rounded section of the bike into the avenue's X and S axes. During a
// tight turn the bars can be alongside, or even behind, the rear contact.
class Section {
  x = 0
  s = 0
  width = 0
  half = 0

  place(along: number, across: number, radius: number, end: number, sin: number, cos: number) {
    this.x = along * sin + across * cos
    this.s = along * cos - across * sin
    this.width = radius + (end - radius) * Math.abs(sin)
    this.half = radius + (end - radius) * Math.abs(cos)
  }

  median(s: number, side: number) {
    const centre = s + this.s
    return divided(centre - this.half) || divided(centre + this.half) ? this.width - side * this.x : -Infinity
  }

  overlaps(x: number, s: number, width: number, half: number) {
    return Math.abs(x - this.x) < this.width + width && Math.abs(s - this.s) < this.half + half
  }
}

export class BikeFootprint {
  private readonly rear = new Section()
  private readonly rider = new Section()
  private readonly nose = new Section()
  front = 0
  back = 0
  cos = 1

  update(bike: Chassis) {
    const sin = Math.sin(bike.heading)
    this.cos = Math.cos(bike.heading)
    this.rear.place(0, 0, 0.19, rearRadius, sin, this.cos)
    this.rider.place(0.79, 0.58 * Math.sin(bike.lean), 0.397, 0.63, sin, this.cos)
    this.nose.place(axleSpan, 0, 0.16, frontRadius, sin, this.cos)
    this.front = Math.max(this.rear.half, this.rider.s + this.rider.half, this.nose.s + this.nose.half)
    this.back = Math.max(this.rear.half, this.rider.half - this.rider.s, this.nose.half - this.nose.s)
  }

  reach(side: number) {
    return Math.max(
      this.rear.width,
      this.rider.width + side * this.rider.x,
      this.nose.width + side * this.nose.x,
    )
  }

  median(s: number, side: number) {
    return Math.max(this.rear.median(s, side), this.rider.median(s, side), this.nose.median(s, side))
  }

  overlaps(x: number, s: number, width: number, half: number) {
    return (
      this.rear.overlaps(x, s, width, half) ||
      this.rider.overlaps(x, s, width, half) ||
      this.nose.overlaps(x, s, width, half)
    )
  }
}
