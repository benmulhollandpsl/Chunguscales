import { describe, expect, it } from 'vitest'
import { didItLabel, doneCount, type Entry } from '../log'

const item = { scaleId: 2741, kind: 'scale', keyPc: 0, inst: 'horn' }
const e = (day: string, done?: number, keyPc = 0): Entry => ({ ...item, keyPc, day, seconds: 10, plays: 0, ...(done ? { done } : {}) })

describe('Did it!', () => {
  it("uses Ben's labels", () => {
    expect([0, 1, 4, 5, 20].map(didItLabel)).toEqual(['Did it!', 'Did it again', 'Did it again', 'Love this one', 'Love this one'])
  })
  it('counts check-offs for this exact item across days', () => {
    const log = [e('2026-12-10', 2), e('2026-12-11', 1), e('2026-12-11'), e('2026-12-11', 3, 5)]
    expect(doneCount(log, item)).toBe(3)
  })
})
