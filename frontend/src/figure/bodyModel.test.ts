import { describe, expect, it } from 'vitest'
import { REGIONS } from '../history/regions'
import { frameUrls } from './bodyFrames'
import {
  changeFor,
  deltSize,
  frameAt,
  FRAMES,
  frontness,
  MAX_CHANGE,
  MAX_RATIO,
  MIN_CHANGE,
  MIN_RATIO,
  MUSCLES,
  nearestTurn,
  shoulderLine,
  strongest,
  WAIST_LINE,
} from './bodyModel'

const drawnRatio = (change: number) => {
  const { left, right } = shoulderLine(deltSize(change))
  return (right - left) / (WAIST_LINE.right - WAIST_LINE.left)
}

describe('deltSize', () => {
  it('leaves the figure as sculpted when nothing changed', () => {
    expect(deltSize(0)).toBeCloseTo(0, 6)
  })

  it.each([-12, -8, -4, -1, 1, 4, 7.4, 12, 14])('makes the drawn shoulders %f%% wider against the same waist', (change) => {
    expect(Math.abs((drawnRatio(change) / drawnRatio(0) - 1) * 100 - change)).toBeLessThan(1)
  })

  it.each([1.75, 1.85, 2, 2.12, 2.24, 2.3])('gives the figure a ratio of %f when asked for it', (ratio) => {
    expect(ratio).toBeGreaterThanOrEqual(MIN_RATIO - 0.005)
    expect(ratio).toBeLessThanOrEqual(MAX_RATIO + 0.005)
    expect(Math.abs(drawnRatio(changeFor(ratio)) - ratio)).toBeLessThan(0.03)
  })

  it('grows with the change and stops at the sizes there are pictures of', () => {
    const sizes = [-50, MIN_CHANGE, -5, 0, 5, MAX_CHANGE, 50].map(deltSize)
    expect(sizes).toEqual([...sizes].sort((a, b) => a - b))
    expect(sizes[0]).toBeCloseTo(-1, 6)
    expect(sizes[1]).toBeCloseTo(-1, 6)
    expect(sizes[5]).toBeCloseTo(1, 6)
    expect(sizes[6]).toBeCloseTo(1, 6)
  })
})

describe('turning', () => {
  it('finds the picture for any angle, whichever way and however often he has turned', () => {
    expect(frameAt(0)).toBe(0)
    expect(frameAt(180)).toBe(FRAMES / 2)
    expect(frameAt(-7.5)).toBe(FRAMES - 1)
    expect(frameAt(359)).toBe(0)
    expect(frameAt(720 + 90)).toBe(FRAMES / 4)
  })

  it('goes the shorter way round', () => {
    expect(nearestTurn(350, 0)).toBe(360)
    expect(nearestTurn(10, 0)).toBe(0)
    expect(nearestTurn(-30, 180)).toBe(-180)
    expect(nearestTurn(725, 0)).toBe(720)
  })

  it('shows the measured accent from the front and never from behind', () => {
    expect(frontness(0)).toBe(1)
    expect(frontness(45)).toBe(1)
    expect(frontness(120)).toBe(0)
    expect(frontness(180)).toBe(0)
  })
})

describe('muscle groups', () => {
  it('picks the group under a tap, and nothing on skin or shorts', () => {
    expect(strongest([0, 10, 0, 220, 0, 0, 0, 0, 0])).toBe('chest')
    expect(strongest([20, 10, 0, 30, 0, 0, 0, 0, 0])).toBeNull()
  })

  it('covers every region on the map (the rear shoulders share the shoulder mask)', () => {
    expect(REGIONS.map((r) => r.id).filter((id) => id !== 'rearShoulders').sort()).toEqual([...MUSCLES].sort())
  })
})

describe('pictures', () => {
  it('has all five for every angle', () => {
    for (let i = 0; i < FRAMES; i++) {
      expect(frameUrls(i).every((url) => typeof url === 'string' && url !== '')).toBe(true)
    }
  })
})
