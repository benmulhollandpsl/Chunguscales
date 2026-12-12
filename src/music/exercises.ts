import type { Scale } from './scales'
import { spellScale, spName, type Note } from './spell'

export type Clef = 'treble' | 'bass' | 'alto' | 'tenor'

export const CLEFS: { id: Clef; name: string }[] = [
  { id: 'treble', name: 'Treble (G clef)' },
  { id: 'bass', name: 'Bass (F clef)' },
  { id: 'alto', name: 'Alto (C clef)' },
  { id: 'tenor', name: 'Tenor (C clef)' },
]

export type Instrument = {
  id: string
  name: string
  /** for the header: "laid out for ___" */
  players: string
  clef: Clef
  /** semitones from written pitch to sounding pitch (alto sax: -9) */
  transpose: number
  low: number // lowest written MIDI note
  high: number // highest written MIDI note
  comfyLow: number // the register where exercises sit best under the fingers
  comfyHigh: number
}

export const INSTRUMENTS: Instrument[] = [
  // French horn first: it's the 1.0 instrument. Written range F♯3–C6; warmups sit G3–G5.
  { id: 'horn', name: 'Horn in F', players: 'horn players', clef: 'treble', transpose: -7, low: 54, high: 84, comfyLow: 55, comfyHigh: 79 },
  { id: 'alto', name: 'Alto sax (E♭)', players: 'alto sax players', clef: 'treble', transpose: -9, low: 58, high: 89, comfyLow: 62, comfyHigh: 86 },
  { id: 'tenor', name: 'Tenor sax (B♭)', players: 'tenor sax players', clef: 'treble', transpose: -14, low: 58, high: 89, comfyLow: 62, comfyHigh: 86 },
  { id: 'soprano', name: 'Soprano sax (B♭)', players: 'soprano sax players', clef: 'treble', transpose: -2, low: 58, high: 89, comfyLow: 62, comfyHigh: 86 },
  { id: 'bari', name: 'Baritone sax (E♭)', players: 'bari sax players', clef: 'treble', transpose: -21, low: 57, high: 89, comfyLow: 62, comfyHigh: 86 },
  { id: 'trumpet', name: 'Trumpet (B♭)', players: 'trumpet players', clef: 'treble', transpose: -2, low: 54, high: 84, comfyLow: 58, comfyHigh: 81 },
  { id: 'clarinet', name: 'Clarinet (B♭)', players: 'clarinet players', clef: 'treble', transpose: -2, low: 52, high: 91, comfyLow: 55, comfyHigh: 84 },
  { id: 'trombone', name: 'Trombone (C, bass clef)', players: 'trombone players', clef: 'bass', transpose: 0, low: 40, high: 72, comfyLow: 41, comfyHigh: 67 },
  { id: 'concert', name: 'Concert pitch (C, treble)', players: 'any instrument in concert pitch', clef: 'treble', transpose: 0, low: 55, high: 91, comfyLow: 60, comfyHigh: 84 },
]

export type Run = { notes: Note[]; label: string }
export type Exercise = { runs: Run[]; title: string; hint: string }

export type ExerciseKind = 'scale' | 'ladderDown' | 'ladderUp' | 'thirds' | 'chords' | 'slurs'

export const EXERCISES: { id: ExerciseKind; name: string }[] = [
  { id: 'scale', name: 'Scale' },
  { id: 'ladderDown', name: 'Ladder: up, step down' },
  { id: 'ladderUp', name: 'Ladder: down, step up' },
  { id: 'thirds', name: 'Arpeggio in thirds' },
  { id: 'chords', name: 'Chord arpeggios' },
  { id: 'slurs', name: 'Lip slurs (one fingering)' },
]

/** Brass instruments get the lip-slur warmup; it doesn't apply to reeds. */
export const exercisesFor = (inst: Instrument) =>
  EXERCISES.filter((e) => e.id !== 'slurs' || BRASS_SLURS[inst.id])

export const LADDER_STEPS = [
  { semis: 1, name: 'half step' },
  { semis: 2, name: 'whole step' },
  { semis: 3, name: 'minor 3rd' },
  { semis: 4, name: 'major 3rd' },
  { semis: 5, name: 'perfect 4th' },
  { semis: 7, name: 'perfect 5th' },
]

const pcOf = (m: number) => ((m % 12) + 12) % 12

/** Notes of the scale at degree index i (may run past the octave), on a tonic MIDI note. */
const degree = (s: Scale, tonic: number, i: number): Note => {
  const n = s.size
  const oct = Math.floor(i / n)
  const k = ((i % n) + n) % n
  const sp = spellScale(s.pcs, pcOf(tonic))
  const q = s.qt?.[k] ?? 0
  return { midi: tonic + s.pcs[k] + q + 12 * oct, sp: { letter: sp[k].letter, alter: sp[k].alter + q } }
}

const ascending = (s: Scale, tonic: number, octaves = 1): Note[] =>
  Array.from({ length: s.size * octaves + 1 }, (_, i) => degree(s, tonic, i))

/** Lowest tonic of this pitch class at or above `low`. */
const tonicAtOrAbove = (pc: number, low: number) => low + ((pc - pcOf(low) + 12) % 12)

/** Shift a run by octaves so it sits inside [lo, hi] if it can. */
const fit = (notes: Note[], lo: number, hi: number): Note[] => {
  let shift = 0
  const min = Math.min(...notes.map((n) => n.midi))
  const max = Math.max(...notes.map((n) => n.midi))
  while (min + shift < lo) shift += 12
  while (max + shift > hi && min + shift - 12 >= lo) shift -= 12
  return shift ? notes.map((n) => ({ ...n, midi: n.midi + shift })) : notes
}

const keyLabel = (s: Scale, tonic: number) => spName(spellScale(s.pcs, pcOf(tonic))[0])

export const buildExercise = (
  s: Scale,
  kind: ExerciseKind,
  keyPc: number,
  inst: Instrument,
  ladderStep = 1,
): Exercise => {
  const lo = inst.comfyLow
  const hi = inst.comfyHigh

  if (kind === 'scale') {
    const t = tonicAtOrAbove(keyPc, lo)
    const up = ascending(s, t, hi - t >= 24 ? 2 : 1)
    const down = [...up].reverse().slice(1)
    return {
      title: 'Scale',
      hint: up.length > s.size + 1 ? 'Two octaves up and back.' : 'One octave up and back.',
      runs: [
        { notes: up, label: keyLabel(s, t) },
        { notes: down, label: '' },
      ],
    }
  }

  if (kind === 'ladderDown' || kind === 'ladderUp') {
    // The ladder: one key up, step to the next key and come down, step again and go
    // up... until every key the step reaches has been played. 'ladderUp' is the
    // mirror: start at the top going down, step up into the next key.
    const keys = 12 / gcd(12, ladderStep)
    const runs: Run[] = []
    const dir = kind === 'ladderDown' ? -1 : 1
    let goingUp = kind === 'ladderDown'
    let tonic = kind === 'ladderDown' ? tonicAtOrAbove(keyPc, lo + 2) : tonicAtOrAbove(keyPc, lo + 2) + 12
    // `edge` is the last note played; the next run starts one ladder step from it.
    for (let k = 0; k < keys; k++) {
      let notes = goingUp ? ascending(s, tonic) : ascending(s, tonic - 12).reverse()
      notes = fit(notes, lo, hi)
      runs.push({ notes, label: keyLabel(s, notes[0].midi) })
      const edge = notes[notes.length - 1].midi
      // next run starts a step away from where this one ended
      const start = edge + dir * ladderStep
      goingUp = !goingUp
      tonic = start
    }
    const stepName = LADDER_STEPS.find((x) => x.semis === ladderStep)?.name ?? `${ladderStep} semitones`
    return {
      title: kind === 'ladderDown' ? 'Ladder: up, step down' : 'Ladder: down, step up',
      hint:
        kind === 'ladderDown'
          ? `Up one key, drop a ${stepName} into the next key and come down, drop again and go up. ${keys} keys. Runs jump an octave when they would leave the comfortable range.`
          : `Down one key, rise a ${stepName} into the next key and go up, rise again and come down. ${keys} keys. Runs jump an octave when they would leave the comfortable range.`,
      runs,
    }
  }

  if (kind === 'thirds') {
    // Every other scale note: the scale's own stacked-thirds arpeggio over two octaves.
    const t = tonicAtOrAbove(keyPc, lo)
    const span = s.size * 2
    const up: Note[] = []
    for (let i = 0; i <= span; i += 2) up.push(degree(s, t, i))
    const runUp = fit(up, lo, hi)
    const down = [...runUp].reverse().slice(1)
    return {
      title: 'Arpeggio in thirds',
      hint: 'Skip every other scale note, two octaves up and back. The fingers stay in the scale’s own pattern.',
      runs: [
        { notes: runUp, label: keyLabel(s, t) },
        { notes: down, label: '' },
      ],
    }
  }

  if (kind === 'slurs') {
    const ex = buildSlurs(inst)
    if (ex) return ex
  }

  // 'chords': a four-note arpeggio on every degree, alternating up and down.
  const t = tonicAtOrAbove(keyPc, lo)
  const runs: Run[] = []
  let cur: Note[] = []
  for (let d = 0; d <= s.size; d++) {
    const chord = [0, 2, 4, 6].map((x) => degree(s, t, d + x))
    cur.push(...(d % 2 === 0 ? chord : chord.reverse()))
    if (cur.length >= 8 || d === s.size) {
      runs.push({ notes: fit(cur, lo, hi + 4), label: runs.length === 0 ? keyLabel(s, t) : '' })
      cur = []
    }
  }
  return {
    title: 'Chord arpeggios',
    hint: 'A four-note arpeggio (1-3-5-7 of the scale) on every degree, alternating up and down.',
    runs,
  }
}

// Lip slurs: a harmonic-series arpeggio on one valve combination, then the same
// shape on the next combination down. Written pitches of the partials used.
const BRASS_SLURS: Record<string, { partials: number[]; fingerings: string[] }> = {
  // F horn, open: partials 3-4-5-6-8 = written G3 C4 E4 G4 C5
  horn: { partials: [55, 60, 64, 67, 72], fingerings: ['0', '2', '1', '1-2', '2-3', '1-3', '1-2-3'] },
  // B♭ trumpet, open: partials 2-3-4-5-6 = written C4 G4 C5 E5 G5
  trumpet: { partials: [60, 67, 72, 76, 79], fingerings: ['0', '2', '1', '1-2', '2-3', '1-3', '1-2-3'] },
  // Trombone, 1st position: partials 2-3-4-5-6 = B♭2 F3 B♭3 D4 F4
  trombone: { partials: [46, 53, 58, 62, 65], fingerings: ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th'] },
}

const SHARP_SP: { letter: number; alter: number }[] = [
  { letter: 0, alter: 0 }, { letter: 1, alter: -1 }, { letter: 1, alter: 0 }, { letter: 2, alter: -1 },
  { letter: 2, alter: 0 }, { letter: 3, alter: 0 }, { letter: 3, alter: 1 }, { letter: 4, alter: 0 },
  { letter: 5, alter: -1 }, { letter: 5, alter: 0 }, { letter: 6, alter: -1 }, { letter: 6, alter: 0 },
]

export const buildSlurs = (inst: Instrument): Exercise | null => {
  const def = BRASS_SLURS[inst.id]
  if (!def) return null
  const runs: Run[] = def.fingerings.map((f, k) => {
    const shape = [0, 1, 2, 3, 4, 3, 2, 1].map((i) => def.partials[i] - k)
    // spell each open-horn arpeggio as a major triad on its own root
    const rootPc = pcOf(def.partials[1] - k)
    const triad = spellScale([0, 4, 7], rootPc)
    return {
      label: f,
      notes: shape.map((m) => {
        const rel = pcOf(m - rootPc)
        const sp = rel === 0 ? triad[0] : rel === 4 ? triad[1] : rel === 7 ? triad[2] : SHARP_SP[pcOf(m)]
        return { midi: m, sp }
      }),
    }
  })
  const horn = inst.id === 'horn'
  return {
    title: 'Lip slurs (one fingering)',
    hint: horn
      ? 'One valve combination per bar (shown above it); move between notes with air and lips only. F side of a double horn. Keep the sound the same from the bottom note to the top.'
      : 'One fingering per bar (shown above it); move between notes with air and lips only.',
    runs,
  }
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a)

export const flatNotes = (ex: Exercise): Note[] => ex.runs.flatMap((r) => r.notes)
