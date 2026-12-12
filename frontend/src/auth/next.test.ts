import { describe, expect, it } from 'vitest'
import { safeNext } from './next'

describe('safeNext', () => {
  it('keeps paths inside the app', () => {
    expect(safeNext('/progress')).toBe('/progress')
    expect(safeNext('/check-ins/3')).toBe('/check-ins/3')
  })

  it.each([null, '', 'https://evil.example', '//evil.example', '/\\evil.example', 'javascript:alert(1)'])(
    'sends %s to the overview',
    (next) => expect(safeNext(next)).toBe('/'),
  )
})
