import { expect, test } from 'bun:test'
import { renderScale } from '../src/resolution.ts'

test('uses native resolution on ordinary displays', () => {
  expect(renderScale(1920, 1080, 1)).toBe(1)
  expect(renderScale(3840, 2160, 1)).toBe(1)
})
test('caps pixel density on phones and large Retina screens', () => {
  expect(renderScale(390, 844, 3)).toBe(2)
  expect(renderScale(2560, 1440, 2)).toBe(1.5)
})
