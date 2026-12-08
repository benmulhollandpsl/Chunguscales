import { describe, expect, it } from 'vitest'
import { seasonFor } from '../Stylophone'

describe('stylophone season', () => {
  it('is Halloween in October, Thanksgiving in November, Christmas Dec 1 to Jan 6, classic otherwise', () => {
    expect(seasonFor(new Date(2026, 9, 1))).toBe('halloween')
    expect(seasonFor(new Date(2026, 9, 31))).toBe('halloween')
    expect(seasonFor(new Date(2026, 10, 1))).toBe('thanksgiving')
    expect(seasonFor(new Date(2026, 10, 30))).toBe('thanksgiving')
    expect(seasonFor(new Date(2026, 11, 1))).toBe('christmas')
    expect(seasonFor(new Date(2027, 0, 6))).toBe('christmas')
    expect(seasonFor(new Date(2027, 0, 7))).toBe('classic')
    expect(seasonFor(new Date(2027, 6, 4))).toBe('classic')
  })
})
