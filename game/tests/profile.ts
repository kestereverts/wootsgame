import type { Application, RenderPass } from 'playcanvas'

// Executed in the benchmark page only. Keep the default pacing run free of
// query readbacks and render-target tracking.
export function profile() {
  const app: Application = window.landscape
  const gl = document.querySelector('canvas')?.getContext('webgl2')
  if (!gl) throw new Error('Expected WebGL 2')
  const ext: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null = gl.getExtension(
    'EXT_disjoint_timer_query_webgl2',
  )
  const targets = new Set<string>()
  const mirrors = new Set(['Left mirror', 'Right mirror', 'Kerb left', 'Kerb right', 'Saloon mirror'])
  const intervals: number[] = []
  const cuts: { mode: string; seconds: number }[] = []
  const pending: WebGLQuery[] = []
  let query: WebGLQuery | null = null
  let frame = 0,
    disjoint = 0,
    links = 0,
    passes = 0,
    peak = 0
  const linkTimes: string[] = []
  const link = gl.linkProgram.bind(gl)
  gl.linkProgram = (program) => {
    links++
    linkTimes.push(document.getElementById('clock')?.textContent ?? '')
    link(program)
  }
  let mirrorStart = 0,
    mirrorTriangles = 0,
    peakMirrorTriangles = 0
  const device = app.graphicsDevice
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
  const start = () => {
    if (!ext || frame++ % 12) return
    if (gl.getParameter(ext.GPU_DISJOINT_EXT)) {
      disjoint++
      for (const q of pending) gl.deleteQuery(q)
      pending.length = 0
    }
    while (pending[0] && gl.getQueryParameter(pending[0], gl.QUERY_RESULT_AVAILABLE)) {
      const q = pending.shift()
      if (q) {
        intervals.push(Number(gl.getQueryParameter(q, gl.QUERY_RESULT)) / 1e6)
        gl.deleteQuery(q)
      }
    }
    query = gl.createQuery()
    if (query) gl.beginQuery(ext.TIME_ELAPSED_EXT, query)
  }
  const end = () => {
    peak = Math.max(peak, passes)
    passes = 0
    peakMirrorTriangles = Math.max(peakMirrorTriangles, mirrorTriangles)
    mirrorTriangles = 0
    if (query && ext) {
      gl.endQuery(ext.TIME_ELAPSED_EXT)
      pending.push(query)
      query = null
    }
  }
  app.on('prerender', start)
  app.on('frameend', end)
  window.profileRun = {
    cut(mode, seconds) {
      cuts.push({ mode, seconds })
    },
    finish() {
      app.off('prerender', start)
      app.off('frameend', end)
      gl.linkProgram = link
      device.startRenderPass = render
      device.endRenderPass = complete
      for (const q of pending) gl.deleteQuery(q)
      return {
        timer: !!ext,
        disjoint,
        intervals,
        links,
        linkTimes,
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
      cut(mode: string, seconds: number): void
      finish(): {
        timer: boolean
        disjoint: number
        intervals: number[]
        links: number
        linkTimes: string[]
        peakPasses: number
        peakMirrorTriangles: number
        targetSizes: string[]
        cuts: { mode: string; seconds: number }[]
      }
    }
  }
}
