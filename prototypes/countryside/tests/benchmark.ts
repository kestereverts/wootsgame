import { duration } from '../src/flight.ts'
import { profiles } from '../src/land.ts'
import { inspect } from './preview.ts'

declare global {
  interface Window {
    submitted: number
  }
}

const preset = process.argv[2] ?? 'high'
if (!Object.hasOwn(profiles, preset)) throw new Error('Expected low, medium or high')
await inspect(async (page) => {
  await page.selectOption('#quality', preset)
  await page.locator('#seek').fill('0')
  await page.waitForTimeout(1000)
  // Instrument only this bench page. Count the submitted triangles of every
  // pass, including the instances and all shadow cascades.
  await page.evaluate(() => {
    const gl = document.querySelector('canvas')?.getContext('webgl2')
    if (!gl) throw new Error('Expected WebGL 2')
    window.submitted = 0
    const elements = gl.drawElements.bind(gl)
    const instances = gl.drawElementsInstanced.bind(gl)
    gl.drawElements = (mode, count, type, offset) => {
      if (mode === gl.TRIANGLES) window.submitted += count / 3
      elements(mode, count, type, offset)
    }
    gl.drawElementsInstanced = (mode, count, type, offset, n) => {
      if (mode === gl.TRIANGLES) window.submitted += (n * count) / 3
      instances(mode, count, type, offset, n)
    }
    const arrays = gl.drawArrays.bind(gl)
    const repeated = gl.drawArraysInstanced.bind(gl)
    gl.drawArrays = (mode, first, count) => {
      if (mode === gl.TRIANGLES) window.submitted += count / 3
      arrays(mode, first, count)
    }
    gl.drawArraysInstanced = (mode, first, count, n) => {
      if (mode === gl.TRIANGLES) window.submitted += (n * count) / 3
      repeated(mode, first, count, n)
    }
  })
  const result = await page.evaluate(async (seconds) => {
    const app = window.landscape
    const frames: number[] = [],
      draws: number[] = []
    const triangles: number[] = []
    let memory = 0,
      textures = 0
    const metrics = (v: number[]) => {
      v.sort((a, b) => a - b)
      return [0.5, 0.95, 0.99, 1].map((q) => Number(v[Math.ceil(v.length * q) - 1]?.toFixed(2)))
    }
    const seek = document.querySelector('input') as HTMLInputElement
    let previous = 0
    window.submitted = 0
    return new Promise<{
      width: number
      height: number
      frames: number
      fps: number
      frameMs: number[]
      draws: number[]
      triangles: number[]
      over50ms: number
      engineMiB: number
      textureMiB: number
    }>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Tour did not loop')), seconds * 2000)
      const sample = () => {
        const t = Number(seek.value)
        triangles.push(window.submitted)
        window.submitted = 0
        frames.push(app.stats.frameTime)
        draws.push(app.stats.drawCallCount)
        memory = Math.max(memory, app.stats.vramTotalBytes)
        textures = Math.max(textures, app.stats.vramTextureBytes)
        if (previous > seconds - 1 && t < 1) {
          clearTimeout(timeout)
          app.off('frameend', sample)
          const { width, height } = app.graphicsDevice
          resolve({
            width,
            height,
            frames: frames.length,
            fps: (frames.length * 1000) / frames.reduce((a, b) => a + b, 0),
            frameMs: metrics(frames),
            draws: metrics(draws),
            triangles: metrics(triangles),
            over50ms: frames.filter((t) => t > 50).length,
            engineMiB: memory / 1048576,
            textureMiB: textures / 1048576,
          })
        }
        previous = t
      }
      app.on('frameend', sample)
      document.querySelector('button#play')?.dispatchEvent(new MouseEvent('click'))
    })
  }, duration)
  console.log('Chrome ·', preset, '· median / p95 / p99 / max')
  console.log(result)
  if ((result.frameMs[1] ?? Infinity) > 16.7 || result.over50ms) {
    console.warn('Check p95 and hitches against a run on the same hardware.')
  }
  if (
    (result.draws[0] ?? Infinity) > 200 ||
    (result.draws[3] ?? Infinity) > 300 ||
    (result.triangles[3] ?? Infinity) > 1_500_000 ||
    result.engineMiB > 512 ||
    result.textureMiB > 256
  ) {
    throw new Error('Tour exceeds the resource budgets in docs/PERFORMANCE.md')
  }
})
