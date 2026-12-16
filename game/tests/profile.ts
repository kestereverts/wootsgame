import type { RenderPass } from 'playcanvas'

// Run separately from the pacing benchmark. GPU samples arrive asynchronously,
// and the browser can withhold timestamp queries on otherwise usable adapters.
export function profile() {
  const app = window.landscape
  const device = app.graphicsDevice
  const profiler = device.gpuProfiler
  const context = document.querySelector('canvas')?.getContext('webgpu')
  if (!(context instanceof GPUCanvasContext)) throw new Error('No WebGPU canvas')
  const timer = !!context.getConfiguration?.()?.device.features.has('timestamp-query')
  const targets = new Set<string>()
  const mirrors = new Set([
    'Left mirror',
    'Right mirror',
    'Kerb left',
    'Kerb right',
    'Saloon mirror',
    'Rear traffic',
  ])
  const intervals = new Map<number, number>()
  const hitches: { version: number; clock: string; ms: number }[] = []
  const cuts: { mode: string; seconds: number }[] = []
  const pipelineTimes: string[] = []
  const prototype = GPUDevice.prototype
  const create = prototype.createRenderPipeline
  prototype.createRenderPipeline = function (descriptor) {
    pipelineTimes.push(document.getElementById('clock')?.textContent ?? '')
    return create.call(this, descriptor)
  }
  let mirrorStart = 0,
    mirrorTriangles = 0,
    peakMirrorTriangles = 0,
    passes = 0,
    peak = 0
  const render = device.startRenderPass.bind(device)
  const complete = device.endRenderPass.bind(device)
  device.startRenderPass = (pass: RenderPass) => {
    passes++
    const target = pass.renderTarget
    targets.add(`${target?.width ?? device.width}x${target?.height ?? device.height}`)
    mirrorStart = window.submitted
    render(pass)
  }
  device.endRenderPass = (pass: RenderPass) => {
    complete(pass)
    if (pass.renderTarget && mirrors.has(pass.renderTarget.name))
      mirrorTriangles += window.submitted - mirrorStart
  }
  const report = profiler.report
  profiler.report = (version: number, timings: number[] | undefined, duration: number | undefined) => {
    report.call(profiler, version, timings, duration)
    if (timings?.length && profiler.renderVersion === version && profiler.frameTime !== undefined)
      intervals.set(version, profiler.frameTime)
  }
  const samples = app.on('frameend', () => {
    peak = Math.max(peak, passes)
    passes = 0
    peakMirrorTriangles = Math.max(peakMirrorTriangles, mirrorTriangles)
    mirrorTriangles = 0
    if (app.stats.frameTime > 50) {
      hitches.push({
        version: device.renderVersion,
        clock: document.getElementById('clock')?.textContent ?? '',
        ms: app.stats.frameTime,
      })
    }
  })
  window.profileRun = {
    start() {
      profiler.enabled = timer
      targets.clear()
      hitches.length = 0
      pipelineTimes.length = 0
      peak = peakMirrorTriangles = 0
    },
    cut(mode: string, seconds: number) {
      cuts.push({ mode, seconds })
    },
    finish() {
      samples.off()
      profiler.enabled = false
      profiler.report = report
      prototype.createRenderPipeline = create
      device.startRenderPass = render
      device.endRenderPass = complete
      return {
        timer,
        intervals: [...intervals.values()],
        hitches: hitches.map(({ version, clock, ms }) => ({
          clock,
          ms,
          // A delayed animation frame may be waiting on earlier GPU submissions.
          gpuMs: [version - 2, version - 1, version].map((id) => intervals.get(id) ?? null),
        })),
        pipelines: pipelineTimes.length,
        pipelineTimes,
        peakPasses: peak,
        peakMirrorTriangles,
        targetSizes: [...targets],
        cuts,
      }
    },
  }
}

declare global {
  interface Window {
    profileRun?: {
      start(): void
      cut(mode: string, seconds: number): void
      finish(): {
        timer: boolean
        intervals: number[]
        hitches: { clock: string; ms: number; gpuMs: (number | null)[] }[]
        pipelines: number
        pipelineTimes: string[]
        peakPasses: number
        peakMirrorTriangles: number
        targetSizes: string[]
        cuts: { mode: string; seconds: number }[]
      }
    }
  }
}
