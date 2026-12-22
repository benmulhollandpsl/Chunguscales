import { describe, expect, it } from 'vitest'
import { buildExercise, flatNotes, INSTRUMENTS } from '../exercises'
import { ALL_SCALES, getScale, idOf, modesOf, NAMES, withQuarterTones } from '../scales'
import { noteName, spellScale, spName } from '../spell'

const alto = INSTRUMENTS.find((i) => i.id === 'alto')!
const horn = INSTRUMENTS.find((i) => i.id === 'horn')!
const names = (pcs: number[], tonic: number) => spellScale(pcs, tonic).map(spName).join(' ')

describe('scale catalog', () => {
  it('numbers major as 2741 and names its modes', () => {
    expect(idOf([0, 2, 4, 5, 7, 9, 11])).toBe(2741)
    expect(NAMES.get(2741)).toBe('Major (Ionian)')
    expect(modesOf(2741).length).toBe(7)
  })
  it('holds every scale with gaps no bigger than a major third', () => {
    expect(ALL_SCALES.length).toBe(1490)
  })
})

describe('spelling', () => {
  it('spells major keys with one letter per degree', () => {
    expect(names([0, 2, 4, 5, 7, 9, 11], 6)).toBe('F♯ G♯ A♯ B C♯ D♯ E♯')
    expect(names([0, 2, 4, 5, 7, 9, 11], 1)).toBe('D♭ E♭ F G♭ A♭ B♭ C')
  })
  it('spells harmonic minor and pentatonics sensibly', () => {
    expect(names([0, 2, 3, 5, 7, 8, 11], 9)).toBe('A B C D E F G♯')
    expect(names([0, 2, 4, 7, 9], 0)).toBe('C D E G A')
    expect(names([0, 2, 4, 6, 8, 10], 0)).toBe('C D E F♯ G♯ A♯')
  })
})

describe('ladder', () => {
  it('goes up, drops a half step, comes down, through all 12 keys', () => {
    const ex = buildExercise(getScale(2741), 'ladderDown', 0, alto, 1)
    expect(ex.runs.length).toBe(12)
    const [a, b] = ex.runs
    expect(a.notes[0].midi).toBeLessThan(a.notes[7].midi)
    expect(b.notes[0].midi).toBeGreaterThan(b.notes[7].midi)
    expect(b.notes[0].midi).toBe(a.notes[7].midi - 1)
    expect(ex.runs.map((r) => spName(r.notes[0].sp)).join(' ')).toBe('C B B♭ A A♭ G F♯ F E E♭ D D♭')
  })
  it('stays inside the comfortable range', () => {
    for (const step of [1, 2, 5, 7]) {
      const all = flatNotes(buildExercise(getScale(2741), 'ladderUp', 3, alto, step)).map((n) => n.midi)
      expect(Math.min(...all)).toBeGreaterThanOrEqual(alto.comfyLow)
      expect(Math.max(...all)).toBeLessThanOrEqual(alto.comfyHigh)
    }
  })
})

describe('quarter tones', () => {
  it('spells Rast on C with half-flat E and B', () => {
    const rast = withQuarterTones(getScale(2741), [0, 0, -0.5, 0, 0, 0, -0.5])
    const run = buildExercise(rast, 'scale', 0, alto).runs[0].notes
    expect(run.slice(0, 7).map(noteName).join(' ')).toBe('C5 D5 E¼♭5 F5 G5 A5 B¼♭5')
  })
})

describe('French horn', () => {
  it('is the default instrument and keeps the ladder in G3–G5', () => {
    expect(INSTRUMENTS[0].id).toBe('horn')
    const all = flatNotes(buildExercise(getScale(2741), 'ladderDown', 0, horn, 1)).map((n) => n.midi)
    expect(Math.min(...all)).toBeGreaterThanOrEqual(55)
    expect(Math.max(...all)).toBeLessThanOrEqual(79)
  })
  it('builds lip slurs on all seven valve combinations', () => {
    const ex = buildExercise(getScale(2741), 'slurs', 0, horn)
    expect(ex.runs.map((r) => r.label)).toEqual(['0', '2', '1', '1-2', '2-3', '1-3', '1-2-3'])
    expect(ex.runs[0].notes.map(noteName).join(' ')).toBe('G3 C4 E4 G4 C5 G4 E4 C4')
    expect(ex.runs[1].notes.map(noteName).join(' ')).toBe('F♯3 B3 D♯4 F♯4 B4 F♯4 D♯4 B3')
    expect(ex.runs[4].notes.map(noteName).join(' ')).toBe('E♭3 A♭3 C4 E♭4 A♭4 E♭4 C4 A♭3')
  })
})
