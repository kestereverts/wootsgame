import type { Application } from 'playcanvas'
import { woodlandKit, type Plant } from '../../atmosphere/trees.ts'
import { Shape } from './geometry.ts'

// The viaduct sits inside the route, beyond the pavement. It has no collision
// geometry and doesn't alter the three stops or the path through the bends.
export function valley(app: Application, trees: Plant[]) {
  const b = new Shape()
  const stone = 0xc39a70,
    edge = 0xf5d9ad,
    iron = 0x304044
  const level = 17,
    z = 88
  b.box(stone, 57, level, z, 76, 1.3, 5.4)
  b.box(edge, 57, level + 0.7, z, 77, 0.38, 5.9)
  for (const side of [-1, 1]) {
    const near = z + side * 2.67
    b.box(iron, 57, level + 1.94, near, 76, 0.11, 0.11)
    for (let i = 0; i < 95; i++) b.box(iron, 19.5 + i * 0.8, level + 1.34, near, 0.07, 1.16, 0.07)
  }
  for (const x of [22, 92]) {
    b.box(stone, x, 8, z, 6, 16.3, 5.3)
    b.box(edge, x, 15, z, 6.6, 0.6, 5.65)
    const bank=x<57?20:94
    b.box(0x95806a,bank,7.6,z,9.5,15.2,21,6.6,12)
    b.box(stone,bank,15.9,z,7.1,3.8,13)
    b.box(edge,bank,17.86,z,7.4,.4,13.3)
    b.box(0xe5c99d,bank,20.1,z+2,6,4.2,7)
    b.box(iron,bank,23.2,z+2,6.55,2.4,7.55,3.7,4.7)
    for (const n of [-1,0,1]) b.box(iron,bank+n*1.6,20.3,z-1.6,.9,1.9,.15)
    for (let i=0;i<5;i++) b.box(edge,bank,i*3.1+1,z,10.15-i*.66,.32,21.2-i*1.88)
  }
  // Build the arch from stone voussoirs with an open centre and a curved soffit.
  function arch(x: number, r: number, rise: number, base: number, thickness: number) {
    const pieces = 40
    function point(i: number, outer: number, side: number): [number, number, number] {
      const theta = (i * Math.PI) / pieces
      return [
        x + (r + outer * thickness) * Math.cos(theta),
        base + (rise + outer * thickness) * Math.sin(theta),
        z + side * 2.5,
      ]
    }
    for (let i = 0; i < pieces; i++) {
      for (const side of [-1, 1]) {
        const a = point(i, 0, side),
          v = point(i + 1, 0, side),
          p = point(i + 1, 1, side),
          q = point(i, 1, side)
        if (side === 1) b.face(i % 3 === 0 ? 0xc6a683 : edge, a, v, p, q)
        else b.face(stone, q, p, v, a)
      }
      b.face(0x9a7962, point(i, 0, -1), point(i, 0, 1), point(i + 1, 0, 1), point(i + 1, 0, -1))
      b.face(edge, point(i, 1, 1), point(i, 1, -1), point(i + 1, 1, -1), point(i + 1, 1, 1))
    }
  }
  arch(57, 30, 14.4, 0.15, 1.78)
  for (const x of [26, 30, 34, 38, 42, 46, 68, 72, 76, 80, 84, 88]) {
    const low = 15 * Math.sqrt(Math.max(0, 1 - ((x - 57) / 31) ** 2))
    b.box(stone, x, (low + 16.5) / 2, z, 1.04, 16.5 - low, 4.7)
    b.box(edge, x, 15.2, z, 1.36, 0.34, 4.95)
  }
  for (let i = 0; i < 2; i++) {
    const x = 16 + i * 7
    b.box(0xe4c49b, x, 12, 154, 5.75, 24, 7)
    b.box(edge, x, 24, 154, 6.14, 0.6, 7.42)
    b.box(iron, x, 26, 154, 6.4, 3.8, 7.6, 3.5, 4)
    b.round(0x38545c, x, 33, 154, 2.7, 11, 8, 0.12)
    b.box(iron, x, 39, 154, 0.14, 2, 0.14)
    for (const a of [-1, 0, 1]) b.box(iron, x + a * 1.35, 21.5, 150.46, 0.63, 2.75, 0.16)
  }
  b.box(0xd2ab7b, 19.5, 7, 157, 19, 14, 9)
  b.box(iron, 19.5, 16, 157, 20, 5, 11, 16, 1)
  // Heavy coping stones pick out the road edge in silhouette.
  for (let i = 0; i < 54; i++) {
    const u = 10 + 2 * i
    b.box(stone, 14.2, 0.69, u, 1, 1.15, 1.985)
    b.box(edge, 14.2, 1.3, u, 1.15, 0.18, 2)
    if (i % 4 === 0) {
      b.box(stone, 14.2, 0.9, u, 1.26, 1.7, 1.26)
      b.box(edge, 14.2, 1.78, u, 1.44, 0.2, 1.44)
    }
  }
  // The far bank extends past the route in every direction.
  for (let i = 0; i < 60; i++) {
    const angle = (i * Math.PI) / 30,
      x = 56 + 152 * Math.sin(angle),
      z = 64 + 152 * Math.cos(angle)
    const top = 5 + 3 * Math.sin(13 * i) + 7 * (0.5 + 0.5 * Math.cos(i * 0.47))
    b.box(i % 2 ? 0xc2b59d : 0xefcbab, x, top * 0.5, z, 16, top, 16)
    b.box(iron, x, top + 2, z, 16.3, 4, 16.3, 11, 9)
    if (i % 7 === 0) b.round(0x314251, x, top + 7, z, 3.8, 13, 8, 0.1)
  }
  const bridge = b.make(app, 'Viaduct')
  const grove = woodlandKit(app)
  const street = grove('Avenue leaves', trees)
  const woods: Plant[] = []
  for (let i = 0; i < 65; i++) {
    const x = 21 + ((i * 31.7) % 63),
      depth = 21 + ((i * 13.4) % 78)
    woods.push([x, 0, -depth, 0.8 + 0.22 * Math.sin(i), 0.5 + 0.25 * Math.cos(i * 17), i])
  }
  for (let i = 0; i < 70; i++) {
    const a = (i * Math.PI) / 35
    woods.push([56 + 119 * Math.cos(a), 0, -64 + 119 * Math.sin(a), 1.6, 1.3 + 0.44 * Math.sin(i), a])
  }
  for (const x of [23,90]){
    for (let i=0;i<12;i++){
      woods.push([x+3.1*Math.cos(i),0,-82+i*1.4,1.33,1.45+.32*Math.sin(i),i])
    }
  }
  const park = grove('Ravine canopy', woods)
  return (on: boolean) => {
    bridge.enabled = street.enabled = park.enabled = on
  }
}
