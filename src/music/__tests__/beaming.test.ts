import { describe, expect, it } from 'vitest'
import { beamTag, loneLast } from '../beaming'

describe('beaming', () => {
  it('flags a lone last note only', () => {
    expect([1, 2, 3, 4, 5, 8, 9].map(loneLast)).toEqual([true, false, false, false, true, false, true])
  })
  it('beams eighths in fours with no loose notes', () => {
    const tags = (n: number) => Array.from({ length: n }, (_, i) => beamTag(i, n).replace(/<\/?beam[^>]*>/g, '') || '-')
    expect(tags(8)).toEqual(['begin', 'continue', 'continue', 'end', 'begin', 'continue', 'continue', 'end'])
    expect(tags(7)).toEqual(['begin', 'continue', 'continue', 'end', 'begin', 'continue', 'end'])
    expect(tags(5)).toEqual(['begin', 'continue', 'continue', 'end', '-'])
  })
})
