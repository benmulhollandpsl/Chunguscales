// Every scale is a 12-bit number: bit i set means pitch class i (semitones above
// the tonic) is in the scale. Bit 0 (the tonic) is always set, so scale numbers
// are odd. Major = 0,2,4,5,7,9,11 = 2741. This is the same numbering Ian Ring's
// scale catalogue uses, and it plays the role WolframTones' rule numbers play.

export type Scale = {
  id: number
  pcs: number[] // pitch classes above the tonic, ascending, starting at 0
  steps: number[] // semitone steps, including the step back up to the octave
  size: number
  name?: string
  family: number // smallest id among this scale's modes (its mode family)
  /** Advanced mode: quarter-tone offset per degree (-0.5, 0 or 0.5). Absent = plain 12-tone. */
  qt?: number[]
}

export const hasQuarterTones = (s: Scale) => !!s.qt?.some((x) => x !== 0)

/** Pitches above the tonic in semitones, quarter tones included. */
export const pitchesOf = (s: Scale) => s.pcs.map((p, i) => p + (s.qt?.[i] ?? 0))

export const pcsOf = (id: number): number[] => {
  const out: number[] = []
  for (let i = 0; i < 12; i++) if ((id >> i) & 1) out.push(i)
  return out
}

export const idOf = (pcs: number[]): number => pcs.reduce((m, p) => m | (1 << (((p % 12) + 12) % 12)), 0)

export const stepsOf = (pcs: number[]): number[] => pcs.map((p, i) => (i + 1 < pcs.length ? pcs[i + 1] : 12) - p)

/** Rotate a scale so that its k-th note becomes the tonic. */
export const modeOf = (id: number, k: number): number => {
  const pcs = pcsOf(id)
  const r = pcs[k % pcs.length]
  return idOf(pcs.map((p) => p - r))
}

export const modesOf = (id: number): number[] => {
  const n = pcsOf(id).length
  const seen = new Set<number>()
  const out: number[] = []
  for (let k = 0; k < n; k++) {
    const m = modeOf(id, k)
    if (!seen.has(m)) {
      seen.add(m)
      out.push(m)
    }
  }
  return out
}

// Named scales, given as a parent scale and the names of its modes in order.
const NAMED: [number[], string[]][] = [
  // 7 notes: the big four families and their modes
  [[0, 2, 4, 5, 7, 9, 11], ['Major (Ionian)', 'Dorian', 'Phrygian', 'Lydian', 'Mixolydian', 'Natural minor (Aeolian)', 'Locrian']],
  [[0, 2, 3, 5, 7, 9, 11], ['Melodic minor', 'Dorian ♭2', 'Lydian augmented', 'Lydian dominant (Overtone)', 'Mixolydian ♭6 (Hindu)', 'Locrian ♮2 (Half-diminished)', 'Altered (Super Locrian)']],
  [[0, 2, 3, 5, 7, 8, 11], ['Harmonic minor', 'Locrian ♮6', 'Ionian ♯5', 'Dorian ♯4 (Romanian minor)', 'Phrygian dominant (Spanish, Freygish)', 'Lydian ♯2', 'Altered ♭♭7']],
  [[0, 2, 4, 5, 7, 8, 11], ['Harmonic major', 'Dorian ♭5', 'Phrygian ♭4', 'Lydian ♭3', 'Mixolydian ♭2', 'Lydian augmented ♯2', 'Locrian ♭♭7']],
  [[0, 1, 4, 5, 7, 8, 11], ['Double harmonic (Byzantine, Bhairav)', 'Lydian ♯2 ♯6', 'Ultraphrygian', 'Hungarian minor (Gypsy minor)', 'Oriental', 'Ionian ♯2 ♯5', 'Locrian ♭♭3 ♭♭7']],
  // 7 notes: other named scales
  [[0, 1, 3, 5, 7, 9, 11], ['Neapolitan major']],
  [[0, 1, 3, 5, 7, 8, 11], ['Neapolitan minor']],
  [[0, 1, 4, 6, 8, 10, 11], ['Enigmatic']],
  [[0, 1, 4, 5, 6, 8, 11], ['Persian']],
  [[0, 3, 4, 6, 7, 9, 10], ['Hungarian major']],
  [[0, 2, 3, 6, 7, 8, 10], ['Hungarian gypsy']],
  [[0, 2, 4, 6, 8, 10, 11], ['Leading whole tone']],
  [[0, 2, 4, 6, 7, 8, 10], ['Lydian minor']],
  [[0, 2, 4, 5, 6, 8, 10], ['Major Locrian (Arabian)']],
  [[0, 1, 3, 6, 7, 8, 11], ['Todi (thaat)']],
  [[0, 1, 4, 6, 7, 8, 11], ['Purvi (thaat)']],
  [[0, 1, 4, 6, 7, 9, 11], ['Marva (thaat)']],
  // 5 notes
  [[0, 2, 4, 7, 9], ['Major pentatonic', 'Egyptian (suspended pentatonic)', 'Man gong (Malkauns)', 'Ritusen (Yo)', 'Minor pentatonic']],
  [[0, 2, 3, 7, 8], ['Hirajoshi']],
  [[0, 1, 5, 7, 8], ['In (Sakura)']],
  [[0, 1, 5, 6, 10], ['Iwato']],
  [[0, 2, 3, 7, 9], ['Kumoi']],
  [[0, 1, 5, 7, 10], ['Insen']],
  [[0, 1, 3, 7, 8], ['Pelog (Balinese)']],
  [[0, 2, 4, 7, 10], ['Dominant pentatonic']],
  [[0, 4, 5, 7, 11], ['Ryukyu (Okinawan)']],
  [[0, 1, 4, 7, 9], ['Scriabin']],
  // 6 notes
  [[0, 2, 4, 6, 8, 10], ['Whole tone']],
  [[0, 3, 4, 7, 8, 11], ['Augmented', 'Augmented (inverse)']],
  [[0, 3, 5, 6, 7, 10], ['Blues']],
  [[0, 2, 3, 4, 7, 9], ['Major blues']],
  [[0, 2, 4, 6, 9, 10], ['Prometheus']],
  [[0, 1, 4, 6, 9, 10], ['Prometheus Neapolitan']],
  [[0, 1, 4, 6, 7, 10], ['Tritone (Petrushka)']],
  [[0, 2, 3, 5, 7, 10], ['Minor hexatonic']],
  [[0, 2, 4, 5, 7, 9], ['Major hexatonic']],
  [[0, 1, 3, 4, 6, 7], ['Istrian']],
  [[0, 1, 5, 6, 7, 11], ['Messiaen mode 5']],
  // 4 and 3 notes (arpeggio-like)
  [[0, 3, 6, 9], ['Diminished 7th']],
  [[0, 4, 8], ['Augmented triad']],
  // 8 notes and up
  [[0, 1, 3, 4, 6, 7, 9, 10], ['Diminished (half–whole)', 'Diminished (whole–half)']],
  [[0, 2, 4, 5, 7, 9, 10, 11], ['Bebop dominant']],
  [[0, 2, 4, 5, 7, 8, 9, 11], ['Bebop major']],
  [[0, 2, 3, 4, 5, 7, 9, 10], ['Bebop Dorian (Bebop minor)']],
  [[0, 2, 3, 5, 7, 8, 9, 11], ['Bebop melodic minor']],
  [[0, 1, 3, 4, 5, 6, 8, 10], ['Spanish 8-tone']],
  [[0, 1, 2, 5, 6, 7, 8, 11], ['Messiaen mode 4']],
  [[0, 2, 4, 5, 6, 8, 10, 11], ['Messiaen mode 6']],
  [[0, 2, 3, 4, 6, 7, 8, 10, 11], ['Messiaen mode 3']],
  [[0, 1, 2, 3, 5, 6, 7, 8, 9, 11], ['Messiaen mode 7']],
  [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], ['Chromatic']],
]

export const NAMES = new Map<number, string>()
for (const [pcs, names] of NAMED) {
  const id = idOf(pcs)
  names.forEach((n, k) => {
    const m = modeOf(id, k)
    if (!NAMES.has(m)) NAMES.set(m, n)
  })
}

const build = (id: number): Scale => {
  const pcs = pcsOf(id)
  return {
    id,
    pcs,
    steps: stepsOf(pcs),
    size: pcs.length,
    name: NAMES.get(id),
    family: Math.min(...modesOf(id)),
  }
}

/** Longest run of consecutive half steps (counted around the octave). */
export const longestHalfStepRun = (steps: number[]): number => {
  if (steps.every((s) => s === 1)) return steps.length
  let run = 0
  let best = 0
  for (const s of [...steps, ...steps]) {
    run = s === 1 ? run + 1 : 0
    best = Math.max(best, run)
  }
  return best
}

/** Every scale with at least 3 notes whose largest gap is at most a major third. */
export const ALL_SCALES: Scale[] = []
for (let id = 1; id < 4096; id += 2) {
  const s = build(id)
  if (s.size >= 3 && Math.max(...s.steps) <= 4) ALL_SCALES.push(s)
}
ALL_SCALES.sort((a, b) => a.size - b.size || a.id - b.id)

export const BY_ID = new Map(ALL_SCALES.map((s) => [s.id, s]))

/** Any odd number 1..4095 is a scale even if it fails the playability filter. */
export const getScale = (id: number): Scale => BY_ID.get(id) ?? build(id)

export const scaleLabel = (s: Scale) => s.name ?? `Scale ${s.id}`

export const STEP_NAMES: Record<number, string> = { 1: 'H', 2: 'W', 3: 'm3', 4: 'M3' }

/**
 * Quarter-tone scales for Advanced mode, written as a 12-tone parent scale plus
 * quarter-tone offsets. These are the common 24-tone-equal-temperament
 * approximations of Arabic maqamat; real players inflect them by ear.
 */
export const QUARTER_TONE_PRESETS: { name: string; pcs: number[]; qt: number[]; note: string }[] = [
  { name: 'Rast', pcs: [0, 2, 4, 5, 7, 9, 11], qt: [0, 0, -0.5, 0, 0, 0, -0.5], note: '3rd and 7th a quarter tone flat.' },
  { name: 'Bayati', pcs: [0, 1, 3, 5, 7, 8, 10], qt: [0, 0.5, 0, 0, 0, 0, 0], note: '2nd a quarter tone flat of the major 2nd.' },
  { name: 'Husseini', pcs: [0, 1, 3, 5, 7, 8, 10], qt: [0, 0.5, 0, 0, 0, 0.5, 0], note: 'Like Bayati, with a neutral 6th.' },
  { name: 'Saba', pcs: [0, 1, 3, 4, 7, 8, 10], qt: [0, 0.5, 0, 0, 0, 0, 0], note: 'Neutral 2nd and a flat 4th.' },
  { name: 'Suznak', pcs: [0, 2, 3, 5, 7, 8, 11], qt: [0, 0, 0.5, 0, 0, 0, 0], note: 'Rast below, Hijaz above.' },
  { name: 'Neutral pentatonic', pcs: [0, 2, 3, 7, 10], qt: [0, 0, 0.5, 0, 0], note: 'Minor pentatonic with a neutral 3rd.' },
]

export const withQuarterTones = (base: Scale, qt: number[]): Scale => ({ ...base, qt })
