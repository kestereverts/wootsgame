import assert from 'node:assert/strict'
import type { Entity, StorageBuffer } from 'playcanvas'
import { armLength, gateX, lampOffset, lampY, lampZ } from '../src/bangkok/crossing.ts'
import {
  coachLength,
  glassZ,
  paneWidth,
  pitch,
  signBase,
  windowBase,
  windowStart,
  windows,
  windowsPerCoach,
  windowY,
} from '../src/bangkok/emitters.ts'
import { inspect, sceneReady } from './preview.ts'

await inspect(
  async (page) => {
    await page.locator('[data-do=practice]').click()
    await page.locator('[data-do=nightDemo]').click()
    await sceneReady(page)
    const invalid = await page.evaluate(async () => {
      const app = window.landscape
      const eye = app.root.findByName('Player') as Entity
      const hdr = Array.from(app.graphicsDevice.textures).find((t) => t.name === 'SceneColor')
      if (!hdr || !eye.camera) throw new Error('Missing HDR camera')
      const previous = app.autoRender
      app.autoRender = false
      try {
        const counts = []
        for (const angle of [0.58, 0.64]) {
          eye.setPosition(-6.9 + 3.58 * Math.cos(angle), 2.1, 0.29 + 3.58 * Math.sin(angle))
          eye.lookAt(-6.9, 0.97, -0.36)
          eye.camera.fov = 43
          app.render()
          // Check before tone mapping turns NaNs into ordinary black pixels.
          const data = await hdr.read(0, 0, hdr.width, hdr.height, { immediate: true })
          if (!(data instanceof Uint16Array)) throw new Error('Expected half-float scene colour')
          counts.push(data.reduce((n, value) => n + Number((value & 0x7c00) === 0x7c00), 0))
        }
        return counts
      } finally {
        app.fire('update', 0)
        app.autoRender = previous
      }
    })
    assert.deepEqual(invalid, [0, 0], 'Non-finite HDR values around the bike')
    await page.keyboard.press('c')
    const result = await page.evaluate(
      async ({
        windowBase,
        signBase,
        lastWindowX,
        windowY,
        glassZ,
        windows,
        gateX,
        armLength,
        lampOffset,
        lampY,
        lampZ,
      }) => {
        const app = window.landscape
        const device = app.graphicsDevice
        const input = device.scope.resolve('emitters').getValue() as StorageBuffer
        const cells = device.scope.resolve('lightCells').getValue() as StorageBuffer
        const maps = Array.from(device.textures)
        const flux = maps.find((t) => t.name === 'Bangkok light volume')
        const waves = maps.find((t) => t.name === 'Tyre wave slopes')
        const coach = app.root.findByName('Carriage elevation')
        const canvas = document.querySelector('canvas')
        const capture = document.createElement('canvas')
        capture.width = 1440
        capture.height = 864
        const pixels = capture.getContext('2d', { willReadFrequently: true })
        if (!waves || !flux || !coach || !canvas || !pixels) throw new Error('Missing lighting resources')
        const eye = app.root.findByName('Player') as Entity
        const lens = eye.camera
        if (!lens) throw new Error('Missing helmet camera')
        const draw = (seconds = 0, fov?: number) => {
          app.fire('update', seconds)
          if (fov) lens.fov = fov
          app.render()
        }
        const captureFrame = () => {
          pixels.drawImage(canvas, 0, 0, 1440, 864)
          return pixels.getImageData(0, 0, 1440, 864).data
        }
        const picture = (fov?: number) => {
          draw(0, fov)
          return captureFrame()
        }
        const readWaves = async () => {
          const data = await waves.read(0, 0, waves.width, waves.height, { immediate: true })
          if (!(data instanceof Uint8Array)) throw new Error('Unexpected normals format')
          return data
        }
        app.autoRender = false
        draw(10)
        if (coach.enabled) throw new Error('Train camera active away from crossing')
        // Check the processed shaders, including the actual preprocessor branches.
        for (const material of ['Neon on the avenue', 'Bangkok traffic', 'Median garden']) {
          for (const pass of ['forward', 'prepass']) {
            const name = `${material}-${pass}`
            const variants = device.shaders.filter((shader) => shader.name.includes(name))
            if (!variants.length) throw new Error(`Missing ${name} shader`)
            for (const shader of variants) {
              const code = shader.definition.fshader
              if (!code || /\bdiscard\b/.test(code) !== (material === 'Median garden'))
                throw new Error(`Unexpected cutout in ${shader.name}`)
            }
          }
        }
        // Firefox's HLSL path can turn two nested scalar selections into FP64 instructions.
        const nestedScalars = /select\(select\([-\d.]+,[-\d.]+,\w+\),\(?select\([-\d.]+,[-\d.]+,/
        for (const name of ['Suspended spray', 'Tyre spray']) {
          const sprays = device.shaders.filter((shader) => shader.name.includes(`${name}-forward`))
          if (!sprays.length) throw new Error(`Missing ${name} shader`)
          for (const shader of sprays) {
            const code = shader.definition.vshader?.replace(/\s/g, '')
            if (!code || nestedScalars.test(code))
              throw new Error(`Unsafe scalar selection in ${shader.name}`)
          }
        }
        const shower = (app.root.findByName('Monsoon streaks') as Entity).render?.meshInstances[0]
        if (!shower) throw new Error('Missing rain particles')
        const rain = picture()
        shower.visible = false
        const dry = picture()
        shower.visible = true
        const repeat = picture()
        if (repeat.some((v, i) => v !== rain[i])) throw new Error('Rain changed while time was frozen')
        let warm = 0,
          cool = 0
        for (let i = 0; i < dry.length; i += 4) {
          const red = (rain[i] ?? 0) - (dry[i] ?? 0)
          const blue = (rain[i + 2] ?? 0) - (dry[i + 2] ?? 0)
          if (red > 10 && red - blue > 5) warm++
          if (blue > 10 && blue - red > 5) cool++
        }
        const moving = await readWaves()
        let disturbed = 0
        for (let i = 2; i < moving.length; i += 4) if (moving[i]) disturbed++
        // The horizon clips the lower arc of distant discs. Spray keeps its full outline.
        const cycle = () => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC' }))
        for (let i = 0; i < 3; i++) cycle()
        const chase = picture()
        const ring = (r: number, upperOnly: boolean) => {
          const d = Math.round(r * Math.SQRT1_2)
          const w = capture.width
          const offsets = [r, -r, -w * r, -(w + 1) * d, -(w - 1) * d]
          if (!upperOnly) offsets.push(w * r, (w + 1) * d, (w - 1) * d)
          return offsets
        }
        for (const [name, top, bottom] of [
          ['Tyre spray', 690, 850],
          ['Streetlight halos', 275, 355],
        ] as const) {
          const horizon = name === 'Streetlight halos'
          const inner = ring(horizon ? 1 : 6, horizon)
          const outer = ring(horizon ? 4 : 10, horizon)
          const instance = (app.root.findByName(name) as Entity).render?.meshInstances[0]
          if (!instance?.mesh) throw new Error(`Missing ${name}`)
          const batch = instance.mesh.primitive[0]
          if (!batch) throw new Error(`Empty ${name}`)
          const count = batch.count
          if (horizon) {
            // Exclude only the synthetic quads at the end of the batch.
            // Bulbs, brake lights and the warning signal stay in both frames.
            const info: number[] = []
            instance.mesh.getUvs(0, info)
            let first = 0
            while (first * 6 < count && info[16 * first + 2] !== 3) first++
            batch.count = first * 6
          } else instance.visible = false
          app.render()
          const background = captureFrame()
          batch.count = count
          instance.visible = true
          const gain = (i: number) => (chase[i] ?? 0) - (background[i] ?? 0)
          // A distant glint can be any palette colour. At this preset its
          // visible arc is only a few pixels high, even at full resolution.
          const light = (i: number) =>
            horizon ? Math.max(gain(4 * i), gain(4 * i + 1), gain(4 * i + 2)) : gain(4 * i)
          const contrast = horizon ? 24 : 40
          if (horizon) {
            // Project two points at eye height to account for camera pitch and roll.
            const p = eye.getPosition().clone()
            p.z -= 100
            const left = lens.worldToScreen(p)
            p.x += 30
            const right = lens.worldToScreen(p)
            const slope = (right.y - left.y) / (right.x - left.x)
            let above = 0,
              below = 0
            for (let x = 0; x < capture.width; x++) {
              const line = left.y + slope * (x - left.x)
              for (let y = 0; y < capture.height; y++) {
                if (light(y * capture.width + x) <= contrast) continue
                if (y > line + 2) below++
                else above++
              }
            }
            if (!above || below) throw new Error(`Distant highlights: ${above} above horizon, ${below} below`)
          }
          let found = false
          for (let y = top; y < bottom && !found; y++) {
            for (let x = 520; x < 920 && !found; x++) {
              const center = y * capture.width + x
              found = inner.every(
                (offset, k) => light(center + offset) - light(center + (outer[k] ?? 0)) > contrast,
              )
            }
          }
          if (!found) throw new Error(`Missing round highlight in ${name}`)
        }
        cycle()
        draw(26)
        if (!coach.enabled) throw new Error('Missing train view')
        const stopped = await readWaves()
        const raw = await input.read(0, input.byteSize, null, true)
        const records = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4)
        const rawCells = await cells.read(0, cells.byteSize, null, true)
        const masks = new Uint32Array(rawCells.buffer, rawCells.byteOffset, rawCells.byteLength / 4)
        const grid = device.scope.resolve('lightGrid').getValue() as Float32Array
        const [origin = 0, traffic = 0, signs = 0] = grid
        let missed = 0,
          pairs = 0,
          signPairs = 0
        for (let cell = 0; cell < masks.length / 4; cell++) {
          const x = (cell % 16) * 4 - 30
          const z = origin + (Math.floor(cell / 16) % 64) * 4 - 126
          const y = Math.floor(cell / 1024) * 4 + 2
          for (let i = 0; i < traffic; i++) {
            const base = i * 12
            const dx = x - (records[base] ?? 0),
              dz = z - (records[base + 1] ?? 0)
            const sin = records[base + 2] ?? 0,
              cos = records[base + 3] ?? 0
            const lateral = Math.abs(dx * cos + dz * sin)
            const longitudinal = Math.abs(dx * sin - dz * cos)
            if (lateral < 9 && longitudinal < 27 && y < 9) {
              pairs++
              if (!((masks[cell * 4 + (i >> 5)] ?? 0) & (1 << (i & 31)))) missed++
            }
          }
          for (let i = 0; i < signs; i++) {
            const base = signBase * 4 + i * 12
            if (
              Math.abs(x - (records[base] ?? 0)) < 25 &&
              Math.abs(z - (records[base + 2] ?? 0)) < 18 &&
              Math.abs(y - (records[base + 1] ?? 0)) < 13
            ) {
              signPairs++
              if (!((masks[cell * 4 + 2 + (i >> 5)] ?? 0) & (1 << (i & 31)))) missed++
            }
          }
        }
        const original = picture()
        const same = picture()
        if (same.some((v, i) => v !== original[i])) throw new Error('Unstable reference frame')
        const write = input.write
        const fixture = records.slice()
        // Hold the view at tick 4320 and switch off one real window in the upload.
        input.write = (offset) => write.call(input, offset, fixture)
        const id = (windowBase + 43) * 4
        fixture.fill(0, id, id + 3)
        const dark = picture()
        function changes(x: number, y: number, width: number, height: number, frame = dark, base = original) {
          let changed = 0
          for (let row = y; row < y + height; row++) {
            for (let col = x; col < x + width; col++) {
              const index = (row * 1440 + col) * 4
              if (Math.abs((frame[index] ?? 0) - (base[index] ?? 0)) > 5) changed++
            }
          }
          return changed
        }
        // Zoom in from the helmet so even the right edge of the last pane is off screen.
        fixture.set(records)
        const zoom = picture(68)
        const track = device.scope.resolve('railway').getValue() as Float32Array
        const edge = eye
          .getPosition()
          .clone()
          .set((track[1] ?? 0) - lastWindowX, windowY, (track[0] ?? 0) + glassZ)
        const rightEdge = lens.worldToScreen(edge).x
        const last = (windowBase + windows - 1) * 4
        fixture.fill(0, last, last + 3)
        const offscreen = changes(942, 352, 498, 308, picture(68), zoom)
        // Sample the visibility channel on the road between the pickup and taxi.
        const transmittance = async () => {
          const sample = await flux.read(160 + 46, Math.round((origin + 28 + 1339) * 4), 1, 1, {
            immediate: true,
          })
          if (!(sample instanceof Uint16Array)) throw new Error('Unexpected light volume format')
          return sample[3] ?? 0
        }
        fixture.set(records)
        draw()
        const clear = await transmittance()
        fixture.set([-8.5, -1345, 0, 1, 2.49, 0.65, 0.24, 1, 0.923, 2.35], 0)
        draw()
        const blocked = await transmittance()

        // Isolate one sign. Read the ground and airborne slices under the fabric,
        // beyond its shadow, and across the path of a van in the kerb lane.
        fixture.fill(0)
        const panel = signBase * 4
        fixture.set([-17, 4, origin, 2.7, 1, 0.5, 0.25, 0.49], panel)
        async function frontage() {
          draw()
          if (!flux) throw new Error('Missing shop light')
          const row = await flux.read(0, 112, flux.width, 1, { immediate: true })
          if (!(row instanceof Uint16Array)) throw new Error('Expected half float light')
          const sample = (x: number) => (20 + x) * 16
          return {
            kerb: row[sample(-16)] ?? 0,
            lane: row[sample(-9)] ?? 0,
            rain: row[320 * 4 + sample(-16) + 3] ?? 0,
            outside: row[320 * 4 + sample(-9) + 3] ?? 0,
          }
        }
        const bare = await frontage()
        fixture.set([1.51, 2.87, 2.89], panel + 9)
        const awning = await frontage()
        fixture.set([-12, origin, 0, 1, 2.49, 0.65, 0.24, 1, 0.923, 2.35], 0)
        const behindVan = await frontage()
        // The lamp at a food counter hangs below the roof. It can reach the counter
        // without lighting the lane or letting rain fall through the roof.
        fixture.fill(0)
        fixture.set([-17, 2.81, origin, 1.76, 1, 0.5, 0.25, 0.455, 0, 1.5, 3.11, 2.42], panel)
        const stall = await frontage()
        fixture.set([0, 6.58, origin, 12.8, 1, 0.1, 0.03, 0.325, 0, 0, 0, 0], panel)
        const row = await frontage()
        fixture[panel + 2] = origin - 5
        const between = await frontage()
        input.write = write
        const restored = picture()
        if (restored.some((v, i) => v !== original[i]))
          throw new Error('Lighting persisted after removing blocker')
        draw(8)
        if (coach.enabled) throw new Error('Train camera stayed active after train left')
        const again = await readWaves()
        function fallingRain() {
          if (!shower) throw new Error('Missing rain particles')
          const visible = picture()
          shower.visible = false
          const background = picture()
          shower.visible = true
          return changes(0, 0, 1440, 864, visible, background)
        }
        draw(27)
        const sheltered = fallingRain()
        draw(3)
        const outside = fallingRain()
        // Inspect both sides at the second crossing. A shared mesh switch would
        // light both lenses even if the light-volume phase were correct.
        const warnings = []
        for (const dt of [16, 0.55, 0.55, 2]) {
          app.fire('update', dt)
          const z = (track[0] ?? 0) + lampZ
          for (const side of [-1, 1]) {
            const x = side * gateX
            eye.setPosition(x, lampY, z + 4)
            eye.setEulerAngles(0, 0, 0)
            lens.fov = 36
            app.render()
            pixels.drawImage(canvas, 0, 0)
            const red = [-lampOffset, lampOffset].map((offset) => {
              const p = lens.worldToScreen(
                eye
                  .getPosition()
                  .clone()
                  .set(x + offset, lampY, z),
              )
              const area = pixels.getImageData(p.x - 12, p.y - 12, 24, 24).data
              let sum = 0
              for (let i = 0; i < area.length; i += 4) sum += area[i] ?? 0
              return Math.round(sum / (24 * 24))
            })
            warnings.push(red)
          }
        }
        const station = app.root.findByName('Level crossing 3450')
        const arms = station?.children.filter((node) => node.name === 'Folding barrier')
        const left = arms?.[0]?.getLocalEulerAngles().z
        const right = arms?.[1]?.getLocalEulerAngles().z
        if (
          left === undefined ||
          right === undefined ||
          Math.abs(left + right) > 0.001 ||
          left < 41 ||
          left > 44 ||
          Math.abs(left - ((grid[3] ?? -1) * 180) / Math.PI) > 0.001
        )
          throw new Error(`The rising gate and shadow disagree at 01:33.100 (${left}, ${right}, ${grid[3]})`)
        // Eight ticks after the upper stop, hold the drive still and compare
        // the actual arm against its rigid shape at the same camera pose.
        app.fire('update', 1.35 + 8 / 120 + 0.000001)
        eye.setPosition(-10.6, 8.85, -3431.64)
        eye.lookAt(-10.68, 10.48, -3443.8)
        lens.fov = 32
        const fixed = () => {
          app.render()
          pixels.drawImage(canvas, 0, 0, 1440, 864)
          return pixels.getImageData(0, 0, 1440, 864).data
        }
        const flexed = fixed()
        const curve = device.scope.resolve('armCurve').getValue() as Float32Array
        const saved = curve.slice()
        const tip = armLength ** 2 * ((curve[0] ?? 0) + armLength * (curve[1] ?? 0))
        const shaft = arms?.[0]?.getLocalEulerAngles().z
        if (
          shaft === undefined ||
          shaft < 81.4 ||
          shaft > 81.7 ||
          tip < 0.15 ||
          tip > 0.18 ||
          Math.abs(shaft - ((grid[3] ?? -1) * 180) / Math.PI) > 0.001
        )
          throw new Error('Missing stop impulse')
        curve.fill(0)
        const straight = fixed()
        curve.set(saved)
        const refitted = fixed()
        if (refitted.some((v, i) => v !== flexed[i])) throw new Error('Gate changed while paused')
        const bentPixels = changes(0, 0, 1440, 864, flexed, straight)
        if (!bentPixels) throw new Error('The rendered arm did not flex')
        const res = {
          warnings,
          risingGate: left,
          bentPixels,
          sheltered,
          outside,
          warm,
          cool,
          traffic,
          signs,
          pairs,
          signPairs,
          rightEdge,
          offscreen,
          missed,
          disturbed,
          stopped: stopped.reduce((count, v, i) => count + Number(i % 4 === 2 && v > 0), 0),
          movingAgain: again.some((v, i) => i % 4 === 2 && v > 0),
          window: changes(488, 212, 951, 92),
          road: changes(619, 405, 235, 143),
          taxi: changes(942, 352, 498, 308),
          clear,
          blocked,
          bare,
          awning,
          behindVan,
          stall,
          lantern: row.lane,
          gap: between.lane,
        }
        app.destroy()
        return res
      },
      {
        windowBase,
        signBase,
        windows,
        windowY,
        glassZ,
        gateX,
        armLength,
        lampY,
        lampZ,
        lampOffset,
        lastWindowX:
          3 * coachLength + windowStart + (windowsPerCoach - 1) * pitch - paneWidth(windowsPerCoach - 1) / 2,
      },
    )
    console.log('Bangkok light and water readbacks', result)
    assert.deepEqual(
      result.warnings.map((pair) => pair.map((red) => red > 180)),
      [
        [false, true],
        [false, true],
        [true, false],
        [true, false],
        [false, true],
        [false, true],
        [false, false],
        [false, false],
      ],
    )
    assert.ok(result.warm > 0 && result.cool > 0, 'Expected both warm and cool highlights in the rain')
    assert.ok(result.sheltered < result.outside, 'Rain must ease off under the expressway')
    assert.ok(result.traffic > 12 && result.signs > 0 && result.pairs > 0 && result.signPairs > 0)
    assert.ok(result.rightEdge < 0 && result.offscreen > 0, 'An off-screen window must still light the taxi')
    assert.equal(result.missed, 0)
    assert.ok(result.window > 0 && result.road > 0 && result.taxi > 0)
    assert.ok(result.clear > result.blocked)
    assert.ok(result.bare.kerb > 0 && result.awning.kerb === 0)
    assert.ok(result.bare.rain > 0 && result.awning.rain === 0)
    assert.equal(result.awning.outside, result.bare.outside)
    assert.equal(result.awning.lane, result.bare.lane)
    assert.ok(result.awning.lane > result.behindVan.lane)
    assert.ok(result.stall.kerb > 0 && result.stall.rain === 0 && result.stall.lane === 0)
    assert.ok(result.lantern > result.gap && result.gap > 0)
    assert.ok(result.disturbed > 0 && result.stopped < result.disturbed && result.movingAgain)
  },
  async (page) => {
    await page.setViewportSize({ width: 1440, height: 864 })
    await page.addInitScript(() =>
      localStorage.setItem('woot.settings.1', JSON.stringify({ quality: 'high', sound: false })),
    )
  },
  true,
)
