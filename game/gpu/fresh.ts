// Freshness of the committed generated files, separate from generate.ts so bun test can check it
// without the TypeGPU preload.

/**
 * A committed file is current when it equals a fresh generation, allowing only CRLF line ends
 * (core.autocrlf=true on Windows). Generated strings are JSON-escaped, so a raw CR can only sit at
 * a line end and never changes an exported value. Everything else must match byte for byte.
 */
export function isCurrent(committed: string | null, generated: string) {
  if (committed === null) return false
  return committed === generated || committed.replaceAll('\r\n', '\n') === generated
}
