// 31-tone equal temperament (31-EDO): the octave split into 31 equal steps of
// about 38.7 cents. A whole tone is 5 steps, a chromatic semitone (C to C♯) is
// 2, a diatonic semitone (C♯ to D) is 3, and the step left over, the diesis,
// is the gap between enharmonic pairs like C♯ and D♭.

export const EDO = 31
export const STEP_CENTS = 1200 / EDO

// Natural notes, in steps above C: C D E F G A B
const NATURAL = [0, 5, 10, 13, 18, 23, 28]
const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B']

// Accidentals in diesis steps. "¼♯" and "¼♭" match the quarter-tone signs used
// elsewhere in the app; in 31-EDO they are exactly one step (a half-sharp).
const ACC: { steps: number; text: string }[] = [
  { steps: 0, text: '' },
  { steps: 1, text: '¼♯' },
  { steps: -1, text: '¼♭' },
  { steps: 2, text: '♯' },
  { steps: -2, text: '♭' },
  { steps: 3, text: '¾♯' },
  { steps: -3, text: '¾♭' },
  { steps: 4, text: '𝄪' },
  { steps: -4, text: '𝄫' },
]

/** The main name for each of the 31 steps above C. */
export const NAMES: string[] = [
  'C', 'C¼♯', 'C♯', 'D♭', 'D¼♭',
  'D', 'D¼♯', 'D♯', 'E♭', 'E¼♭',
  'E', 'E¼♯', 'F¼♭',
  'F', 'F¼♯', 'F♯', 'G♭', 'G¼♭',
  'G', 'G¼♯', 'G♯', 'A♭', 'A¼♭',
  'A', 'A¼♯', 'A♯', 'B♭', 'B¼♭',
  'B', 'B¼♯', 'C¼♭',
]

export const mod = (n: number, m = EDO) => ((n % m) + m) % m

/** Every spelling of a step with at most a double sharp or flat, main name first. */
export const spellings = (step: number): string[] => {
  const pc = mod(step)
  const out = [NAMES[pc]]
  for (const a of ACC) {
    for (let l = 0; l < 7; l++) {
      if (mod(NATURAL[l] + a.steps) !== pc) continue
      const n = LETTERS[l] + a.text
      if (!out.includes(n)) out.push(n)
    }
  }
  return out
}

/** Which color family a key belongs to, from its main name. */
export type KeyKind = 'natural' | 'sharp' | 'flat' | 'up' | 'down'
export const kindOf = (step: number): KeyKind => {
  const n = NAMES[mod(step)]
  if (n.length === 1) return 'natural'
  if (n.endsWith('¼♯')) return 'up'
  if (n.endsWith('¼♭')) return 'down'
  return n.endsWith('♯') ? 'sharp' : 'flat'
}

/** Cents above C. */
export const centsOf = (step: number) => mod(step) * STEP_CENTS

/** How far a step is from the nearest piano (12-tone) note, in cents, and which one. */
export const vsPiano = (step: number): { semitone: number; cents: number } => {
  const c = centsOf(step)
  const semitone = Math.round(c / 100)
  return { semitone: semitone % 12, cents: Math.round(c - semitone * 100) }
}

/** Frequency of `step` steps above C in octave `octave` (C4 = middle C), tuned so A4 = a4. */
export const edoHz = (step: number, octave: number, a4 = 440) => {
  // A4 is step 23 of octave 4.
  const fromA4 = (octave - 4) * EDO + step - 23
  return a4 * Math.pow(2, fromA4 / EDO)
}

// Keyboard layout ----------------------------------------------------------
//
// Hexagonal keys in horizontal rows, every other row shifted half a key to the
// right, like an isomorphic (Bosanquet-style) keyboard. From any key:
//   one key right      = +5 (a whole tone)
//   up and to the right = +3 (a diatonic semitone, C to D♭)
//   down and to the right = +2 (a chromatic semitone, C to C♯)
// so the key straight above, two rows up, is one diesis higher (C♯ to D♭), and
// every chord or scale has the same shape in every key.

export const RIGHT = 5
export const UP_RIGHT = 3
export const DOWN_RIGHT = 2

/** Steps above the bottom-left key for the key in `row` (0 = bottom) and `col`. */
export const layoutStep = (row: number, col: number) => {
  // Even rows to odd rows: up-right is the same column (+3). Odd to even: up-right
  // is the next column, so the same column is 3 - 5 = -2.
  const ups = Math.ceil(row / 2)
  const downs = Math.floor(row / 2)
  return RIGHT * col + UP_RIGHT * ups - DOWN_RIGHT * downs
}
