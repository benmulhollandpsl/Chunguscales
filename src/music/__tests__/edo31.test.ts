import { describe, expect, it } from 'vitest'
import { EDO, NAMES, edoHz, kindOf, layoutStep, spellings, vsPiano } from '../edo31'

describe('31-EDO', () => {
  it('names all 31 steps once', () => {
    expect(NAMES).toHaveLength(EDO)
    expect(new Set(NAMES).size).toBe(EDO)
    expect(NAMES[0]).toBe('C')
    expect(NAMES[5]).toBe('D')
    expect(NAMES[13]).toBe('F')
    expect(NAMES[18]).toBe('G')
    expect(NAMES[23]).toBe('A')
  })
  it('agrees with spellings from the chain of fifths', () => {
    expect(spellings(12)).toContain('E♯')
    expect(spellings(1)).toContain('D𝄫')
    expect(spellings(3)).toEqual(expect.arrayContaining(['D♭', 'C¾♯']))
    for (let s = 0; s < EDO; s++) expect(spellings(s)[0]).toBe(NAMES[s])
  })
  it('tunes A4 to the reference and keeps octaves', () => {
    expect(edoHz(23, 4)).toBeCloseTo(440)
    expect(edoHz(23, 4, 442)).toBeCloseTo(442)
    expect(edoHz(0, 5) / edoHz(0, 4)).toBeCloseTo(2)
  })
  it('has a near-pure major third and an extra-flat fifth vs the piano', () => {
    expect(vsPiano(10)).toEqual({ semitone: 4, cents: -13 })
    expect(vsPiano(18).semitone).toBe(7)
    expect(vsPiano(18).cents).toBe(-3)
  })
  it('lays keys out isomorphically', () => {
    for (let r = 0; r < 8; r++)
      for (let c = 0; c < 8; c++) {
        expect(layoutStep(r, c + 1) - layoutStep(r, c)).toBe(5)
        expect(layoutStep(r + 2, c) - layoutStep(r, c)).toBe(1)
      }
    // even row: up-right is the same column; odd row: the next column
    expect(layoutStep(1, 0) - layoutStep(0, 0)).toBe(3)
    expect(layoutStep(2, 1) - layoutStep(1, 0)).toBe(3)
  })
  it('colors keys by accidental', () => {
    expect(kindOf(0)).toBe('natural')
    expect(kindOf(2)).toBe('sharp')
    expect(kindOf(3)).toBe('flat')
    expect(kindOf(1)).toBe('up')
    expect(kindOf(30)).toBe('down')
  })
})
