import { describe, expect, it } from 'vitest'
import { recordTempo, suggestNext } from '../extras'
import { today, type Entry } from '../log'

describe('tempo log', () => {
  it('keeps only the best tempo per exercise', () => {
    const ex = { scaleId: 2741, kind: 'scale', keyPc: 0, inst: 'horn' }
    let [list, best] = recordTempo([], { ...ex, bpm: 80 })
    expect(best).toBe(true)
    ;[list, best] = recordTempo(list, { ...ex, bpm: 72 })
    expect(best).toBe(false)
    ;[list, best] = recordTempo(list, { ...ex, bpm: 96 })
    expect(best).toBe(true)
    expect(list).toHaveLength(1)
    expect(list[0].bpm).toBe(96)
    ;[list] = recordTempo(list, { ...ex, keyPc: 2, bpm: 60 })
    expect(list).toHaveLength(2)
  })
})

describe('suggestions', () => {
  it('starts with major in C, then moves on to unplayed scales and keys', () => {
    expect(suggestNext([])).toEqual({ scaleId: 2741, keyPc: 0 })
    const e = (scaleId: number, keyPc: number): Entry => ({ day: today(), scaleId, keyPc, kind: 'scale', inst: 'horn', seconds: 60, plays: 1 })
    const s = suggestNext([e(2741, 0)])
    expect(s.scaleId).not.toBe(2741)
    expect(suggestNext([e(2741, 0)], undefined).keyPc).toBe(0)
  })
})
