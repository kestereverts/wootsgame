// Limit backing-buffer cost on high-density screens and large monitors.
// A native 4K monitor still gets one rendered pixel per CSS pixel.
export function renderScale(width: number, height: number, density: number): number {
  const pixels = Math.max(1, width * height)
  return Math.min(density, 2, Math.max(1, Math.sqrt((3840 * 2160) / pixels)))
}
