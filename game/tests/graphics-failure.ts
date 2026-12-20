export function refuseWebGPU() {
  const failure = location.hash.slice(1)
  localStorage.setItem(
    'woot.settings.1',
    JSON.stringify({ language: failure === 'adapter' ? 'lb' : 'en', quality: 'high', sound: false }),
  )
  localStorage.setItem('woot.best.1.sentinel', 'untouched')
  if (failure === 'insecure') Object.defineProperty(window, 'isSecureContext', { value: false })
  sessionStorage.setItem('requested', '')
  const gpu = {
    async requestAdapter() {
      sessionStorage.setItem('requested', 'adapter')
      if (failure === 'adapter') return null
      return {
        info: { vendor: failure === 'powervr' ? 'img-tec' : '' },
        features: new Set<string>(),
        async requestDevice() {
          // Bind a different context before refusal to exercise replacing a claimed canvas.
          document.querySelector<HTMLCanvasElement>('#game')?.getContext('2d')
          sessionStorage.setItem('requested', 'device')
          throw new Error('Simulated WebGPU device refusal')
        },
      }
    },
  }
  if (failure === 'api') {
    for (const key of Object.getOwnPropertyNames(window)) {
      if (key.startsWith('GPU')) Reflect.deleteProperty(window, key)
    }
  }
  Object.defineProperty(navigator, 'gpu', { value: failure === 'api' ? undefined : gpu })
}
