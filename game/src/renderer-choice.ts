// Decide between WebGPU and WebGL2 before a canvas is claimed, and remember phones where
// WebGPU ended the page. A killed page cannot report anything, so it leaves a mark while it runs.
const key = 'woot.renderer.1'
const coarse = () => matchMedia('(pointer: coarse)').matches

interface Mark {
  /** The browser build. An update gets a fresh chance. */
  agent: string
  /** Set while a WebGPU page is visible. */
  open: boolean
  /** A visible WebGPU page disappeared without closing. */
  lost: boolean
}

function read(): Mark {
  const fresh = { agent: navigator.userAgent, open: false, lost: false }
  try {
    const data: unknown = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (!data || typeof data !== 'object' || !('agent' in data) || data.agent !== fresh.agent) return fresh
    return {
      ...fresh,
      open: 'open' in data && data.open === true,
      lost: 'lost' in data && data.lost === true,
    }
  } catch {
    return fresh
  }
}
function write(mark: Mark) {
  try {
    localStorage.setItem(key, JSON.stringify(mark))
  } catch {
    // Private browsing can refuse storage. The page then simply forgets.
  }
}

// iPads ask for desktop sites and call themselves Macs. No Mac has a touch screen.
const appleMobile = () =>
  /\b(iPhone|iPad|iPod)\b/.test(navigator.userAgent) ||
  (/\bMacintosh\b/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)

export type Reason = 'chosen' | 'apple' | 'lost' | 'unavailable' | 'default'

/** WebGPU unless the address, the platform or an earlier crash says otherwise. */
export function chooseRenderer(): { renderer: 'webgpu' | 'webgl2'; reason: Reason } {
  const asked = new URLSearchParams(location.search).get('renderer')
  const mark = read()
  if (mark.open) write({ ...mark, open: false, lost: true })
  if (asked === 'webgpu') {
    write({ ...mark, open: false, lost: false })
    return { renderer: 'webgpu', reason: 'chosen' }
  }
  if (asked === 'webgl2') return { renderer: 'webgl2', reason: 'chosen' }
  // Safari on iPhone and iPad can lose its GPU process in Bangkok after creating a WebGPU device.
  if (appleMobile()) return { renderer: 'webgl2', reason: 'apple' }
  if (mark.open || mark.lost) return { renderer: 'webgl2', reason: 'lost' }
  if (!isSecureContext || !navigator.gpu) return { renderer: 'webgl2', reason: 'unavailable' }
  return { renderer: 'webgpu', reason: 'default' }
}

/** Mark a WebGPU page as running on phones and tablets, where the system may end it silently. */
export function watchWebGPU(signal: AbortSignal) {
  if (!coarse()) return
  const mark = (open: boolean) => write({ ...read(), open })
  // Hidden pages are often discarded normally. Only count one that vanishes in view.
  const visible = () => mark(!document.hidden)
  visible()
  document.addEventListener('visibilitychange', visible, { signal })
  window.addEventListener('pagehide', () => mark(false), { signal })
  window.addEventListener('pageshow', visible, { signal })
  signal.addEventListener('abort', () => mark(false), { once: true })
}
