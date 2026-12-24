import { describe, expect, it } from 'vitest'
import { isChristmasDay } from '../Snow'

describe('Christmas Day snow', () => {
  it('falls on December 25 only, any year', () => {
    expect(isChristmasDay(new Date(2026, 11, 24, 23, 59))).toBe(false)
    expect(isChristmasDay(new Date(2026, 11, 25, 0, 0))).toBe(true)
    expect(isChristmasDay(new Date(2027, 11, 25, 23, 59))).toBe(true)
    expect(isChristmasDay(new Date(2026, 11, 26, 0, 0))).toBe(false)
    expect(isChristmasDay(new Date(2026, 6, 25))).toBe(false)
  })
})
